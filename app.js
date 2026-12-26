'use strict';

const $ = (s, w = document) => w.querySelector(s);
const NAME = document.body.dataset.name;
const MAX = Number(document.body.dataset.max);
const schmal = matchMedia('(max-width: 800px)');

let punkte = new Map();   // id -> Punkt
let kinder = new Map();   // Eltern-id oder null -> [Punkte]
let aktuell = null;       // geöffneter Punkt oder null (Startseite)
let gezeigt = '';         // welche Datei gerade im Rahmen läuft
const offen = new Set(lies('lernportal.offen', []));

function lies(k, sonst) { try { return JSON.parse(localStorage.getItem(k)) ?? sonst; } catch { return sonst; } }
function merke(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* Speicher gesperrt */ } }

function el(tag, attr = {}, ...inhalt) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attr)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...inhalt.filter(x => x !== null));
  return e;
}

/* ---------- Daten ---------- */

async function api(daten) {
  let antwort;
  try {
    antwort = await fetch('api.php', daten
      ? { method: 'POST', body: daten, headers: { 'X-Lernportal': '1' } }
      : {});
  } catch {
    throw new Error('Keine Verbindung zum Server.');
  }
  let json;
  try { json = await antwort.json(); } catch {
    throw new Error(`Der Server hat unerwartet geantwortet (${antwort.status}).`);
  }
  if (!antwort.ok) throw Object.assign(new Error(json.fehler), { art: json.art });
  uebernimm(json.punkte);
  return json;
}

function uebernimm(liste) {
  punkte = new Map(liste.map(p => [p.id, p]));
  kinder = new Map();
  for (const p of liste) {
    if (!kinder.has(p.eltern)) kinder.set(p.eltern, []);
    kinder.get(p.eltern).push(p);
  }
}

const kinderVon = id => kinder.get(id) ?? [];
function pfadVon(p) {
  const r = [];
  for (; p; p = punkte.get(p.eltern)) r.unshift(p);
  return r;
}
function zaehleSeiten(p) {
  return kinderVon(p.id).reduce((n, k) => n + zaehleSeiten(k), p.datei ? 1 : 0);
}
const seitenText = n => n === 0 ? 'Noch keine Lernseiten' : n === 1 ? '1 Lernseite' : `${n} Lernseiten`;
const tiefeVon = p => 1 + Math.max(0, ...kinderVon(p.id).map(tiefeVon));

/* ---------- Menü ---------- */

const PFEIL = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4 1.5 8.5 6 4 10.5"/></svg>';

function zeile(p, klappe, zusatz = null) {
  const da = p === aktuell;
  return el('div', { class: da ? 'zeile aktiv' : 'zeile' }, klappe,
    el('a', { href: `#/${p.id}`, 'aria-current': da ? 'page' : null, onclick: () => klickImMenue(p) },
      el('span', { class: 'titel' }, p.titel), zusatz, p.datei ? zeit(p) : null));
}

// Klick auf den bereits geöffneten Punkt klappt ihn auf oder zu.
function klickImMenue(p) {
  if (p === aktuell && kinderVon(p.id).length) klappen(p.id, !offen.has(p.id));
  if (schmal.matches && p.datei) leiste(false);
}

function klappen(id, auf) {
  auf ? offen.add(id) : offen.delete(id);
  merke('lernportal.offen', [...offen]);
  const b = $(`#menue [data-klappe="${id}"]`);
  if (b) {
    b.setAttribute('aria-expanded', auf);
    b.closest('li').querySelector('ul').hidden = !auf;
  }
}

function ast(eltern) {
  return el('ul', {}, ...kinderVon(eltern).map(p => {
    const unter = kinderVon(p.id).length > 0;
    let klappe = el('span', { class: 'klappe' });
    if (unter) {
      klappe = el('button', {
        type: 'button', class: 'klappe', 'data-klappe': p.id, 'aria-expanded': String(offen.has(p.id)),
        'aria-label': `Untermenü von ${p.titel}`, onclick: () => klappen(p.id, !offen.has(p.id)),
      });
      klappe.innerHTML = PFEIL;
    }
    const li = el('li', {}, zeile(p, klappe));
    if (unter) {
      const ul = ast(p.id);
      ul.hidden = !offen.has(p.id);
      li.append(ul);
    }
    return li;
  }));
}

