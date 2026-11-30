// End-to-end smoke test in a headless phone-sized browser.
// Run: npm run test:e2e   (uses the Playwright that is installed on the machine)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const PORT = 8123;
const BASE = `http://localhost:${PORT}/`;
const shots = process.env.SHOTS_DIR;

const server = spawn(process.execPath, ['scripts/serve.mjs', String(PORT)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 400));

const browser = await chromium.launch();
const context = await browser.newContext({ ...devices['Pixel 7'], acceptDownloads: true, locale: 'de-DE' });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const shot = async (name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };
const step = (name) => console.log('•', name);

try {
  await page.goto(BASE);
  await page.waitForFunction(() => navigator.serviceWorker?.controller, null, { timeout: 10000 });
  await shot('01-start');

  step('start a workout and pick a machine');
  await page.getByRole('button', { name: 'Start workout' }).click();
  await page.getByPlaceholder('Search machines or muscles').fill('chest press selection');
  await shot('02-picker');
  await page.locator('button.machine-row', { hasText: 'Chest Press' }).first().click();
  await page.getByRole('heading', { name: 'Chest Press' }).waitFor();

  step('log settings and sets');
  await page.getByLabel('Seat height').fill('4');
  await page.getByLabel('Back pad').fill('C');
  await page.getByLabel('Set 1 weight', { exact: true }).fill('42,5');
  await page.getByLabel('Set 1 reps', { exact: true }).fill('10');
  await page.getByRole('button', { name: 'Add set', exact: true }).click();
  await page.getByRole('button', { name: 'Decrease Set 2 reps' }).click();
  assert.equal(await page.getByLabel('Set 2 weight', { exact: true }).inputValue(), '42,5');
  assert.equal(await page.getByLabel('Set 2 reps', { exact: true }).inputValue(), '9');
  await shot('03-entry');
  await page.getByRole('link', { name: 'Done' }).click();
  await page.getByText('42,5×10 · 42,5×9 kg').waitFor();
  await page.getByText('Seat height 4').waitFor();

  step('add a cardio machine');
  await page.getByRole('link', { name: 'Add machine' }).click();
  await page.getByRole('tab', { name: 'Cardio' }).click();
  await page.locator('button.machine-row', { hasText: 'Treadmill' }).click();
  await page.getByLabel('Speed').fill('10,5');
  await page.getByLabel('Duration').fill('20');
  await page.getByRole('link', { name: 'Done' }).click();
  await page.getByText('Speed 10,5 km/h').waitFor();
  await shot('04-workout');

  step('finish and see it in history');
  await page.getByRole('button', { name: 'Finish workout' }).click();
  await page.getByText('Workout saved').waitFor();
  await page.getByRole('navigation').getByRole('link', { name: 'History' }).click();
  await page.getByText('2 machines').waitFor();
  await shot('05-history');

  step('settings are remembered for the next workout');
  await page.getByRole('navigation').getByRole('link', { name: 'Workout' }).click();
  await page.getByRole('button', { name: 'Start workout' }).click();
  await page.getByPlaceholder('Search machines or muscles').fill('chest press selection');
  await page.locator('button.machine-row', { hasText: 'Chest Press' }).first().click();
  assert.equal(await page.getByLabel('Seat height').inputValue(), '4');
  assert.equal(await page.getByLabel('Set 1 weight', { exact: true }).inputValue(), '42,5');
  await page.getByText('Last time').waitFor();

  step('custom setting on a machine');
  await page.getByRole('button', { name: '+ Add setting' }).click();
  await page.getByPlaceholder('e.g. Foot plate, Pin hole, Bench angle').fill('Foot plate');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('textbox', { name: 'Foot plate' }).fill('2');
  await page.getByRole('link', { name: 'Done' }).click();

  step('create a custom machine');
  await page.getByRole('navigation').getByRole('link', { name: 'Machines' }).click();
  await page.getByRole('link', { name: 'Custom' }).click();
  await page.getByPlaceholder('e.g. Leg Press').fill('Hammer Row');
  await page.getByRole('button', { name: 'Add setting' }).click();
  await page.getByPlaceholder('Setting name, e.g. Seat height').fill('Chest pad');
  await page.locator('label.check-chip', { hasText: 'back' }).first().click();
  await page.getByRole('button', { name: 'Create machine' }).click();
  await page.getByRole('heading', { name: 'Hammer Row' }).waitFor();
  await page.getByLabel('Chest pad').fill('5');
  await shot('06-custom');

  step('favorite and filter');
  await page.getByRole('button', { name: 'Favorite' }).click();
  await page.getByRole('navigation').getByRole('link', { name: 'Machines' }).click();
  await page.getByRole('tab', { name: 'Favorites' }).waitFor();
  assert.equal(await page.locator('.machine-row:visible').count(), 1);
  await shot('07-machines');

  step('progress overview and machine chart');
  await page.getByRole('navigation').getByRole('link', { name: 'Progress' }).click();
  await page.getByRole('heading', { name: 'Progress' }).waitFor();
  await page.getByText('Per week').waitFor();
  await page.locator('a.machine-row', { hasText: 'Treadmill' }).getByText('Duration 20 min').waitFor();
  await shot('08-progress');
  await page.locator('a.machine-row', { hasText: 'Chest Press' }).click();
  await page.getByRole('heading', { name: 'Chest Press' }).waitFor();
  await page.locator('.big-num', { hasText: '42,5 kg' }).waitFor();
  await page.locator('.chart-svg circle.dot').first().waitFor();
  const box = await page.locator('.chart').boundingBox();
  await page.mouse.click(box.x + box.width - 20, box.y + box.height / 2);
  await page.locator('.chart-tip', { hasText: '42,5 kg' }).waitFor();
  await page.getByRole('tab', { name: 'Volume' }).click();
  await page.locator('.big-num', { hasText: '1.233 kg' }).waitFor();
  await shot('09-machine-progress');

  step('export backup');
  await page.getByRole('navigation').getByRole('link', { name: 'Settings' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export backup' }).click()]);
  const backupPath = await download.path();
  const backup = JSON.parse(await readFile(backupPath, 'utf8'));
  assert.equal(backup.app, 'setto');
  assert.equal(backup.data.workouts.length, 2);
  assert.equal(backup.data.machines.length, 1);
  await shot('10-settings');

  step('import (replace) into a fresh browser profile');
  const ctx2 = await browser.newContext({ ...devices['Pixel 7'], locale: 'de-DE' });
  const p2 = await ctx2.newPage();
  p2.on('pageerror', (e) => errors.push(e.message));
  await p2.goto(`${BASE}#/settings`);
  const [chooser] = await Promise.all([p2.waitForEvent('filechooser'), p2.getByRole('button', { name: 'Import backup…' }).click()]);
  await chooser.setFiles(backupPath);
  await p2.getByText('2 workouts, 1 custom machines').waitFor();
  await p2.getByRole('button', { name: 'Replace' }).click();
  await p2.getByRole('button', { name: 'Replace' }).click();
  await p2.getByText('Backup imported').waitFor();
  await p2.getByRole('navigation').getByRole('link', { name: 'History' }).click();
  await p2.getByText('2 workouts').waitFor();
  await p2.getByRole('navigation').getByRole('link', { name: 'Machines' }).click();
  await p2.getByRole('tab', { name: 'My machines' }).click();
  await p2.getByText('Hammer Row').waitFor();
  await ctx2.close();

  step('works offline');
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('navigation').getByRole('link', { name: 'Machines' }).click();
  await page.getByRole('tab', { name: 'All' }).click();
  await page.getByText('Leg Press').first().waitFor();
  await context.setOffline(false);

  assert.deepEqual(errors, [], 'console errors');
  console.log('E2E passed');
} catch (err) {
  await shot('zz-failure');
  console.error('E2E failed:', err.message, '\nconsole errors:', errors);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.kill();
}
