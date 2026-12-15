const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const handler = require('../api/fonts.js');
const { mockResponse, request, installFetch } = require('./helpers.js');

const CSS = "@font-face{font-family:'Syne';src:url(https://fonts.gstatic.com/s/syne/v1/abc_1.woff2) format('woff2');}";

let active = null;

function fetchWith(responder) {
  active = installFetch(responder);
  return active;
}

function upstream(url) {
  if (url.startsWith('https://fonts.googleapis.com/')) {
    return { ok: true, text: async () => CSS };
  }
  return { ok: true, arrayBuffer: async () => new Uint8Array([119, 79, 70, 50]).buffer };
}

afterEach(() => {
  if (active) active.restore();
  active = null;
});

test('rejects methods other than GET with 405 and no upstream call', async () => {
  const f = fetchWith(upstream);
  const res = mockResponse();
  await handler(request('POST', '/api/fonts'), res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.allow, 'GET');
  assert.equal(f.calls.length, 0);
});

test('without f, returns the Google CSS with font URLs rewritten to the proxy', async () => {
  const f = fetchWith(upstream);
  const res = mockResponse();
  await handler(request('GET', '/api/fonts'), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['content-type'], 'text/css; charset=utf-8');
  assert.equal(f.calls.length, 1);
  assert.ok(f.calls[0].startsWith('https://fonts.googleapis.com/css2?'));
  assert.equal(
    res.body,
    "@font-face{font-family:'Syne';src:url(/api/fonts?f=s%2Fsyne%2Fv1%2Fabc_1.woff2) format('woff2');}"
  );
});

test('a failed CSS fetch returns 502 with a short cache', async () => {
  fetchWith(() => ({ ok: false }));
  const res = mockResponse();
  await handler(request('GET', '/api/fonts'), res);
  assert.equal(res.statusCode, 502);
  assert.equal(res.headers['cache-control'], 'public, s-maxage=60');
});

const VALID_PATHS = [
  's/a/b/c.woff2',
  's/syne/v1/abc_1.woff2',
  's/Space_Mono-1/v12/AbC.1-x.woff2'
];

for (const p of VALID_PATHS) {
  test(`valid font path passes validation: ${p}`, async () => {
    const f = fetchWith(upstream);
    const res = mockResponse();
    await handler(request('GET', '/api/fonts?f=' + p), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers['content-type'], 'font/woff2');
    assert.equal(res.headers['cache-control'], 'public, max-age=31536000, immutable');
    assert.deepEqual(f.calls, ['https://fonts.gstatic.com/' + p]);
  });

  test(`valid font path passes when percent-encoded: ${p}`, async () => {
    const f = fetchWith(upstream);
    const res = mockResponse();
    await handler(request('GET', '/api/fonts?f=' + encodeURIComponent(p)), res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(f.calls, ['https://fonts.gstatic.com/' + p]);
  });
}

const INVALID_PATHS = [
  's/a/b/c.woff',
  'x/a/b/c.woff2',
  's/a/b/c.woff2/extra',
  's/a b/c/d.woff2',
  's/a/b/c.woff2?x=1',
  '@evil.example/s/a/b.woff2',
  '//evil.example/s/a/b.woff2',
  'http://evil.example/s/a/b.woff2',
  'https://evil.example/s/a/b.woff2'
];

for (const p of INVALID_PATHS) {
  test(`invalid font path is rejected with 400 and no upstream call: ${p}`, async () => {
    const f = fetchWith(upstream);
    const res = mockResponse();
    await handler(request('GET', '/api/fonts?f=' + p), res);
    assert.equal(res.statusCode, 400);
    assert.equal(f.calls.length, 0);
  });
}

test('leading dot segment is rejected with 400 and no upstream call', async () => {
  const f = fetchWith(upstream);
  const res = mockResponse();
  await handler(request('GET', '/api/fonts?f=../s/a/b.woff2'), res);
  assert.equal(res.statusCode, 400);
  assert.equal(f.calls.length, 0);
});

test('dot-dot in the first segment is rejected with 400 and no upstream call', async () => {
  const f = fetchWith(upstream);
  const res = mockResponse();
  await handler(request('GET', '/api/fonts?f=s/../a/b.woff2'), res);
  assert.equal(res.statusCode, 400);
  assert.equal(f.calls.length, 0);
});

test('encoded dot-dot in the first segment is rejected with 400 and no upstream call', async () => {
  const f = fetchWith(upstream);
  const res = mockResponse();
  await handler(request('GET', '/api/fonts?f=s%2F..%2Fa%2Fb.woff2'), res);
  assert.equal(res.statusCode, 400);
  assert.equal(f.calls.length, 0);
});

test('dot-dot in a middle segment is rejected with 400 and no upstream call', { todo: 'api/fonts.js on origin/main accepts ".." in a middle segment; the pattern allows dots there' }, async () => {
  const f = fetchWith(upstream);
  const res = mockResponse();
  await handler(request('GET', '/api/fonts?f=s/a/../b.woff2'), res);
  assert.equal(res.statusCode, 400);
  assert.equal(f.calls.length, 0);
});

test('single-dot middle segment is rejected with 400 and no upstream call', { todo: 'api/fonts.js on origin/main accepts "." in a middle segment; the pattern allows dots there' }, async () => {
  const f = fetchWith(upstream);
  const res = mockResponse();
  await handler(request('GET', '/api/fonts?f=s/a/./b.woff2'), res);
  assert.equal(res.statusCode, 400);
  assert.equal(f.calls.length, 0);
});

test('encoded dot-dot in a middle segment is rejected with 400 and no upstream call', { todo: 'api/fonts.js on origin/main accepts an encoded ".." in a middle segment' }, async () => {
  const f = fetchWith(upstream);
  const res = mockResponse();
  await handler(request('GET', '/api/fonts?f=s%2Fa%2F..%2Fb.woff2'), res);
  assert.equal(res.statusCode, 400);
  assert.equal(f.calls.length, 0);
});

test('font requests always target fonts.gstatic.com', async () => {
  const f = fetchWith(upstream);
  await handler(request('GET', '/api/fonts?f=s/a/b/c.woff2'), mockResponse());
  assert.equal(f.calls.length, 1);
  assert.equal(new URL(f.calls[0]).host, 'fonts.gstatic.com');
});

test('a font upstream failure returns 502 with a short cache', async () => {
  fetchWith(() => ({ ok: false }));
  const res = mockResponse();
  await handler(request('GET', '/api/fonts?f=s/a/b/c.woff2'), res);
  assert.equal(res.statusCode, 502);
  assert.equal(res.headers['cache-control'], 'public, s-maxage=60');
});
