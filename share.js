// share.js – Daten mit einer anderen Person teilen (nur lesen).
//
// So funktioniert es:
// - Du trägst die E-Mail-Adresse deines Partners ein. Das landet in der Tabelle "shares".
// - Meldet er sich mit genau dieser (bestätigten) E-Mail-Adresse an, erlauben ihm die
//   Regeln in supabase/schema.sql, deine Einträge zu lesen – ändern kann er nichts.
// - Im "Ansehen-Modus" zeigt die App deine Daten an, speichert sie aber nicht auf seinem Gerät
//   und gleicht nichts ab.

let viewingOwner = null; // { id, email }, solange du die Daten einer anderen Person ansiehst
let ownData = null;      // deine eigenen Daten, solange du fremde ansiehst
let myShares = [];       // wen du eingeladen hast
let sharedWithMe = [];   // wer mit dir teilt
let autoViewTried = false;

async function loadShares() {
  if (!sb || !currentUser) return;
  const email = currentUser.email.toLowerCase();
  const { data: rows, error } = await sb.from('shares').select('owner_id, owner_email, viewer_email');
  if (error) {
    console.warn('Freigaben konnten nicht geladen werden', error);
    return;
  }
  myShares = rows.filter((r) => r.owner_id === currentUser.id);
  sharedWithMe = rows.filter((r) => r.viewer_email === email && r.owner_id !== currentUser.id);
  renderShares();

  // Wer selbst nichts einträgt (z. B. dein Partner), sieht beim Öffnen direkt die geteilten Daten
  if (!autoViewTried && !viewingOwner && sharedWithMe.length && Object.keys(data.days).length === 0) {
    autoViewTried = true;
    enterViewer(sharedWithMe[0]);
  }
}

function renderShares() {
  const el = document.querySelector('#share-section');
  if (!el) return;

  const mine = myShares.length
    ? `<ul class="compact">${myShares.map((s) => `
        <li class="share-row"><span>${escapeHtml(s.viewer_email)}</span>
          <button type="button" class="link-btn danger-link" data-remove="${escapeHtml(s.viewer_email)}">Entfernen</button></li>`).join('')}</ul>`
    : '<p class="muted small">Du teilst deine Daten noch mit niemandem.</p>';

  const others = sharedWithMe.length
    ? `<h4>Mit dir geteilt</h4>
       <ul class="compact">${sharedWithMe.map((s, i) => `
        <li class="share-row"><span>${escapeHtml(s.owner_email)}</span>
          <button type="button" class="link-btn" data-view-owner="${i}">${viewingOwner && viewingOwner.id === s.owner_id ? 'Wird angezeigt' : 'Ansehen'}</button></li>`).join('')}</ul>`
    : '';

  el.innerHTML = `
    <h4>Teilen</h4>
    <p class="muted small">Wen du hier einträgst, kann deinen Kalender, deine Phasen und Vorhersagen ansehen, aber nichts ändern.</p>
    ${mine}
    <form id="share-form" class="stack">
      <input class="text-input" id="share-email" type="email" autocomplete="off" placeholder="E-Mail-Adresse deines Partners">
      <p class="error small" id="share-error" hidden></p>
      <div class="btn-row"><button type="submit" class="btn">Freigeben</button></div>
    </form>
    ${others}`;

  for (const btn of el.querySelectorAll('[data-remove]')) {
    btn.addEventListener('click', () => removeShare(btn.dataset.remove));
  }
  for (const btn of el.querySelectorAll('[data-view-owner]')) {
    btn.addEventListener('click', () => enterViewer(sharedWithMe[Number(btn.dataset.viewOwner)]));
  }
  $('#share-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#share-email').value.trim().toLowerCase();
    const showError = (m) => { $('#share-error').textContent = m; $('#share-error').hidden = false; };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showError('Bitte gib eine gültige E-Mail-Adresse ein.');
    if (email === currentUser.email.toLowerCase()) return showError('Das ist deine eigene Adresse.');
    const { error } = await sb.from('shares').insert({ owner_id: currentUser.id, owner_email: currentUser.email.toLowerCase(), viewer_email: email });
    if (error) return showError(/duplicate/i.test(error.message) ? 'Mit dieser Adresse teilst du schon.' : 'Das hat nicht geklappt. Bitte versuch es noch einmal.');
    toast('Freigegeben');
    loadShares();
  });
}

async function removeShare(email) {
  if (!confirm(`${email} kann deine Daten danach nicht mehr sehen. Fortfahren?`)) return;
  const { error } = await sb.from('shares').delete().eq('owner_id', currentUser.id).eq('viewer_email', email);
  if (error) return toast('Entfernen hat nicht geklappt');
  toast('Freigabe entfernt');
  loadShares();
}

// ---------- Ansehen-Modus ----------

async function enterViewer(share) {
  const owner = { id: share.owner_id, email: share.owner_email };
  const [{ data: rows, error }, { data: srow }] = await Promise.all([
    sb.from('entries').select('day, flow, symptoms, mood, note').eq('user_id', owner.id).eq('deleted', false),
    sb.from('settings').select('data').eq('user_id', owner.id).maybeSingle(),
  ]);
  if (error) return toast('Die geteilten Daten konnten nicht geladen werden');

  const mine = viewingOwner ? ownData : data;
  const days = {};
  for (const r of rows) days[r.day] = { flow: r.flow, symptoms: r.symptoms || [], mood: r.mood || [], note: r.note || '', updatedAt: null };

  ownData = mine;
  viewingOwner = owner;
  data = {
    ...emptyData(),
    days,
    // Darstellung und Kalenderansicht bleiben deine eigenen
    settings: { ...DEFAULT_SETTINGS, ...((srow && srow.data) || {}), theme: mine.settings.theme, calendarMode: mine.settings.calendarMode },
  };

  document.body.classList.add('viewing');
  $('#viewer-text').textContent = `Du siehst die Daten von ${owner.email}`;
  $('#viewer-banner').hidden = false;
  render();
  renderShares();
  showView('calendar');
}

function leaveViewer() {
  if (!viewingOwner) return;
  ownData.settings.theme = data.settings.theme;
  ownData.settings.calendarMode = data.settings.calendarMode;
  data = ownData;
  ownData = null;
  viewingOwner = null;
  document.body.classList.remove('viewing');
  $('#viewer-banner').hidden = true;
  persist();
  render();
  fillSettingsInputs();
  renderShares();
}

// Beim Zurückkehren in die App die geteilten Daten auffrischen
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && viewingOwner) {
    enterViewer({ owner_id: viewingOwner.id, owner_email: viewingOwner.email });
  }
});

document.querySelector('#viewer-exit').addEventListener('click', leaveViewer);
