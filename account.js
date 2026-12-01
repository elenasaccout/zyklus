// account.js – Anmeldung bei Supabase mit E-Mail und Passwort.
// Beim Registrieren schickt Supabase einen Bestätigungslink. Erst nach der Bestätigung
// kann man sich anmelden. So kann sich niemand mit einer fremden E-Mail-Adresse ausgeben,
// was wichtig ist, weil das Teilen über die E-Mail-Adresse läuft.

const SUPABASE_URL = 'https://dhcmboaquvjzdqqvwfvf.supabase.co';
// Öffentlicher Schlüssel: Er darf im Code stehen. Geschützt werden die Daten durch die Regeln in supabase/schema.sql.
const SUPABASE_KEY = 'sb_publishable__czJcFSOp8zRzIopgHeovA_CNzw4sLY';
const APP_URL = 'https://elenasaccout.github.io/zyklus/';

const sb = window.supabase
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    })
  : null;

let currentUser = null;
let accountMode = 'login'; // 'login' oder 'signup'
let accountNotice = '';

async function setupAccount() {
  if (!sb) {
    $('#account-body').innerHTML = '<p class="muted">Anmeldung gerade nicht möglich. Bist du offline?</p>';
    return;
  }
  const { data } = await sb.auth.getSession();
  currentUser = data.session ? data.session.user : null;
  sb.auth.onAuthStateChange((event, session) => {
    currentUser = session ? session.user : null;
    renderAccount();
    if (event === 'SIGNED_IN') scheduleSync(0);
  });
  renderAccount();
  if (currentUser) syncNow();
}

function renderAccount() {
  const el = $('#account-body');

  // Angemeldet
  if (currentUser) {
    el.innerHTML = `
      <p class="muted">Angemeldet als <strong>${escapeHtml(currentUser.email)}</strong>.</p>
      <p class="muted small" id="sync-status"></p>
      <div class="btn-row">
        <button type="button" class="btn" id="sync-btn">Jetzt synchronisieren</button>
        <button type="button" class="btn" id="logout-btn">Abmelden</button>
      </div>`;
    el.insertAdjacentHTML('beforeend', '<div id="share-section"></div>');
    renderSyncStatus();
    renderShares();
    loadShares();
    $('#sync-btn').addEventListener('click', () => syncNow());
    $('#logout-btn').addEventListener('click', async () => {
      leaveViewer();
      await syncNow(); // letzte Änderungen noch hochladen
      await sb.auth.signOut();
      myShares = [];
      sharedWithMe = [];
      autoViewTried = false;
      toast('Abgemeldet');
    });
    return;
  }

  const signup = accountMode === 'signup';
  el.innerHTML = `
    <p class="muted">${signup
      ? 'Leg ein Konto an. Du bekommst danach eine E-Mail mit einem Bestätigungslink.'
      : 'Melde dich an, um deine Daten zwischen deinen Geräten abzugleichen und mit deinem Partner zu teilen.'}</p>
    ${accountNotice ? `<p class="note">${accountNotice}</p>` : ''}
    <form id="account-form" class="stack">
      <input class="text-input" id="email-input" type="email" autocomplete="username" placeholder="E-Mail-Adresse" required>
      <input class="text-input" id="password-input" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" placeholder="${signup ? 'Passwort (mind. 8 Zeichen)' : 'Passwort'}" required>
      <p class="error small" id="account-error" hidden></p>
      <div class="btn-row">
        <button type="submit" class="btn primary">${signup ? 'Konto erstellen' : 'Anmelden'}</button>
      </div>
      <button type="button" class="link-btn" id="switch-mode">${signup ? 'Ich habe schon ein Konto' : 'Noch kein Konto? Jetzt registrieren'}</button>
    </form>`;

  $('#switch-mode').addEventListener('click', () => {
    accountMode = signup ? 'login' : 'signup';
    accountNotice = '';
    renderAccount();
  });

  $('#account-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#email-input').value.trim().toLowerCase();
    const password = $('#password-input').value;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showAccountError('Bitte gib eine gültige E-Mail-Adresse ein.');
    if (signup && password.length < 8) return showAccountError('Das Passwort braucht mindestens 8 Zeichen.');

    if (signup) {
      const { error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: APP_URL } });
      if (error) return showAccountError(explainAuthError(error));
      accountMode = 'login';
      accountNotice = `Fast geschafft: Öffne die E-Mail an ${escapeHtml(email)} und tippe auf den Bestätigungslink. Danach meldest du dich hier an.`;
      renderAccount();
      return;
    }

    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) return showAccountError(explainAuthError(error));
    accountNotice = '';
    toast('Angemeldet');
  });
}

function explainAuthError(error) {
  const msg = (error && error.message) || '';
  if (/not confirmed/i.test(msg)) return 'Bitte bestätige zuerst deine E-Mail-Adresse über den Link in der Mail.';
  if (/invalid login credentials/i.test(msg)) return 'E-Mail-Adresse oder Passwort stimmen nicht.';
  if (/already registered|already exists/i.test(msg)) return 'Für diese E-Mail-Adresse gibt es schon ein Konto. Melde dich an.';
  if (/rate|seconds|limit/i.test(msg)) return 'Zu viele Versuche. Bitte warte ein paar Minuten.';
  if (/password/i.test(msg)) return 'Dieses Passwort ist zu schwach. Bitte wähle ein längeres.';
  return 'Das hat nicht geklappt. Bitte versuch es noch einmal.';
}

function showAccountError(message) {
  const el = $('#account-error');
  el.textContent = message;
  el.hidden = false;
}