function zeichneMenue() {
  const menue = $('#menue');
  const suche = $('#suche').value.trim().toLocaleLowerCase('de');
  const oben = menue.scrollTop;
  if (!punkte.size) {
    menue.replaceChildren(el('p', { class: 'menue-leer' }, 'Das Menü ist noch leer.'));
  } else if (suche) {
    const treffer = [...punkte.values()].filter(p => p.titel.toLocaleLowerCase('de').includes(suche));
    menue.replaceChildren(treffer.length
      ? el('ul', {}, ...treffer.map(p => {
          const weg = pfadVon(p).slice(0, -1).map(x => x.titel).join(' › ');
          return el('li', {}, zeile(p, el('span', { class: 'klappe' }), weg ? el('span', { class: 'treffer-pfad' }, weg) : null));
        }))
      : el('p', { class: 'menue-leer' }, 'Kein Menüpunkt gefunden.'));
  } else {
    menue.replaceChildren(ast(null));
    menue.scrollTop = oben;
  }
}

function leiste(auf) {
  if (schmal.matches) document.body.classList.toggle('leiste-offen', auf);
  else document.body.classList.toggle('menue-zu', !auf);
  $('#btn-menue').setAttribute('aria-expanded', auf);
}
const leisteOffen = () => schmal.matches
  ? document.body.classList.contains('leiste-offen')
  : !document.body.classList.contains('menue-zu');

/* ---------- Anzeige ---------- */

function zeige() {
  const id = Number(location.hash.match(/^#\/(\d+)$/)?.[1]);
  aktuell = punkte.get(id) ?? null;
  const pfad = pfadVon(aktuell);
  for (const p of pfad) if (p !== aktuell || !p.datei) offen.add(p.id);
  merke('lernportal.offen', [...offen]);

  document.title = aktuell ? `${aktuell.titel} – ${NAME}` : NAME;
  zeichneMenue();
  $('#menue .aktiv')?.scrollIntoView({ block: 'nearest' });

  $('#pfad').replaceChildren(...(aktuell ? [el('a', { href: '#/' }, 'Start')] : []),
    ...pfad.map((p, i) => {
      if (p === aktuell) return el('span', { 'aria-current': 'page', title: p.titel }, p.titel);
      // Lange Pfade in der Mitte kürzen; der volle Weg steht im Menü.
      const mitte = pfad.length > 4 && i > 0 && i < pfad.length - 2;
      if (mitte && i > 1) return null;
      return el('a', { href: `#/${p.id}`, title: p.titel }, mitte ? '…' : p.titel);
    }).filter(Boolean));

  $('#aktionen').hidden = !aktuell;
  document.querySelectorAll('[data-nur-datei]').forEach(b => { b.hidden = !aktuell?.datei; });

  const marke = aktuell?.datei ? `${aktuell.id}/${aktuell.version}` : '';
  if (marke) {
    const url = `datei.php?id=${aktuell.id}`;
    $('#btn-tab').href = url;
    if (marke !== gezeigt) {
      // Immer ein neuer Rahmen, damit „Zurück“ im Browser eine Lernseite zurückgeht.
      $('#buehne').replaceChildren(el('iframe', {
        src: url, title: aktuell.titel, allow: 'fullscreen; clipboard-write; autoplay',
      }));
    }
  } else {
    $('#buehne').replaceChildren(uebersicht(aktuell));
    $('#buehne').scrollTop = 0;
  }
  gezeigt = marke;
}

function uebersicht(p) {
  const liste = kinderVon(p?.id ?? null);
  const kopf = el('h1', {}, p ? p.titel : NAME);
  if (!liste.length) {
    return el('div', { class: 'uebersicht' }, kopf,
      el('p', {}, p ? 'Hier liegt noch nichts. Lade eine HTML-Datei in diesen Menüpunkt hoch.'
                    : 'Noch keine Inhalte. Lade deine erste HTML-Datei hoch und gib ihr einen Platz im Menü.'),
      el('button', { type: 'button', class: 'haupt', onclick: () => oeffneNeu(true) }, 'HTML hochladen'));
  }
  const alle = p ? zaehleSeiten(p) : liste.reduce((n, k) => n + zaehleSeiten(k), 0);
  return el('div', { class: 'uebersicht' }, kopf, el('p', {}, seitenText(alle)),
    el('ul', { class: 'liste' }, ...liste.map(k => {
      const ordner = kinderVon(k.id).length > 0 || !k.datei;
      const weg = el('button', {
        type: 'button', class: 'symbol gefahr', title: 'Löschen', 'aria-label': `„${k.titel}“ löschen`, onclick: () => loeschen(k),
      }, $('#btn-loeschen svg').cloneNode(true));
      return el('li', {}, el('a', { href: `#/${k.id}` },
        el('span', { class: 'titel' }, k.titel),
        ordner ? el('span', { class: 'anzahl' }, seitenText(zaehleSeiten(k))) : null,
        k.datei ? zeit(k) : null), weg);
    })));
}

/** Datum und Uhrzeit der HTML-Datei. */
function zeit(p) {
  const d = new Date(p.stand * 1000);
  return el('time', { datetime: d.toISOString() }, d.toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }));
}

