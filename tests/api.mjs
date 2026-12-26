// Prüft api.php und datei.php gegen einen laufenden, leeren Server.
import assert from 'node:assert/strict';

const URL_ = process.env.PORTAL_URL ?? 'http://localhost:8080';
const html = t => new File([`<!DOCTYPE html><title>${t}</title><p>${t} äöü</p>`], `${t}.html`, { type: 'text/html' });

async function post(daten, kopf = { 'X-Lernportal': '1' }) {
  const f = new FormData();
  for (const [k, v] of Object.entries(daten)) f.set(k, Array.isArray(v) ? JSON.stringify(v) : v);
  const r = await fetch(`${URL_}/api.php`, { method: 'POST', body: f, headers: kopf });
  return { status: r.status, ...(await r.json()) };
}
const hoch = (pfad, titel, datei = html(titel), mehr = {}) => post({ aktion: 'hochladen', pfad, titel, datei, ...mehr });
const seite = id => fetch(`${URL_}/datei.php?id=${id}`);
const titelUnter = (r, eltern) => r.punkte.filter(p => p.eltern === eltern).map(p => p.titel);

const tests = {
  async 'Start ist leer'() {
    const r = await fetch(`${URL_}/api.php`);
    assert.deepEqual(await r.json(), { punkte: [] });
  },
  async 'Upload legt Pfad an und wird unverändert ausgeliefert'() {
    const r = await hoch(['Mathe', 'Algebra'], 'Brüche');
    assert.equal(r.status, 200, r.fehler);
    assert.deepEqual(r.punkte.map(p => p.titel).sort(), ['Algebra', 'Brüche', 'Mathe']);
    const s = await seite(r.id);
    assert.equal(s.headers.get('content-type').toLowerCase().replace(' ', ''), 'text/html;charset=utf-8');
    assert.equal(await s.text(), await html('Brüche').text());
    const nochmal = await fetch(`${URL_}/datei.php?id=${r.id}`, { headers: { 'If-None-Match': s.headers.get('etag') } });
    assert.equal(nochmal.status, 304);
  },
  async 'Vorhandene Menüpunkte werden wiederverwendet, auch bei anderer Schreibweise'() {
    const r = await hoch(['mathe', 'ALGEBRA'], 'Potenzen');
    assert.equal(r.punkte.length, 4);
  },
  async 'Gleicher Titel: erst Rückfrage, dann ersetzen'() {
    const r = await hoch(['Mathe', 'Algebra'], 'Brüche', html('Neu'));
    assert.equal(r.status, 409);
    assert.equal(r.art, 'existiert');
    const e = await hoch(['Mathe', 'Algebra'], 'Brüche', html('Neu'), { ersetzen: '1' });
    assert.equal(e.status, 200);
    assert.equal(e.punkte.length, 4);
    assert.match(await (await seite(e.id)).text(), /Neu äöü/);
  },
  async 'Datum der HTML-Datei wird gemerkt und übersteht Umbenennen'() {
    const stand = r => r.punkte.find(p => p.id === r.id).stand;
    let r = await hoch(['Datum'], 'Alt', html('Alt'), { stand: '1700000000' });
    assert.equal(stand(r), 1700000000);
    r = await post({ aktion: 'bearbeiten', id: r.id, titel: 'Älter', eltern: r.punkte.find(p => p.titel === 'Datum').id });
    assert.equal(stand(r), 1700000000);
    const ohne = await hoch(['Datum'], 'Ohne');
    assert.ok(Math.abs(stand(ohne) - Date.now() / 1000) < 60);
    await post({ aktion: 'loeschen', id: ohne.punkte.find(p => p.titel === 'Datum').id });
  },
  async 'Hauptmenü plus 10 Unterebenen, nicht mehr'() {
    const stufen = Array.from({ length: 10 }, (_, i) => `E${i}`);
    assert.equal((await hoch(stufen, 'Ganz unten')).status, 200);
    const zuTief = await hoch([...stufen, 'E10'], 'Zu tief');
    assert.equal(zuTief.status, 400);
    const { punkte } = await (await fetch(`${URL_}/api.php`)).json();
    assert.ok(!punkte.some(p => p.titel === 'E10' || p.titel === 'Zu tief'), 'Fehlversuch hinterlässt nichts');
    // Verschieben darf die Grenze auch nicht umgehen
    const mathe = punkte.find(p => p.titel === 'Mathe'), e8 = punkte.find(p => p.titel === 'E8');
    assert.equal((await post({ aktion: 'bearbeiten', id: mathe.id, titel: 'Mathe', eltern: e8.id })).status, 400);
    await post({ aktion: 'loeschen', id: punkte.find(p => p.titel === 'E0').id });
  },
  async 'Falsche Dateien werden abgelehnt'() {
    assert.equal((await hoch([], 'X', new File(['<?php echo 1;'], 'x.php'))).status, 400);
    assert.equal((await hoch([], 'X', new File([''], 'x.html'))).status, 400);
    assert.equal((await post({ aktion: 'hochladen', pfad: [], titel: 'X' })).status, 400);
    assert.equal((await hoch([], '   ')).status, 400);
    const gross = await hoch([], 'X', new File(['a'.repeat(3_000_000)], 'x.html'));
    assert.equal(gross.status, 413);
    const riesig = await hoch([], 'X', new File(['a'.repeat(9_000_000)], 'x.html'));
    assert.equal(riesig.status, 413);
  },
  async 'Umbenennen, sortieren, verschieben'() {
    let r = await post({ aktion: 'anlegen', pfad: [], titel: 'Bio' });
    const bio = r.id;
    r = await post({ aktion: 'bearbeiten', id: bio, titel: 'Biologie', eltern: '', position: 0 });
    assert.deepEqual(titelUnter(r, null), ['Biologie', 'Mathe']);
    const mathe = r.punkte.find(p => p.titel === 'Mathe').id, algebra = r.punkte.find(p => p.titel === 'Algebra').id;
    assert.equal((await post({ aktion: 'bearbeiten', id: mathe, titel: 'Mathe', eltern: algebra })).status, 400, 'nicht in sich selbst');
    r = await post({ aktion: 'bearbeiten', id: algebra, titel: 'Algebra', eltern: bio, position: 0 });
    assert.deepEqual(titelUnter(r, bio), ['Algebra']);
    assert.deepEqual(titelUnter(r, algebra), ['Brüche', 'Potenzen']);
  },
  async 'Nur Anfragen vom Portal selbst'() {
    assert.equal((await post({ aktion: 'loeschen', id: 1 }, {})).status, 403);
  },
  async 'Datenordner ist von außen gesperrt'() {
    assert.equal((await fetch(`${URL_}/daten/portal.sqlite`)).status, 403);
  },
  async 'Löschen entfernt den ganzen Zweig'() {
    const { punkte } = await (await fetch(`${URL_}/api.php`)).json();
    const seiten = punkte.filter(p => p.datei);
    let r;
    for (const p of punkte.filter(p => p.eltern === null)) r = await post({ aktion: 'loeschen', id: p.id });
    assert.deepEqual(r.punkte, []);
    for (const p of seiten) assert.equal((await seite(p.id)).status, 404);
    assert.equal((await post({ aktion: 'loeschen', id: 1 })).status, 404);
  },
};

let fehler = 0;
for (const [name, test] of Object.entries(tests)) {
  try { await test(); console.log(`ok    ${name}`); } catch (e) {
    fehler++;
    console.log(`FEHLER ${name}\n${e.stack}`);
    console.log(`::error title=${name}::${String(e.message).replace(/\s+/g, ' ')}`);
  }
}
process.exit(fehler ? 1 : 0);
