import {expect, test} from '@playwright/test';
import {dismissCookies} from './helpers';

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

test('the page shows the hourly rate, indicative prices and the way to upholstery cleaning', async ({page}) => {
  // a first-time visitor is asked about cookies here too: the site carries the same Tag Manager container
  await page.goto(CLEANING);
  await expect(page.locator('[data-cookie-banner]')).toBeVisible();
  await page.getByRole('button', {name: 'Vain välttämättömät'}).click();
  await expect(page.locator('[data-cookie-banner]')).toHaveCount(0);
  await expect(page.locator('[data-cleaning-rate]')).toContainText('48,20');
  // 40 m² of regular cleaning: 2 h at the hourly rate
  const prices = page.getByRole('table');
  await expect(prices.getByRole('row', {name: /enintään 40 m²/})).toContainText('noin 96');
  await expect(page.getByRole('heading', {name: 'Miksi Puro'})).toBeVisible();
  await expect(page.getByRole('link', {name: 'Siirry sohvanpesun sivulle'})).toHaveAttribute('href', 'https://puropesu.fi');
  // the placeholder business ID of a fresh install is never printed
  await expect(page.locator('footer')).not.toContainText('0000000-0');
});

test('a visitor leaves a callback request with four fields and sees the indicative price', async ({browser}) => {
  // own address for the rate limit
  const context = await browser.newContext({extraHTTPHeaders: {'x-forwarded-for': '203.0.113.71'}});
  const page = await context.newPage();
  await dismissCookies(page);
  await page.goto(CLEANING);
  await expect(page.getByRole('heading', {level: 1})).toContainText('Kotisiivous');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://kotisiivous.puropesu.fi');

  const leadEvents = () =>
    page.evaluate(() => ((window as unknown as {dataLayer?: {event?: string; form_name?: string}[]}).dataLayer ?? []).filter((e) => e.event === 'form_submit_success'));

  const form = page.locator('form');
  await form.getByRole('button', {name: 'Jätä soittopyyntö'}).click();
  await expect(form.getByText('Täytä tämä kenttä.').first()).toBeVisible();
  // a form that did not pass validation is not a lead
  expect(await leadEvents()).toHaveLength(0);

  await form.getByLabel('Nimi').fill('Testi Asiakas');
  await form.getByLabel('Puhelinnumero').fill('040 123 4567');
  // the address is not asked for at all
  await expect(form.getByLabel('Katuosoite')).toHaveCount(0);

  const estimate = form.locator('[data-cleaning-estimate]');
  await form.getByLabel('Pinta-ala, m²').fill('56');
  await expect(estimate).toContainText('noin 3 h');
  await expect(estimate).toContainText('145');
  await form.getByLabel('Siivouksen tyyppi').selectOption('move_out');
  await expect(estimate).toContainText('noin 6,5 h');

  // optional details stay folded until asked for; the town follows the postal code
  await expect(form.getByLabel('Postinumero')).toHaveCount(0);
  await form.getByRole('button', {name: /Lisää tietoja/}).click();
  await form.getByLabel('Postinumero').fill('02100');
  await expect(form.getByText('Postitoimipaikka: Espoo')).toBeVisible();

  await form.getByRole('checkbox').check();
  await form.getByRole('button', {name: 'Jätä soittopyyntö'}).click();
  await expect(page.getByRole('status')).toContainText('Saimme soittopyyntösi');
  // the conversion event for Tag Manager: once, after the server accepted the request
  expect(await leadEvents()).toEqual([expect.objectContaining({form_name: 'soittopyynto', cleaning_type: 'move_out'})]);
  await context.close();
});