let meldeUhr;
function melde(text) {
  $('#meldung').textContent = text;
  clearTimeout(meldeUhr);
  meldeUhr = setTimeout(() => { $('#meldung').textContent = ''; }, 4500);
}

function geheZu(id) {
  const ziel = id ? `#/${id}` : '#/';
  if (location.hash === ziel) zeige(); else location.hash = ziel;
}

/* ---------- Dialoge ---------- */

function frage(titel, text, ja, gefahr = false) {
  const d = $('#dlg-frage');
  $('#frage-titel').textContent = titel;
  $('#frage-text').textContent = text;
  $('#frage-ja').textContent = ja;
  $('#frage-ja').classList.toggle('gefahr', gefahr);
  d.returnValue = 'nein';
  d.showModal();
  return new Promise(r => d.addEventListener('close', () => r(d.returnValue === 'ja'), { once: true }));
}

/** Sendet ein Formular, zeigt Fehler im Dialog und sperrt den Knopf solange. */
async function sende(dialog, daten) {
  const knopf = $('[type=submit]', dialog);
  const text = knopf.textContent;
  $('.fehler', dialog).textContent = '';
  knopf.disabled = true;
  knopf.textContent = 'Wird gespeichert …';
  try {
    return await api(daten);
  } catch (e) {
    if (e.art === 'existiert') throw e;
    $('.fehler', dialog).textContent = e.message;
    return null;
  } finally {
    knopf.disabled = false;
    knopf.textContent = text;
  }
}

function setzeDatei(daten, datei) {
  if (!datei) return;
  daten.set('datei', datei);
  daten.set('stand', Math.floor(datei.lastModified / 1000));
}

const dlgNeu = $('#dlg-neu');
const formNeu = $('form', dlgNeu);
let mitDatei = true;
let vorschlag = '';

function oeffneNeu(datei) {
  mitDatei = datei;
  vorschlag = '';
  formNeu.reset();
  $('.fehler', dlgNeu).textContent = '';
  $('#neu-titel').textContent = datei ? 'HTML hochladen' : 'Leeren Menüpunkt anlegen';
  $('[type=submit]', dlgNeu).textContent = datei ? 'Hochladen' : 'Anlegen';
  $('#feld-datei').hidden = !datei;
  // Startort: der geöffnete Ordner bzw. der Ordner der geöffneten Lernseite.
  let ort = pfadVon(aktuell);
  if (aktuell?.datei && !kinderVon(aktuell.id).length) ort = ort.slice(0, -1);
  $('#ebenen').replaceChildren();
  ort.slice(0, MAX - 1).forEach(p => neueEbene(p.titel));
  if (!ort.length) neueEbene('');
  aktualisiereEbenen();
  leiste(!schmal.matches && leisteOffen());
  dlgNeu.showModal();
}

