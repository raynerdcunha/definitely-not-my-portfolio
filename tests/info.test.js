const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const handler = require('../api/info.js');
const { mockResponse, request, installFetch } = require('./helpers.js');

const METEO = 'https://api.open-meteo.com/v1/forecast';
const COUNTER = 'https://abacus.jasoncameron.dev/hit/rayner-dcunha-portfolio/visits';

const GEO = {
  'x-vercel-ip-city': 'Testville',
  'x-vercel-ip-country-region': 'Testshire',
  'x-vercel-ip-country': 'DE',
  'x-vercel-ip-latitude': '52.52',
  'x-vercel-ip-longitude': '13.405'
};

let active = null;

afterEach(() => {
  if (active) active.restore();
  active = null;
});

function upstream({ weather = { current: { temperature_2m: 3.5, weather_code: 3 } }, count = { value: 42 } } = {}) {
  return (url) => {
    if (url.startsWith(METEO)) return { ok: true, json: async () => weather };
    if (url === COUNTER) return { ok: true, json: async () => count };
    return { ok: false };
  };
}

function run(req, responder) {
  active = installFetch(responder);
  const res = mockResponse();
  return handler(req, res).then(() => ({ res, calls: active.calls }));
}

test('rejects methods other than GET with 405 and no upstream call', async () => {
  const { res, calls } = await run(request('POST', '/api/info', GEO), upstream());
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.allow, 'GET');
  assert.equal(calls.length, 0);
});

test('cross-site requests are refused with 403 and no upstream call', async () => {
  const { res, calls } = await run(
    request('GET', '/api/info', { ...GEO, 'sec-fetch-site': 'cross-site' }),
    upstream()
  );
  assert.equal(res.statusCode, 403);
  assert.equal(calls.length, 0);
});

for (const site of ['same-origin', 'same-site', 'none']) {
  test(`requests with sec-fetch-site ${site} are served`, async () => {
    const { res } = await run(request('GET', '/api/info', { ...GEO, 'sec-fetch-site': site }), upstream());
    assert.equal(res.statusCode, 200);
  });
}

test('requests without sec-fetch-site are served', async () => {
  const { res } = await run(request('GET', '/api/info', GEO), upstream());
  assert.equal(res.statusCode, 200);
});

test('response has exactly region, weather and count, and is not cached', async () => {
  const { res } = await run(request('GET', '/api/info', GEO), upstream());
  assert.equal(res.statusCode, 200);
  assert.deepEqual(Object.keys(res.body).sort(), ['city', 'count', 'countryCode', 'region', 'weather']);
  assert.deepEqual(res.body, {
    city: 'Testville',
    region: 'Testshire',
    countryCode: 'DE',
    weather: { temp: 3.5, code: 3 },
    count: 42
  });
  assert.equal(res.headers['cache-control'], 'no-store');
});

test('weather request carries the coordinates from the headers', async () => {
  const { calls } = await run(request('GET', '/api/info', GEO), upstream());
  const weatherUrl = calls.find((u) => u.startsWith(METEO));
  assert.equal(
    weatherUrl,
    METEO + '?latitude=52.52&longitude=13.405&current=temperature_2m,weather_code'
  );
  assert.ok(calls.includes(COUNTER));
});

test('percent-encoded header values are decoded', async () => {
  const { res } = await run(
    request('GET', '/api/info', { 'x-vercel-ip-city': 'S%C3%A3o%20Paulo' }),
    upstream()
  );
  assert.equal(res.body.city, 'São Paulo');
});

test('without coordinates no weather request is made and weather is null', async () => {
  const { res, calls } = await run(
    request('GET', '/api/info', { 'x-vercel-ip-city': 'Testville' }),
    upstream()
  );
  assert.equal(res.statusCode, 200);
  assert.equal(calls.some((u) => u.startsWith(METEO)), false);
  assert.equal(res.body.weather, null);
  assert.equal(res.body.city, 'Testville');
});

test('without any location headers the location fields are null', async () => {
  const { res } = await run(request('GET', '/api/info', {}), upstream());
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.city, null);
  assert.equal(res.body.region, null);
  assert.equal(res.body.countryCode, null);
  assert.equal(res.body.weather, null);
  assert.equal(res.body.count, 42);
});

test('upstream network failures still return 200 with null weather and count', async () => {
  const failing = () => {
    throw new Error('network down');
  };
  const { res } = await run(request('GET', '/api/info', GEO), failing);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { city: 'Testville', region: 'Testshire', countryCode: 'DE', weather: null, count: null });
});

test('non-OK upstream responses become null values', async () => {
  const { res } = await run(request('GET', '/api/info', GEO), () => ({ ok: false }));
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.weather, null);
  assert.equal(res.body.count, null);
});

test('a counter value that is not a number becomes null', async () => {
  const { res } = await run(request('GET', '/api/info', GEO), upstream({ count: { value: '42' } }));
  assert.equal(res.body.count, null);
});

test('a weather payload without current data becomes null', async () => {
  const { res } = await run(request('GET', '/api/info', GEO), upstream({ weather: {} }));
  assert.equal(res.body.weather, null);
  assert.equal(res.body.count, 42);
});
