import {expect, test} from '@playwright/test';

/**
 * The home cleaning site shares the app with the main site and is told apart by the host:
 * kotisiivous.localhost resolves to this machine, like kotisiivous.puropesu.fi resolves to the deployment.
 */
const PORT = Number(process.env.E2E_PORT ?? 3210);
const CLEANING = `http://kotisiivous.localhost:${PORT}`;

test('the cleaning site answers only on its own host', async ({request}) => {
  for (const path of ['/', '/ru', '/en', '/robots.txt', '/sitemap.xml']) {
    expect((await request.get(`${CLEANING}${path}`)).status(), path).toBe(200);
  }
  // pages of the main site and the back offices do not exist on the subdomain
  for (const path of ['/hinnasto', '/varaa-aika', '/ru/ceny', '/admin', '/staff', '/kotisiivous/fi']) {
    expect((await request.get(`${CLEANING}${path}`)).status(), path).toBe(404);
  }
  expect(await (await request.get(`${CLEANING}/robots.txt`)).text()).toContain('kotisiivous.puropesu.fi/sitemap.xml');

  // and the main domain does not show the cleaning pages under any address
  for (const path of ['/kotisiivous', '/kotisiivous/fi', '/kotisiivous/ru', '/kotisiivous/sitemap.xml', '/kotisiivous/robots.txt']) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
  expect(await (await request.get('/robots.txt')).text()).toContain('https://puropesu.fi/sitemap.xml');
  expect(await (await request.get('/')).text()).not.toContain('Kotisiivous');
});

test('a visitor leaves a callback request; the city follows the postal code and can be corrected', async ({browser}) => {
  // own address for the rate limit
  const context = await browser.newContext({extraHTTPHeaders: {'x-forwarded-for': '203.0.113.71'}});
  const page = await context.newPage();
  await page.goto(CLEANING);
  await expect(page.getByRole('heading', {level: 1})).toContainText('Kotisiivous');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://kotisiivous.puropesu.fi');

  const form = page.locator('form');
  await form.getByRole('button', {name: 'Jätä soittopyyntö'}).click();
  await expect(form.getByText('Täytä tämä kenttä.').first()).toBeVisible();

  await form.getByLabel('Nimi').fill('Testi Asiakas');
  await form.getByLabel('Puhelinnumero').fill('040 123 4567');
  await form.getByLabel('Siivouksen tyyppi').selectOption('move_out');
  await form.getByLabel('Pinta-ala, m²').fill('56');
  await form.getByLabel('Huoneiden määrä').selectOption('3');

  const city = form.getByLabel('Postitoimipaikka');
  await form.getByLabel('Postinumero').fill('00100');
  await expect(city).toHaveValue('Helsinki');
  // another postal code replaces the city the lookup wrote…
  await form.getByLabel('Postinumero').fill('02100');
  await expect(city).toHaveValue('Espoo');
  // …but never one the visitor typed
  await city.fill('Tapiola');
  const lookup = page.waitForResponse((res) => res.url().includes('/api/travel?postal=00100'));
  await form.getByLabel('Postinumero').fill('00100');
  await lookup;
  await expect(city).toHaveValue('Tapiola');

  await form.getByLabel('Katuosoite').fill('Testikatu 1 A 2');
  await form.getByRole('checkbox').check();
  await form.getByRole('button', {name: 'Jätä soittopyyntö'}).click();
  await expect(page.getByRole('status')).toContainText('Saimme soittopyyntösi');
  await context.close();
});