const ebenenFelder = () => [...document.querySelectorAll('#ebenen input')];
function neueEbene(wert) {
  const nr = ebenenFelder().length;
  const feld = el('input', {
    type: 'text', list: `ebene-${nr}`, maxlength: formNeu.titel.maxLength, autocomplete: 'off', oninput: aktualisiereEbenen,
  });
  feld.value = wert;
  $('#ebenen').append(el('label', { class: 'ebene' }, nr ? `${nr}. Unterebene` : 'Hauptmenü', feld, el('datalist', { id: `ebene-${nr}` })));
  return feld;
}

function aktualisiereEbenen() {
  let eltern = null;   // undefined, sobald ein Name neu ist
  for (const feld of ebenenFelder()) {
    const auswahl = eltern === undefined ? [] : kinderVon(eltern);
    feld.nextElementSibling.replaceChildren(...auswahl.map(p => el('option', { value: p.titel })));
    const name = feld.value.trim().toLocaleLowerCase('de');
    if (name) eltern = auswahl.find(p => p.titel.toLocaleLowerCase('de') === name)?.id;
  }
  $('#btn-ebene').hidden = ebenenFelder().length >= MAX - 1;
  const namen = [...ortsnamen(), formNeu.titel.value.trim() || '…'];
  $('#vorschau').textContent = `Im Menü: ${namen.join(' › ')}`;
}
const ortsnamen = () => ebenenFelder().map(f => f.value.trim()).filter(Boolean);

formNeu.titel.addEventListener('input', aktualisiereEbenen);
$('#btn-ebene').addEventListener('click', () => { neueEbene('').focus(); aktualisiereEbenen(); });

// Menütitel aus der Datei vorschlagen, solange nichts Eigenes eingetippt wurde.
formNeu.datei.addEventListener('change', async () => {
  const datei = formNeu.datei.files[0];
  if (!datei) return;
  const doc = new DOMParser().parseFromString(await datei.text(), 'text/html');
  const titel = (doc.title.trim() || datei.name.replace(/\.html?$/i, '')).slice(0, formNeu.titel.maxLength);
  if (!formNeu.titel.value.trim() || formNeu.titel.value === vorschlag) {
    formNeu.titel.value = vorschlag = titel;
    aktualisiereEbenen();
  }
});

formNeu.addEventListener('submit', async ev => {
  ev.preventDefault();
  const daten = new FormData();
  daten.set('aktion', mitDatei ? 'hochladen' : 'anlegen');
  daten.set('titel', formNeu.titel.value);
  daten.set('pfad', JSON.stringify(ortsnamen()));
  if (mitDatei) setzeDatei(daten, formNeu.datei.files[0]);
  let r;
  try {
    r = await sende(dlgNeu, daten);
  } catch (e) {
    if (!await frage('Vorhandene Lernseite ersetzen?', `${e.message} Die bisherige Datei wird durch die neue ersetzt.`, 'Ersetzen', true)) return;
    daten.set('ersetzen', '1');
    r = await sende(dlgNeu, daten);
  }
  if (!r) return;
  dlgNeu.close();
  $('#suche').value = '';
  geheZu(r.id);
  melde(mitDatei ? 'Lernseite hochgeladen.' : 'Menüpunkt angelegt.');
});

const dlgBearb = $('#dlg-bearbeiten');
const formBearb = $('form', dlgBearb);

