// Contact form, email copy and résumé, with the mail service mocked so nothing is really sent. node scripts/check-contact.mjs [base]
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const base = process.argv[2] ?? 'http://localhost:4321';
const browser = await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
const page = await ctx.newPage();
let mode = 'ok', posts = [];
await page.route('https://api.web3forms.com/**', async (r) => {
  posts.push(r.request().postData());
  if (mode === 'down') return r.abort();
  await new Promise((f) => setTimeout(f, 300));
  return r.fulfill({ status: mode === 'ok' ? 200 : 400, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ success: mode === 'ok', message: 'x' }) });
});
await page.goto(`${base}/?ist=13:00`);
const card = page.locator('footer .card'), send = card.getByRole('button', { name: /Send message|Sending/ }), wrong = card.locator('.wrong:not(:empty)');
await send.click();
assert.equal(await wrong.count(), 3); assert.equal(posts.length, 0);
assert.equal(await page.evaluate(() => document.activeElement.id), 'c-name');
await card.getByLabel('Your name').fill('Test Person'); await card.getByLabel('Your email').fill('nope'); await card.getByLabel('What’s on your mind?').fill('Hello there');
await send.click(); assert.match(await wrong.first().textContent(), /complete/); assert.equal(posts.length, 0);
await card.getByLabel('Your email').fill('test@example.com'); assert.equal(await wrong.count(), 0);
for (mode of ['down', 'refused']) {
  await send.click(); await card.locator('[data-status]:not(:empty)').waitFor();
  assert.equal(await card.getByLabel('What’s on your mind?').inputValue(), 'Hello there', 'a failed message is kept');
}
mode = 'ok'; posts = [];
await send.dblclick(); await card.getByText('Message sent!').waitFor();
assert.equal(posts.length, 1, 'a double click sends once');
for (const part of ['access_key', '76da9979', 'Test Person', 'test@example.com', 'Hello there', 'New message from your portfolio']) assert.ok(posts[0].includes(part), part);
assert.ok(!posts[0].includes('botcheck'));
await card.getByRole('button', { name: 'Send another message' }).click(); assert.equal(await card.getByLabel('Your name').inputValue(), '');
await card.getByRole('button', { name: 'Copy email' }).click(); await card.getByText('Copied').waitFor();
assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'uiuxwithshree@gmail.com');
const [file] = await Promise.all([page.waitForEvent('download'), card.getByRole('link', { name: /Download résumé/ }).click()]);
assert.equal(file.suggestedFilename().toLowerCase(), 'shree_chaurasia_product_designer_resume.pdf');   // Vercel names it after the file itself
const stage = page.locator('.ember .stage'); await stage.scrollIntoViewIfNeeded(); await stage.hover(); await page.waitForTimeout(400);
assert.equal(await stage.locator('.sheet').evaluate((e) => getComputedStyle(e).transform), 'none', 'Ember stays still on hover');
console.log('contact form, email copy, résumé and still mockups: all good');
await browser.close();
