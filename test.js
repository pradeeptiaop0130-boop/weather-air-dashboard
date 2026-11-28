const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  let mode;
  const geo = { results: [{ name: 'MOCKCITY', country: 'Testland', latitude: 1, longitude: 2 }] };
  const weather = { current: { time: '2000-01-01T00:00', temperature_2m: 0, relative_humidity_2m: 50, wind_speed_10m: 0, weather_code: 0 } };
  const air = { current: { time: '2000-01-01T00:00', european_aqi: 0, pm2_5: 0, pm10: null } };
  await page.route('https://*.open-meteo.com/**', async (route) => {
    const url = route.request().url();
    const kind = url.includes('geocoding') ? 'geo' : url.includes('air-quality') ? 'air' : 'weather';
    if (mode === kind + '-down') return route.abort();
    if (mode === kind + '-500') return route.fulfill({ status: 500, body: '' });
    if (mode === kind + '-empty') return route.fulfill({ body: '', headers: { 'access-control-allow-origin': '*' } });
    if (mode === kind + '-slow') await new Promise((r) => setTimeout(r, 11000));
    const body = mode === 'invalid' && kind === 'geo' ? {} : { geo, weather, air }[kind];
    route.fulfill({ json: body, headers: { 'access-control-allow-origin': '*' } }).catch(() => {});
  });
  await page.goto('http://localhost:8000');
  const cases = [['ok', 'Both data sources'], ['invalid', 'No matching city'], ['geo-down', 'City search failed'],
    ['weather-500', 'Only one'], ['air-down', 'Only one'], ['air-empty', 'Only one'], ['weather-slow', 'Only one']];
  let failed = 0;
  for (const [name, expected] of cases) {
    mode = name;
    await page.fill('#city', 'test');
    await page.click('#search button');
    const ok = await page.waitForFunction((t) => document.querySelector('#status').textContent.includes(t), expected, { timeout: 15000 }).then(() => true, () => false);
    if (!ok) failed++;
    console.log(ok ? 'PASS' : 'FAIL', name);
  }
  for (const width of [375, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    mode = 'ok';
    await page.click('#search button');
    await page.waitForSelector('#dashboard:not([hidden])');
    const ok = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    if (!ok) failed++;
    console.log(ok ? 'PASS' : 'FAIL', 'no horizontal scroll at', width);
  }
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
