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
  await page.getByRole('button', { name: 'Training starten' }).click();
  await page.getByPlaceholder('Geräte oder Muskeln suchen').fill('chest press selection');
  await shot('02-picker');
  await page.locator('button.machine-row', { hasText: 'Chest Press' }).first().click();
  await page.getByRole('heading', { name: 'Chest Press' }).waitFor();

  step('log settings and sets');
  await page.getByLabel('Sitzhöhe').fill('4');
  await page.getByLabel('Rückenpolster').fill('C');
  await page.getByLabel('Satz 1 Gewicht', { exact: true }).fill('42,5');
  await page.getByLabel('Satz 1 Wiederholungen', { exact: true }).fill('10');
  await page.getByRole('button', { name: 'Satz hinzufügen', exact: true }).click();
  await page.getByRole('button', { name: 'Satz 2 Wiederholungen verringern' }).click();
  assert.equal(await page.getByLabel('Satz 2 Gewicht', { exact: true }).inputValue(), '42,5');
  assert.equal(await page.getByLabel('Satz 2 Wiederholungen', { exact: true }).inputValue(), '9');
  await shot('03-entry');
  await page.getByRole('link', { name: 'Fertig' }).click();
  await page.locator('.set-chip', { hasText: '42,5×10' }).waitFor();
  await page.locator('.set-chip', { hasText: '42,5×9' }).waitFor();
  await page.locator('.timer').waitFor();
  await page.getByText('Sitzhöhe 4').waitFor();

  step('add a cardio machine');
  await page.getByRole('link', { name: 'Gerät hinzufügen' }).click();
  await page.getByRole('tab', { name: 'Ausdauer' }).click();
  await page.locator('button.machine-row', { hasText: 'Treadmill' }).click();
  await page.getByLabel('Geschwindigkeit').fill('10,5');
  await page.getByLabel('Dauer').fill('20');
  await page.getByRole('link', { name: 'Fertig' }).click();
  await page.getByText('Geschwindigkeit 10,5 km/h').waitFor();
  await shot('04-workout');

  step('finish and see it in history');
  await page.getByRole('button', { name: 'Training beenden' }).click();
  await page.getByText('Training gespeichert').waitFor();
  await page.getByRole('navigation').getByRole('link', { name: 'Verlauf' }).click();
  await page.getByText('2 Geräte').waitFor();
  await shot('05-history');

  step('settings are remembered for the next workout');
  await page.getByRole('navigation').getByRole('link', { name: 'Training' }).click();
  await page.getByRole('button', { name: 'Training starten' }).click();
  await page.getByPlaceholder('Geräte oder Muskeln suchen').fill('chest press selection');
  await page.locator('button.machine-row', { hasText: 'Chest Press' }).first().click();
  assert.equal(await page.getByLabel('Sitzhöhe').inputValue(), '4');
  assert.equal(await page.getByLabel('Satz 1 Gewicht', { exact: true }).inputValue(), '42,5');
  await page.getByText('Letztes Mal').waitFor();
  await page.getByRole('button', { name: 'Satz 1 Gewicht erhöhen' }).click();
  await page.locator('.gain-hint', { hasText: '+2,5 kg' }).waitFor();
  await shot('03b-entry-last');
  await page.getByRole('button', { name: 'Satz 1 Gewicht verringern' }).click();
  await page.locator('.gain-hint:empty').waitFor({ state: 'attached' });

  step('custom setting on a machine');
  await page.getByRole('button', { name: '+ Einstellung' }).click();
  await page.getByPlaceholder('z. B. Fußplatte, Steckloch, Bankwinkel').fill('Foot plate');
  await page.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
  await page.getByRole('textbox', { name: 'Foot plate' }).fill('2');
  await page.getByRole('link', { name: 'Fertig' }).click();

  step('create a custom machine');
  await page.getByRole('navigation').getByRole('link', { name: 'Geräte' }).click();
  await page.getByRole('link', { name: 'Eigenes' }).click();
  await page.getByPlaceholder('z. B. Beinpresse').fill('Hammer Row');
  await page.getByRole('button', { name: 'Einstellung hinzufügen' }).click();
  await page.getByPlaceholder('Name, z. B. Sitzhöhe').fill('Chest pad');
  await page.locator('label.check-chip', { hasText: 'Rücken' }).first().click();
  await page.getByRole('button', { name: 'Gerät anlegen' }).click();
  await page.getByRole('heading', { name: 'Hammer Row' }).waitFor();
  await page.getByLabel('Chest pad').fill('5');
  await shot('06-custom');

  step('favorite and filter');
  await page.getByRole('button', { name: 'Favorit', exact: true }).click();
  await page.getByRole('navigation').getByRole('link', { name: 'Geräte' }).click();
  await page.getByRole('tab', { name: 'Favoriten' }).waitFor();
  assert.equal(await page.locator('.machine-row:visible').count(), 1);
  await shot('07-machines');

  step('progress overview and machine chart');
  await page.getByRole('navigation').getByRole('link', { name: 'Fortschritt' }).click();
  await page.getByRole('heading', { name: 'Fortschritt' }).waitFor();
  await page.getByRole('heading', { name: 'Pro Woche' }).waitFor();
  await page.locator('a.machine-row', { hasText: 'Treadmill' }).getByText('Dauer 20 min').waitFor();
  await shot('08-progress');
  await page.locator('a.machine-row', { hasText: 'Chest Press' }).click();
  await page.getByRole('heading', { name: 'Chest Press' }).waitFor();
  await page.locator('.big-num', { hasText: '42,5 kg' }).waitFor();
  await page.locator('.chart-svg circle.dot').first().waitFor();
  const box = await page.locator('.chart').boundingBox();
  await page.mouse.click(box.x + box.width - 20, box.y + box.height / 2);
  await page.locator('.chart-tip', { hasText: '42,5 kg' }).waitFor();
  await page.getByRole('tab', { name: 'Volumen' }).click();
  await page.locator('.big-num', { hasText: '1.233 kg' }).waitFor();
  await shot('09-machine-progress');

  step('export backup');
  await page.getByRole('navigation').getByRole('link', { name: 'Verlauf' }).click();
  await page.getByRole('link', { name: 'Einstellungen' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Sicherung exportieren' }).click()]);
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
  const [chooser] = await Promise.all([p2.waitForEvent('filechooser'), p2.getByRole('button', { name: 'Sicherung importieren…' }).click()]);
  await chooser.setFiles(backupPath);
  await p2.getByText('2 Trainings, 1 eigenes Gerät').waitFor();
  await p2.getByRole('button', { name: 'Ersetzen' }).click();
  await p2.getByRole('button', { name: 'Ersetzen' }).click();
  await p2.getByText('Sicherung importiert').waitFor();
  await p2.getByRole('navigation').getByRole('link', { name: 'Verlauf' }).click();
  await p2.getByText('2 Trainings').waitFor();
  await p2.getByRole('navigation').getByRole('link', { name: 'Geräte' }).click();
  await p2.getByRole('tab', { name: 'Meine Geräte' }).click();
  await p2.getByText('Hammer Row').waitFor();
  await ctx2.close();

  step('move a workout to yesterday and log one for two days ago without times');
  const dayOffset = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('sv-SE'); };
  await page.getByRole('navigation').getByRole('link', { name: 'Training' }).click();
  await page.getByRole('button', { name: 'Datum ändern' }).click();
  await page.getByLabel('Datum', { exact: true }).fill(dayOffset(1));
  await page.getByLabel('Von (optional)').fill('18:00');
  await page.getByLabel('Bis (optional)').fill('19:10');
  await shot('10a-change-date');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await page.getByText('18:00–19:10 · 1 h 10 min').waitFor();
  await page.getByRole('navigation').getByRole('link', { name: 'Training' }).click();
  await page.getByRole('button', { name: 'Vergangenes Training eintragen' }).click();
  await page.getByLabel('Datum', { exact: true }).fill(dayOffset(2));
  await page.getByRole('button', { name: 'Speichern' }).click();
  await page.getByRole('tab', { name: 'Alle' }).click();
  await page.getByPlaceholder('Geräte oder Muskeln suchen').fill('leg press');
  await page.locator('button.machine-row:visible', { hasText: 'Leg Press' }).first().click();
  await page.getByRole('link', { name: 'Fertig' }).click();
  await page.getByRole('navigation').getByRole('link', { name: 'Verlauf' }).click();
  await page.getByText('3 Trainings').waitFor();
  const rows = page.locator('.workout-row');
  assert.match(await rows.nth(1).innerText(), /18:00/);
  const untimed = await rows.nth(2).innerText();
  assert.match(untimed, /Leg Press/);
  assert.doesNotMatch(untimed, /\d:\d\d|min/);

  step('finish a backdated running workout without entering times');
  await page.getByRole('navigation').getByRole('link', { name: 'Training' }).click();
  await page.getByRole('button', { name: 'Training starten' }).click();
  await page.getByRole('tab', { name: 'Alle' }).click();
  await page.getByPlaceholder('Geräte oder Muskeln suchen').fill('leg press');
  await page.locator('button.machine-row:visible', { hasText: 'Leg Press' }).first().click();
  await page.getByRole('link', { name: 'Fertig' }).click();
  await page.getByRole('button', { name: 'Datum ändern' }).click();
  await page.getByLabel('Datum', { exact: true }).fill(dayOffset(3));
  await page.getByLabel('Von (optional)').fill('');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await page.getByRole('button', { name: 'Training beenden' }).click();
  await page.getByText('Training gespeichert').waitFor();
  await page.getByRole('navigation').getByRole('link', { name: 'Verlauf' }).click();
  await page.getByText('4 Trainings').waitFor();
  assert.doesNotMatch(await page.locator('.workout-row').nth(3).innerText(), /\d:\d\d|min|läuft/i);
  await shot('10b-history-dates');

  step('copy a workout to another day and repeat the last one');
  await page.locator('.workout-row').nth(1).click();
  await page.getByRole('button', { name: 'Kopieren' }).click();
  await shot('10c-copy-dialog');
  await page.getByRole('button', { name: 'Anderer Tag' }).click();
  await page.getByLabel('Datum', { exact: true }).fill(dayOffset(4));
  await page.getByRole('button', { name: 'Speichern' }).click();
  await page.getByText('Training kopiert').waitFor();
  await page.locator('.set-chip', { hasText: '42,5×10' }).waitFor();
  await page.getByText('Foot plate 2').waitFor();
  await page.getByRole('navigation').getByRole('link', { name: 'Verlauf' }).click();
  await page.getByText('5 Trainings').waitFor();
  assert.match(await page.locator('.workout-row').nth(4).innerText(), /Chest Press/);
  await page.getByRole('navigation').getByRole('link', { name: 'Training' }).click();
  await page.getByRole('button', { name: 'Letztes Training wiederholen' }).click();
  await page.getByRole('button', { name: 'Training beenden' }).waitFor();
  await page.locator('.entry-card').first().waitFor();
  await page.getByRole('button', { name: 'Training beenden' }).click();
  await page.getByText('Training gespeichert').waitFor();
  await page.getByRole('navigation').getByRole('link', { name: 'Verlauf' }).click();
  await page.getByText('6 Trainings').waitFor();

  step('start screen: week card and a favourite starts a workout');
  await page.getByRole('navigation').getByRole('link', { name: 'Training' }).click();
  await page.locator('.week-card .day.done').first().waitFor();
  await page.locator('.last-card').waitFor();
  await shot('12-start-filled');
  await page.getByRole('button', { name: 'Training mit Hammer Row starten' }).click();
  await page.getByRole('heading', { name: 'Hammer Row' }).waitFor();
  await page.getByRole('link', { name: 'Fertig' }).click();
  await page.getByRole('button', { name: 'Training beenden' }).click();
  await page.getByText('Training gespeichert').waitFor();
  await page.getByRole('navigation').getByRole('link', { name: 'Verlauf' }).click();

  step('switch language: Swedish, then English');
  await page.getByRole('link', { name: 'Einstellungen' }).click();
  await page.getByLabel('App-Sprache').selectOption('sv');
  await page.getByRole('heading', { name: 'Inställningar' }).waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'), 'sv');
  await page.getByRole('navigation').getByRole('link', { name: 'Maskiner' }).click();
  await page.getByRole('tab', { name: 'Alla' }).click();
  await page.locator('a.machine-row', { hasText: 'Chest Press' }).first().click();
  await page.getByText('Sittande horisontell press').waitFor();
  await page.getByLabel('Sitthöjd').waitFor();
  await shot('11-swedish');
  await page.getByRole('navigation').getByRole('link', { name: 'Historik' }).click();
  await page.getByRole('link', { name: 'Inställningar' }).click();
  await page.getByLabel('Appens språk').selectOption('en');
  await page.getByRole('heading', { name: 'Settings' }).waitFor();
  await page.reload();
  await page.getByRole('navigation').getByRole('link', { name: 'Machines' }).waitFor();
  await page.getByLabel('App language').selectOption('auto');
  await page.getByRole('heading', { name: 'Einstellungen' }).waitFor();

  step('icon URLs return the image, not the app page');
  for (const icon of ['icons/setto-apple-touch-180.png', 'icons/setto-192.png']) {
    const res = await page.goto(`${BASE}${icon}`);
    assert.match(res.headers()['content-type'] || '', /^image\/png/, `${icon} served as ${res.headers()['content-type']}`);
  }
  await page.goto(BASE);
  await page.getByRole('navigation').waitFor();

  step('works offline');
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('navigation').getByRole('link', { name: 'Geräte' }).click();
  await page.getByRole('tab', { name: 'Alle' }).click();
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
