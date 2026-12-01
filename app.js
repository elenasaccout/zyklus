// app.js – die Oberfläche: zeichnet Kalender, Statistik, Einstellungen und reagiert auf Klicks.
'use strict';

// ---------- Auswahllisten (hier kannst du einfach eigene ergänzen) ----------
const FLOW_LABELS = ['Keine', 'Leicht', 'Mittel', 'Stark'];
const SYMPTOMS = [
  'Krämpfe', 'Kopfschmerzen', 'Rückenschmerzen', 'Blähungen', 'Brustspannen',
  'Müdigkeit', 'Übelkeit', 'Unreine Haut', 'Heißhunger', 'Schlafprobleme', 'Ausfluss',
];
const MOODS = ['Gut', 'Ruhig', 'Energiegeladen', 'Gereizt', 'Traurig', 'Ängstlich', 'Stimmungsschwankungen'];

// ---------- Zustand ----------
let data = loadData();
let viewMonth = firstOfMonth(new Date());
let editingKey = null;
let draft = null;

// ---------- Kleine Helfer ----------
const $ = (selector) => document.querySelector(selector);
const todayKey = () => toKey(new Date());
const analyze = () => analyzeCycles(data.days, data.settings, todayKey());

function firstOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many}`;
}

const fmtLong = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
const fmtShort = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short' });
const fmtMonth = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' });
const short = (key) => fmtShort.format(fromKey(key));

let toastTimer;
function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2500);
}

function persist() {
  if (viewingOwner) return; // geteilte Daten einer anderen Person nie auf diesem Gerät speichern
  if (!saveData(data)) toast('Speichern fehlgeschlagen – Speicher voll?');
}

// ---------- Alles neu zeichnen ----------
function render() {
  const a = analyze();
  renderStatus(a);
  renderPhaseCard(a);
  renderCalendar(a);
  renderLegend();
  renderPhases(a);
  renderStats(a);
}

// ---------- Aktuelle Phase (Startseite) ----------
function daysLeftInPhase(startKey, phaseId, a) {
  let count = 0;
  let key = startKey;
  while (count < 60) {
    const phase = getPhase(key, a, data.days, startKey);
    if (!phase || phase.id !== phaseId) break;
    count++;
    key = addDays(key, 1);
  }
  return count;
}

function renderPhaseCard(a) {
  const el = $('#phase-card');
  const t = todayKey();
  const phase = getPhase(t, a, data.days, t);
  el.hidden = !phase;
  if (!phase) return;

  const info = PHASES[phase.id];
  let left = '';
  if (phase.late) left = 'Periode überfällig';
  else {
    const n = daysLeftInPhase(t, phase.id, a);
    left = n <= 1 ? 'heute letzter Tag' : `noch ca. ${n} Tage`;
  }

  el.innerHTML = `
    <div class="phase-head ph-${phase.id}">
      <span class="phase-dot" aria-hidden="true"></span>
      <div>
        <p class="eyebrow">Aktuelle Phase</p>
        <h3>${info.name}</h3>
      </div>
      <span class="muted small phase-left">${left}</span>
    </div>
    <p class="muted">${info.description}</p>
    <h4>Wichtig in dieser Phase</h4>
    <ul class="compact">
      ${info.nutrients.map((n) => `<li><strong>${n.name}</strong><span>${n.foods.slice(0, 4).join(', ')}</span></li>`).join('')}
    </ul>
    <button type="button" class="link-btn" id="to-phases">Mehr zu Phasen und Ernährung</button>`;
  $('#to-phases').addEventListener('click', () => showView('phases'));
}

// ---------- Phasen-Seite ----------
function renderPhases(a) {
  const t = todayKey();
  const current = getPhase(t, a, data.days, t);
  const ranges = phaseRanges(a.avgCycle, a.avgPeriod);

  const cards = PHASE_ORDER.map((id) => {
    const phase = PHASES[id];
    const [from, to] = ranges[id];
    const range = to >= from ? `Bei dir etwa Zyklustag ${from}–${to}` : 'Bei deiner Zykluslänge sehr kurz';
    const isHere = current && current.id === id;

    const nutrients = phase.nutrients.map((n) => `
      <div class="nutrient">
        <div class="nutrient-head">
          <strong>${n.name}</strong>
          <span class="badge ${n.evidence}">${EVIDENCE_LABELS[n.evidence]}</span>
        </div>
        <p class="muted small">${n.why}</p>
        <div class="foods">${n.foods.map((f) => `<span>${f}</span>`).join('')}</div>
        ${n.tip ? `<p class="tip">${n.tip}</p>` : ''}
      </div>`).join('');

    return `
      <div class="card phase-detail ph-${id}${isHere ? ' current' : ''}">
        <div class="phase-title">
          <h3>${phase.name}</h3>
          ${isHere ? '<span class="badge here">Du bist hier</span>' : ''}
        </div>
        <p class="muted small">${range}</p>
        <p class="muted">${phase.description}</p>
        <h4>Nährstoffe & Lebensmittel</h4>
        ${nutrients}
        ${phase.tip ? `<p class="tip">${phase.tip}</p>` : ''}
      </div>`;
  }).join('');

  $('#phases').innerHTML = `
    ${cards}
    <p class="muted small" style="margin:0 4px 12px">Allgemeine Infos, keine medizinische Beratung. Bei starken Beschwerden, Verdacht auf Eisenmangel oder Kinderwunsch lass dich ärztlich beraten.</p>`;
}

// ---------- Legende ----------
function renderLegend() {
  const items = data.settings.calendarMode === 'phases'
    ? [
        ['swatch period', 'Periode'],
        ['swatch predicted', 'Erwartete Periode'],
        ['swatch ph ph-follicular', 'Follikelphase'],
        ['swatch ph ph-ovulation', 'Ovulation'],
        ['swatch ph ph-luteal', 'Lutealphase'],
        ['swatch ph-light', 'Heller = Vorhersage'],
      ]
    : [
        ['swatch period', 'Periode'],
        ['swatch predicted', 'Erwartete Periode'],
        ['swatch fertile', 'Fruchtbar'],
        ['swatch high', 'Hohe Chance'],
        ['swatch ovulation', 'Eisprung'],
      ];
  $('#legend').innerHTML = items.map(([cls, label]) => `<li><span class="${cls}"></span>${label}</li>`).join('');
}

// ---------- Status-Karte ----------
function renderStatus(a) {
  const el = $('#status');
  const t = todayKey();

  if (!a.hasData) {
    el.innerHTML = `
      <p class="eyebrow">Willkommen</p>
      <h2 class="headline">Wann hat deine letzte Periode begonnen?</h2>
      <p class="muted">Tippe im Kalender auf die Tage deiner letzten Periode und trag die Blutung ein. Danach berechnet die App deine Vorhersagen.</p>`;
    return;
  }

  const last = a.periods[a.periods.length - 1];
  const onPeriod = t >= last.start && t <= last.end;

  let headline;
  if (onPeriod) headline = `Periode · Tag ${diffDays(last.start, t) + 1}`;
  else if (a.daysUntilNext > 1) headline = `Periode in ${a.daysUntilNext} Tagen`;
  else if (a.daysUntilNext === 1) headline = 'Periode morgen erwartet';
  else if (a.daysUntilNext === 0) headline = 'Periode heute erwartet';
  else headline = `Periode ${plural(-a.daysUntilNext, 'Tag', 'Tage')} überfällig`;

  const info = getDayInfo(t, a, data.days, t);
  let chance = 'Niedrige Chance, schwanger zu werden';
  let chanceClass = 'low';
  if (info.high) { chance = 'Hohe Chance, schwanger zu werden'; chanceClass = 'high'; }
  else if (info.fertile) { chance = 'Fruchtbare Phase'; chanceClass = 'fertile'; }

  const next = a.predicted.find((p) => p.ovulation >= t);
  const dOv = diffDays(t, next.ovulation);
  const ovText = dOv === 0
    ? 'Eisprung heute (geschätzt)'
    : `Nächster Eisprung in ${plural(dOv, 'Tag', 'Tagen')} · ${short(next.ovulation)}`;

  const phase = getPhase(t, a, data.days, t);
  const eyebrow = [a.cycleDay >= 1 ? `Zyklustag ${a.cycleDay}` : 'Heute', phase ? PHASES[phase.id].name : ''].filter(Boolean).join(' · ');
  const notes = [];
  if (a.basedOn === 0) notes.push(`Noch geschätzt mit ${a.avgCycle} Tagen Zykluslänge. Ab zwei eingetragenen Perioden rechnet die App mit deinen echten Werten.`);
  if (a.irregular) notes.push('Deine Zykluslängen schwanken stark, die Vorhersagen sind deshalb ungenauer.');

  el.innerHTML = `
    <p class="eyebrow">${eyebrow}</p>
    <h2 class="headline">${headline}</h2>
    <p class="chance ${chanceClass}">${chance}</p>
    <p class="muted">${ovText}</p>
    ${notes.map((n) => `<p class="note">${n}</p>`).join('')}
    <button type="button" class="btn primary" id="log-today">Heute eintragen</button>`;
  $('#log-today').addEventListener('click', () => openEditor(t));
}

// ---------- Kalender ----------
function renderCalendar(a) {
  $('#month-label').textContent = fmtMonth.format(viewMonth);
  const grid = $('#grid');
  grid.innerHTML = '';
  const t = todayKey();
  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const offset = (new Date(year, month, 1).getDay() + 6) % 7; // Woche beginnt Montag
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const phasesMode = data.settings.calendarMode === 'phases';
  for (const btn of $('#cal-mode').children) btn.setAttribute('aria-pressed', String(btn.dataset.value === data.settings.calendarMode));

  for (let i = 0; i < offset; i++) {
    const blank = document.createElement('span');
    blank.className = 'cell empty';
    grid.append(blank);
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const key = toKey(new Date(year, month, d));
    const info = getDayInfo(key, a, data.days, t);
    const entry = data.days[key];
    const hasNotes = !!entry && (entry.symptoms.length > 0 || entry.mood.length > 0 || !!entry.note);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cell';
    const phase = getPhase(key, a, data.days, t);
    if (info.flow) btn.classList.add('period');
    else if (phasesMode) {
      if (phase) btn.classList.add('ph', `ph-${phase.id}`);
      if (phase && phase.predicted) btn.classList.add('ph-predicted');
    } else {
      if (info.predictedPeriod) btn.classList.add('predicted');
      else if (info.high) btn.classList.add('high');
      else if (info.fertile) btn.classList.add('fertile');
      if (info.ovulation) btn.classList.add('ovulation');
    }
    if (key === t) btn.classList.add('today');

    btn.innerHTML = `<span class="num">${d}</span>${hasNotes ? '<span class="dot"></span>' : ''}`;
    const parts = [fmtLong.format(fromKey(key)), describeDay(info), phase ? PHASES[phase.id].name : ''].filter(Boolean);
    btn.setAttribute('aria-label', parts.join(', '));
    btn.addEventListener('click', () => openEditor(key));
    grid.append(btn);
  }
}

function describeDay(info) {
  if (info.flow) return `Periode, Blutung ${FLOW_LABELS[info.flow].toLowerCase()}`;
  if (info.predictedPeriod) return 'Periode erwartet';
  if (info.ovulation) return 'Eisprung erwartet, hohe Chance schwanger zu werden';
  if (info.high) return 'Hohe Chance, schwanger zu werden';
  if (info.fertile) return 'Fruchtbare Phase';
  return '';
}

// ---------- Tag bearbeiten ----------
function buildChoices(containerSelector, options) {
  const container = $(containerSelector);
  for (const option of options) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.textContent = option.label;
    btn.dataset.value = option.value;
    btn.addEventListener('click', () => {
      option.onClick();
      syncEditor();
    });
    container.append(btn);
  }
}

function toggleInList(list, value) {
  const i = list.indexOf(value);
  if (i >= 0) list.splice(i, 1);
  else list.push(value);
}

function syncEditor() {
  for (const btn of $('#flow-options').children) btn.setAttribute('aria-pressed', String(Number(btn.dataset.value) === draft.flow));
  for (const btn of $('#symptom-options').children) btn.setAttribute('aria-pressed', String(draft.symptoms.includes(btn.dataset.value)));
  for (const btn of $('#mood-options').children) btn.setAttribute('aria-pressed', String(draft.mood.includes(btn.dataset.value)));
}

function openEditor(key) {
  editingKey = key;
  const entry = data.days[key] || {};
  draft = {
    flow: entry.flow || 0,
    symptoms: [...(entry.symptoms || [])],
    mood: [...(entry.mood || [])],
  };
  $('#editor-title').textContent = fmtLong.format(fromKey(key));
  const a = analyze();
  const info = getDayInfo(key, a, data.days, todayKey());
  const phase = getPhase(key, a, data.days, todayKey());
  const hints = [phase ? PHASES[phase.id].name : '', describeDay({ ...info, flow: 0 })].filter(Boolean);
  $('#editor-hint').textContent = hints.join(' · ');
  $('#note').value = entry.note || '';
  syncEditor();
  // Im Ansehen-Modus nur anzeigen, nicht bearbeiten
  $('#editor').classList.toggle('readonly', !!viewingOwner);
  $('#note').readOnly = !!viewingOwner;
  $('#cancel-btn').textContent = viewingOwner ? 'Schließen' : 'Abbrechen';
  $('#editor').showModal();
}

function saveEditor() {
  const entry = { ...draft, note: $('#note').value.trim() };
  const isEmpty = !entry.flow && !entry.symptoms.length && !entry.mood.length && !entry.note;
  recordDay(editingKey, isEmpty ? null : entry);
  persist();
  scheduleSync();
  $('#editor').close();
  render();
  toast('Gespeichert');
}

// ---------- Statistik ----------
function renderStats(a) {
  const el = $('#stats');
  if (!a.hasData) {
    el.innerHTML = '<div class="card"><h3>Noch keine Daten</h3><p class="muted">Sobald du Perioden einträgst, siehst du hier deine Durchschnittswerte und deinen Verlauf.</p></div>';
    return;
  }

  const current = { start: a.lastStart, length: Math.max(a.cycleDay, 1), periodLength: diffDays(a.periods[a.periods.length - 1].start, a.periods[a.periods.length - 1].end) + 1, current: true };
  const rows = [current, ...a.cycles.slice().reverse()];
  const maxLen = Math.max(...rows.map((r) => r.length), a.avgCycle);

  const historyHtml = rows.map((r) => {
    const periodPct = (Math.min(r.periodLength, r.length) / maxLen) * 100;
    const restPct = (Math.max(r.length - r.periodLength, 0) / maxLen) * 100;
    return `
      <li>
        <div class="row-head">
          <span>${r.current ? 'Aktuell, seit ' : ''}${short(r.start)}</span>
          <strong>${r.current ? 'Tag ' + r.length : plural(r.length, 'Tag', 'Tage')}</strong>
        </div>
        <div class="bar"><span class="p" style="width:${periodPct}%"></span><span class="r" style="width:${restPct}%"></span></div>
        <p class="muted small">Periode: ${plural(r.periodLength, 'Tag', 'Tage')}</p>
      </li>`;
  }).join('');

  // Häufigste Symptome zählen
  const counts = {};
  for (const entry of Object.values(data.days)) {
    for (const s of entry.symptoms) counts[s] = (counts[s] || 0) + 1;
  }
  const top = Object.entries(counts).sort((x, y) => y[1] - x[1]).slice(0, 6);
  const symptomsHtml = top.length
    ? `<ul class="symptom-list">${top.map(([s, n]) => `<li><span>${escapeHtml(s)}</span><span class="muted">${n}×</span></li>`).join('')}</ul>`
    : '<p class="muted">Noch keine Symptome eingetragen.</p>';

  const basis = a.basedOn
    ? `Durchschnitt der letzten ${plural(a.basedOn, 'Zyklus', 'Zyklen')}.`
    : `Noch zu wenige Daten: Die Zykluslänge kommt aus deinen Einstellungen (${a.avgCycle} Tage).`;

  const t = todayKey();
  const nextFertile = a.predicted.find((p) => p.fertileEnd >= t);
  const nextOvulation = a.predicted.find((p) => p.ovulation >= t);

  el.innerHTML = `
    <div class="tiles">
      <div class="tile"><div class="value">${a.avgCycle}</div><div class="label">Ø Zyklus (Tage)</div></div>
      <div class="tile"><div class="value">${a.avgPeriod}</div><div class="label">Ø Periode (Tage)</div></div>
      <div class="tile"><div class="value">${a.cycles.length}</div><div class="label">Erfasste Zyklen</div></div>
    </div>
    <p class="muted small" style="margin:-4px 4px 12px">${basis}</p>
    <div class="card">
      <h3>Nächste Termine</h3>
      <ul class="symptom-list">
        <li><span>Nächste Periode</span><span>${short(a.nextStart)}</span></li>
        <li><span>Fruchtbare Tage</span><span>${short(nextFertile.fertileStart)} – ${short(nextFertile.fertileEnd)}</span></li>
        <li><span>Eisprung</span><span>${short(nextOvulation.ovulation)}</span></li>
      </ul>
    </div>
    <div class="card"><h3>Verlauf</h3><ul class="history">${historyHtml}</ul></div>
    <div class="card"><h3>Häufigste Symptome</h3>${symptomsHtml}</div>`;
}

// ---------- Einstellungen ----------
function setupSettings() {
  const cycleInput = $('#set-cycle');
  const periodInput = $('#set-period');
  cycleInput.value = data.settings.cycleLength;
  periodInput.value = data.settings.periodLength;

  function update(input, field, min, max) {
    const value = Math.min(max, Math.max(min, Math.round(Number(input.value)) || data.settings[field]));
    input.value = value;
    data.settings[field] = value;
    touchSettings();
    persist();
    render();
    scheduleSync();
  }
  cycleInput.addEventListener('change', () => update(cycleInput, 'cycleLength', 21, 45));
  periodInput.addEventListener('change', () => update(periodInput, 'periodLength', 2, 10));

  // Kalender-Erinnerungen
  const saveSetting = (key, value) => { data.settings[key] = value; touchSettings(); persist(); scheduleSync(); };
  $('#set-reminder').addEventListener('change', (e) => saveSetting('reminderDays', Number(e.target.value)));
  $('#set-ics-fertile').addEventListener('change', (e) => saveSetting('icsFertile', e.target.checked));
  $('#set-ics-ovulation').addEventListener('change', (e) => saveSetting('icsOvulation', e.target.checked));
  $('#ics-btn').addEventListener('click', exportCalendar);
  fillSettingsInputs();

  $('#export-btn').addEventListener('click', exportBackup);
  $('#import-btn').addEventListener('click', () => $('#import-file').click());
  $('#import-file').addEventListener('change', importBackup);
  $('#delete-btn').addEventListener('click', () => {
    const where = currentUser ? ' auf all deinen Geräten' : '';
    if (!confirm(`Wirklich alle Einträge${where} löschen? Das kann nicht rückgängig gemacht werden.`)) return;
    replaceAllDays({});
    persist();
    scheduleSync(0);
    fillSettingsInputs();
    render();
    toast('Alle Daten gelöscht');
  });

  const standalone = window.navigator.standalone || window.matchMedia('(display-mode: standalone)').matches;
  $('#install-hint').hidden = standalone;

  // Darstellung: Automatisch / Hell / Dunkel
  for (const [value, label] of [['auto', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel']]) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.textContent = label;
    btn.dataset.value = value;
    btn.addEventListener('click', () => {
      data.settings.theme = value;
      persist();
      fillSettingsInputs();
    });
    $('#theme-options').append(btn);
  }
  // Bei "Automatisch" mitwechseln, wenn das iPhone zwischen Hell und Dunkel umschaltet
  systemDark.addEventListener('change', applyTheme);
  fillSettingsInputs();
}

const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

function applyTheme() {
  const pref = data.settings.theme;
  const dark = pref === 'dark' || (pref === 'auto' && systemDark.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('#theme-color').setAttribute('content', dark ? '#151114' : '#faf6f4');
}

function fillSettingsInputs() {
  $('#set-cycle').value = data.settings.cycleLength;
  $('#set-period').value = data.settings.periodLength;
  $('#set-reminder').value = String(data.settings.reminderDays);
  $('#set-ics-fertile').checked = data.settings.icsFertile;
  $('#set-ics-ovulation').checked = data.settings.icsOvulation;
  for (const btn of $('#theme-options').children) btn.setAttribute('aria-pressed', String(btn.dataset.value === data.settings.theme));
  applyTheme();
}

// Gibt eine Datei weiter: auf dem iPhone über das Teilen-Menü, sonst als Download.
async function shareFile(file, title) {
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportBackup() {
  const name = `zyklus-backup-${todayKey()}.json`;
  await shareFile(new File([JSON.stringify(data, null, 2)], name, { type: 'application/json' }), 'Zyklus-Backup');
}

async function exportCalendar() {
  const a = analyze();
  if (!a.hasData) {
    toast('Trag zuerst deine letzte Periode ein');
    return;
  }
  const { text, count } = buildCalendar(a, data.settings, todayKey());
  const file = new File([text], 'zyklus-termine.ics', { type: 'text/calendar' });
  const url = URL.createObjectURL(file);

  // iPhone/iPad: Datei direkt öffnen – iOS zeigt dann "Alle hinzufügen" für den Kalender.
  // Mac/PC: als Download speichern – ein Doppelklick auf die Datei öffnet die Kalender-App.
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIOS) {
    window.location.href = url;
  } else {
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.click();
    toast(`${count} Termine gespeichert – öffne die Datei in deinen Downloads`);
  }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function importBackup(event) {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    const imported = normalizeData(JSON.parse(await file.text()));
    const count = Object.keys(imported.days).length;
    if (!confirm(`Backup mit ${count} Einträgen importieren? Deine aktuellen Daten werden dabei ersetzt.`)) return;
    replaceAllDays(imported.days);
    data.settings = { ...imported.settings, theme: data.settings.theme, calendarMode: data.settings.calendarMode };
    touchSettings();
    persist();
    scheduleSync(0);
    fillSettingsInputs();
    render();
    toast('Backup importiert');
  } catch (e) {
    toast('Diese Datei ist kein gültiges Zyklus-Backup');
  }
}

// ---------- Navigation ----------
function showView(name) {
  for (const section of document.querySelectorAll('.view')) section.hidden = section.id !== `view-${name}`;
  for (const btn of document.querySelectorAll('.tabbar button')) {
    if (btn.dataset.view === name) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  }
  window.scrollTo(0, 0);
  // Auf der Phasen-Seite direkt zur aktuellen Phase springen
  const current = name === 'phases' && document.querySelector('.phase-detail.current');
  if (current) current.scrollIntoView({ block: 'start' });
}

// ---------- Start ----------
function init() {
  buildChoices('#flow-options', FLOW_LABELS.map((label, i) => ({ label, value: i, onClick: () => { draft.flow = i; } })));
  buildChoices('#symptom-options', SYMPTOMS.map((s) => ({ label: s, value: s, onClick: () => toggleInList(draft.symptoms, s) })));
  buildChoices('#mood-options', MOODS.map((m) => ({ label: m, value: m, onClick: () => toggleInList(draft.mood, m) })));
  for (const [value, label] of [['fertility', 'Fruchtbarkeit'], ['phases', 'Phasen']]) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.textContent = label;
    btn.dataset.value = value;
    btn.addEventListener('click', () => {
      data.settings.calendarMode = value;
      persist();
      render();
    });
    $('#cal-mode').append(btn);
  }

  $('#save-btn').addEventListener('click', saveEditor);
  $('#cancel-btn').addEventListener('click', () => $('#editor').close());
  // Tippen auf den abgedunkelten Hintergrund schließt das Fenster
  $('#editor').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });

  $('#prev-month').addEventListener('click', () => { viewMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1); render(); });
  $('#next-month').addEventListener('click', () => { viewMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1); render(); });
  $('#go-today').addEventListener('click', () => { viewMonth = firstOfMonth(new Date()); render(); });

  for (const btn of document.querySelectorAll('.tabbar button')) {
    btn.addEventListener('click', () => showView(btn.dataset.view));
  }

  setupSettings();
  if (typeof setupAccount === 'function') setupAccount();
  render();

  // Wenn die App über Nacht offen bleibt: beim Zurückkehren neu berechnen
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    render();
    scheduleSync(0); // beim Öffnen der App Änderungen von anderen Geräten holen
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Offline-Modus nicht verfügbar', e));
  }
}

init();
