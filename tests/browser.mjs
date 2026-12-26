// Klickt den ganzen Ablauf einmal in Chrome durch: hochladen, öffnen, bearbeiten, löschen.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const URL_ = process.env.PORTAL_URL ?? 'http://localhost:8080';
const browser = await chromium.launch({ channel: 'chrome' });
const s = await browser.newPage();
s.setDefaultTimeout(8000);
const jsFehler = [];
s.on('pageerror', e => jsFehler.push(e.message));
const datei = text => ({
  name: 'lektion.html', mimeType: 'text/html',
  buffer: Buffer.from(`<!DOCTYPE html><title>Zellen</title><h1>${text}</h1><script>localStorage.setItem('stand','1');document.body.append('läuft')</script>`),
});

try {
  await s.goto(URL_);
  await s.click('#btn-hochladen');
  await s.setInputFiles('#dlg-neu [name=datei]', datei('Version 1'));
  await s.waitForFunction(() => document.querySelector('#dlg-neu [name=titel]').value === 'Zellen');
  await s.locator('#ebenen input').nth(0).fill('Biologie');
  await s.click('#btn-ebene');
  await s.locator('#ebenen input').nth(1).fill('Grundlagen');
  assert.equal(await s.textContent('#vorschau'), 'Im Menü: Biologie › Grundlagen › Zellen');
  await s.click('#dlg-neu [type=submit]');
  await s.frameLocator('#buehne iframe').getByText('läuft').waitFor();
  assert.equal(await s.locator('#menue .aktiv .titel').innerText(), 'Zellen');

  assert.match(await s.locator('#menue .aktiv time').innerText(), /^\d\d\.\d\d\.\d{4}, \d\d:\d\d$/);

  await s.click('#btn-bearbeiten');
  await s.fill('#dlg-bearbeiten [name=titel]', 'Die Zelle');
  await s.setInputFiles('#dlg-bearbeiten [name=datei]', datei('Version 2'));
  await s.click('#dlg-bearbeiten [type=submit]');
  await s.frameLocator('#buehne iframe').getByText('Version 2').waitFor();
  assert.equal(await s.locator('#menue .aktiv .titel').innerText(), 'Die Zelle');

  await s.click('#pfad >> text=Biologie');
  await s.locator('.uebersicht h1', { hasText: 'Biologie' }).waitFor();
  await s.click('.liste >> text=Grundlagen');
  assert.match(await s.locator('.liste li', { hasText: 'Die Zelle' }).locator('time').innerText(), /^\d\d\.\d\d\.\d{4}, \d\d:\d\d$/);
  const papierkorb = s.getByRole('button', { name: '„Die Zelle“ löschen' });
  await papierkorb.click();
  await s.click('#dlg-frage >> text=Abbrechen');
  assert.equal(await s.locator('#menue a').count(), 3, 'Abbrechen in der Zeile löscht nichts');
  await papierkorb.click();
  await s.click('#frage-ja');
  await papierkorb.waitFor({ state: 'detached' });
  assert.equal(await s.locator('.uebersicht h1').innerText(), 'Grundlagen', 'bleibt in der Liste');
  await s.click('#pfad >> text=Biologie');
  await s.locator('.uebersicht h1', { hasText: 'Biologie' }).waitFor();
  await s.click('#btn-loeschen');
  await s.click('#dlg-frage >> text=Abbrechen');
  assert.equal(await s.locator('#menue a').count(), 2, 'Abbrechen löscht nichts');
  await s.click('#btn-loeschen');
  await s.click('#frage-ja');
  await s.getByText('Das Menü ist noch leer.').waitFor();
  assert.deepEqual(jsFehler, []);
  console.log('ok    Browser-Ablauf');
} catch (e) {
  console.log(e.stack);
  console.log(`::error title=Browser-Test::${String(e.message).replace(/\s+/g, ' ')}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
