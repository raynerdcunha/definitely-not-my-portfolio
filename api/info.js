async function getJson(url, ms) {
try {
const r = await fetch(url, { signal: AbortSignal.timeout(ms) });
if (!r.ok) return null;
return await r.json();
} catch (e) {
return null;
}
}

function readHeader(value) {
if (!value) return '';
try {
return decodeURIComponent(String(value));
} catch (e) {
return String(value);
}
}

module.exports = async function handler(req, res) {
if (req.method !== 'GET') {
res.setHeader('Allow', 'GET');
return res.status(405).end();
}
if (req.headers['sec-fetch-site'] === 'cross-site') {
return res.status(403).end();
}
const h = req.headers;
const city = readHeader(h['x-vercel-ip-city']);
const area = readHeader(h['x-vercel-ip-country-region']);
const cc = readHeader(h['x-vercel-ip-country']);
const lat = parseFloat(h['x-vercel-ip-latitude']);
const lon = parseFloat(h['x-vercel-ip-longitude']);
let country = cc;
try {
country = new Intl.DisplayNames(['en'], { type: 'region' }).of(cc) || cc;
} catch (e) {
country = cc;
}
const region = [city, area, country].filter(Boolean).join(', ');
const weatherUrl = Number.isFinite(lat) && Number.isFinite(lon)
? 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon + '&current=temperature_2m,weather_code'
: null;
const [w, c] = await Promise.all([
weatherUrl ? getJson(weatherUrl, 4000) : Promise.resolve(null),
getJson('https://abacus.jasoncameron.dev/hit/rayner-dcunha-portfolio/visits', 4000)
]);
const weather = w && w.current ? { temp: w.current.temperature_2m, code: w.current.weather_code } : null;
const count = c && typeof c.value === 'number' ? c.value : null;
res.setHeader('Cache-Control', 'no-store');
return res.status(200).json({ region: region || null, weather, count });
};
