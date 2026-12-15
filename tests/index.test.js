const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const SOURCE = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW_TEXT = new Set(['script', 'style']);
const TAG = /<!--[\s\S]*?-->|<!doctype[^>]*>|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^\s"'>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/gi;
const ATTR = /([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

function parseAttrs(text) {
  const attrs = {};
  let m;
  ATTR.lastIndex = 0;
  while ((m = ATTR.exec(text)) !== null) {
    attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  return attrs;
}

function tokenize(src) {
  const tokens = [];
  const lower = src.toLowerCase();
  TAG.lastIndex = 0;
  let m;
  while ((m = TAG.exec(src)) !== null) {
    const text = m[0];
    if (text.startsWith('<!--')) continue;
    if (text.toLowerCase().startsWith('<!doctype')) {
      tokens.push({ doctype: true, text });
      continue;
    }
    const name = m[2].toLowerCase();
    const token = {
      name,
      close: m[1] === '/',
      selfClose: m[4] === '/',
      attrs: parseAttrs(m[3] || '')
    };
    tokens.push(token);
    if (!token.close && !token.selfClose && RAW_TEXT.has(name)) {
      const end = lower.indexOf('</' + name, TAG.lastIndex);
      assert.notEqual(end, -1, `<${name}> is never closed`);
      TAG.lastIndex = end;
    }
  }
  return tokens;
}

const TOKENS = tokenize(SOURCE);
const ELEMENTS = TOKENS.filter((t) => !t.doctype && !t.close);

function localRefs() {
  const refs = [];
  for (const t of ELEMENTS) {
    if (t.name === 'link' && t.attrs.href) refs.push(t.attrs.href);
    if (t.name === 'script' && t.attrs.src) refs.push(t.attrs.src);
    if (t.name === 'img' && t.attrs.src) refs.push(t.attrs.src);
    if (t.name === 'a' && t.attrs.href) refs.push(t.attrs.href);
  }
  const fetches = [...SOURCE.matchAll(/fetch\(\s*'(\/[^']*)'/g)].map((m) => m[1]);
  return { refs, fetches };
}

function isExternal(ref) {
  return /^(https?:)?\/\//i.test(ref) || /^(mailto|tel|data):/i.test(ref);
}

function localPath(ref) {
  const clean = ref.split(/[?#]/)[0];
  if (clean.startsWith('/api/')) return path.join(ROOT, clean + '.js');
  return path.join(ROOT, clean.replace(/^\//, ''));
}

test('document starts with an HTML5 doctype and declares the html language', () => {
  assert.ok(TOKENS[0].doctype, 'first token must be the doctype');
  assert.match(TOKENS[0].text, /^<!doctype html>$/i);
  const html = TOKENS.find((t) => t.name === 'html' && !t.close);
  assert.ok(html, '<html> element missing');
  assert.ok(html.attrs.lang, 'html element has no lang attribute');
});

test('head comes before body and both are present once', () => {
  const names = ELEMENTS.filter((t) => t.name === 'head' || t.name === 'body').map((t) => t.name);
  assert.deepEqual(names, ['head', 'body']);
});

test('head has a charset, a viewport and a non-empty title', () => {
  const head = TOKENS.findIndex((t) => t.name === 'head' && !t.close);
  const headEnd = TOKENS.findIndex((t, i) => i > head && t.name === 'head' && t.close);
  const inHead = TOKENS.slice(head, headEnd);
  assert.ok(inHead.some((t) => t.name === 'meta' && t.attrs.charset), 'missing meta charset');
  assert.ok(inHead.some((t) => t.name === 'meta' && t.attrs.name === 'viewport'), 'missing viewport meta');
  const titleOpen = inHead.findIndex((t) => t.name === 'title' && !t.close);
  assert.notEqual(titleOpen, -1, 'missing title');
  assert.ok(SOURCE.match(/<title>([^<]+)<\/title>/i)[1].trim().length > 0, 'title is empty');
});

test('every non-void element is closed in the right order', () => {
  const stack = [];
  for (const t of TOKENS) {
    if (t.doctype) continue;
    if (t.close) {
      const top = stack.pop();
      assert.equal(top, t.name, `</${t.name}> closes <${top}>`);
    } else if (!t.selfClose && !VOID.has(t.name)) {
      stack.push(t.name);
    }
  }
  assert.deepEqual(stack, [], 'unclosed elements remain');
});

test('element ids are unique', () => {
  const ids = ELEMENTS.filter((t) => t.attrs.id !== undefined).map((t) => t.attrs.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate id found');
});

test('the page references the api and favicon assets it needs', () => {
  const { refs, fetches } = localRefs();
  assert.ok(refs.includes('/api/fonts'), 'stylesheet /api/fonts missing');
  assert.ok(refs.includes('/favicon.ico'), 'favicon missing');
  assert.ok(fetches.includes('/api/info'), 'script fetch of /api/info missing');
});

test('every local asset reference resolves to a non-empty file', () => {
  const { refs, fetches } = localRefs();
  const local = [...refs, ...fetches].filter((r) => r && !isExternal(r) && !r.startsWith('#'));
  assert.ok(local.length > 0);
  for (const ref of local) {
    const file = localPath(ref);
    assert.ok(fs.existsSync(file), `${ref} resolves to missing file ${path.relative(ROOT, file)}`);
    assert.ok(fs.statSync(file).isFile(), `${ref} does not resolve to a file`);
    assert.ok(fs.statSync(file).size > 0, `${ref} resolves to an empty file`);
  }
});

test('no local link is broken and no anchor points outside the page', () => {
  const anchors = ELEMENTS.filter((t) => t.name === 'a' && t.attrs.href);
  for (const a of anchors) {
    const href = a.attrs.href;
    if (href.startsWith('#')) {
      const id = href.slice(1);
      assert.ok(ELEMENTS.some((t) => t.attrs.id === id), `anchor ${href} has no target`);
      continue;
    }
    if (isExternal(href)) {
      assert.doesNotThrow(() => new URL(href), `malformed external link ${href}`);
      continue;
    }
    assert.ok(fs.existsSync(localPath(href)), `broken local link ${href}`);
  }
});