function oeffneBearbeiten() {
  const p = aktuell;
  formBearb.reset();
  $('.fehler', dlgBearb).textContent = '';
  formBearb.titel.value = p.titel;
  $('#ersetzen-text').textContent = p.datei ? `Datei ersetzen (bisher: ${p.original})` : 'HTML-Datei hinzufügen';
  const platz = MAX - tiefeVon(p);   // so tief darf der neue Elternpunkt höchstens liegen
  const auswahl = [el('option', { value: '' }, 'Hauptmenü')];
  (function sammle(eltern, ebene) {
    for (const k of kinderVon(eltern)) {
      if (k === p || ebene > platz) continue;
      auswahl.push(el('option', { value: k.id }, '\u00a0\u00a0\u00a0'.repeat(ebene) + k.titel));
      sammle(k.id, ebene + 1);
    }
  })(null, 1);
  formBearb.eltern.replaceChildren(...auswahl);
  formBearb.eltern.value = p.eltern ?? '';
  fuellePositionen();
  dlgBearb.showModal();
}

function fuellePositionen() {
  const eltern = formBearb.eltern.value === '' ? null : Number(formBearb.eltern.value);
  const andere = kinderVon(eltern).filter(k => k !== aktuell);
  formBearb.position.replaceChildren(el('option', { value: 0 }, 'An erster Stelle'),
    ...andere.map((k, i) => el('option', { value: i + 1 }, `Nach „${k.titel}“`)));
  formBearb.position.value = eltern === aktuell.eltern ? kinderVon(eltern).indexOf(aktuell) : andere.length;
}
formBearb.eltern.addEventListener('change', fuellePositionen);

formBearb.addEventListener('submit', async ev => {
  ev.preventDefault();
  const daten = new FormData(formBearb);
  daten.set('aktion', 'bearbeiten');
  daten.set('id', aktuell.id);
  daten.delete('datei');
  setzeDatei(daten, formBearb.datei.files[0]);
  const r = await sende(dlgBearb, daten);
  if (!r) return;
  dlgBearb.close();
  geheZu(r.id);
  melde('Änderungen gespeichert.');
});

async function loeschen(p) {
  const seiten = zaehleSeiten(p);
  const unter = kinderVon(p.id).length > 0;
  const text = unter
    ? `Alle Untermenüs und Lernseiten darin werden mit gelöscht (${seitenText(seiten)}). Das lässt sich nicht rückgängig machen.`
    : p.datei ? 'Die Lernseite wird endgültig vom Server gelöscht. Das lässt sich nicht rückgängig machen.'
              : 'Der leere Menüpunkt wird entfernt.';
  if (!await frage(`„${p.titel}“ löschen?`, text, 'Löschen', true)) return;
  const daten = new FormData();
  daten.set('aktion', 'loeschen');
  daten.set('id', p.id);
  try {
    await api(daten);
    geheZu(p.id === aktuell?.id ? p.eltern : aktuell?.id);   // aus der Liste gelöscht: dort bleiben
    melde(`„${p.titel}“ wurde gelöscht.`);
  } catch (e) {
    melde(e.message);
  }
}

/* ---------- Start ---------- */

$('#btn-hochladen').addEventListener('click', () => oeffneNeu(true));
$('#btn-anlegen').addEventListener('click', () => oeffneNeu(false));
$('#btn-bearbeiten').addEventListener('click', oeffneBearbeiten);
$('#btn-loeschen').addEventListener('click', () => loeschen(aktuell));
$('#btn-vollbild').addEventListener('click', () => $('#buehne iframe')?.requestFullscreen?.());
$('#btn-menue').addEventListener('click', () => leiste(!leisteOffen()));
$('#schleier').addEventListener('click', () => leiste(false));
$('#suche').addEventListener('input', zeichneMenue);
document.querySelectorAll('[data-zu]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && schmal.matches) leiste(false); });
window.addEventListener('hashchange', zeige);
$('#btn-menue').setAttribute('aria-expanded', leisteOffen());

api().then(zeige).catch(e => {
  $('#buehne').replaceChildren(el('div', { class: 'uebersicht' }, el('h1', {}, 'Das Menü konnte nicht geladen werden'), el('p', {}, e.message)));
});
