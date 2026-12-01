// account.js – Anmeldung bei Supabase per E-Mail-Code (ohne Passwort).
// Warum ein Code statt eines Links? Ein Link aus der Mail öffnet sich in Safari,
// nicht in der App auf dem Home-Bildschirm. Den Code kannst du direkt in der App eintippen.

const SUPABASE_URL = 'https://dhcmboaquvjzdqqvwfvf.supabase.co';
// Öffentlicher Schlüssel: Er darf im Code stehen. Geschützt werden die Daten durch die Regeln in supabase/schema.sql.
const SUPABASE_KEY = 'sb_publishable__czJcFSOp8zRzIopgHeovA_CNzw4sLY';

const sb = window.supabase
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    })
  : null;

let currentUser = null;
let pendingEmail = '';

async function setupAccount() {
  if (!sb) {
    $('#account-body').innerHTML = '<p class="muted">Anmeldung gerade nicht möglich. Bist du offline?</p>';
    return;
  }
  const { data } = await sb.auth.getSession();
  currentUser = data.session ? data.session.user : null;
  sb.auth.onAuthStateChange((_event, session) => {
    currentUser = session ? session.user : null;
    renderAccount();
  });
  renderAccount();
}

function renderAccount() {
  const el = $('#account-body');

  // Angemeldet
  if (currentUser) {
    el.innerHTML = `
      <p class="muted">Angemeldet als <strong>${escapeHtml(currentUser.email)}</strong>.</p>
      <p class="muted small">Die Synchronisation zwischen deinen Geräten kommt im nächsten Schritt.</p>
      <div class="btn-row"><button type="button" class="btn" id="logout-btn">Abmelden</button></div>`;
    $('#logout-btn').addEventListener('click', async () => {
      await sb.auth.signOut();
      toast('Abgemeldet');
    });
    return;
  }

  // Schritt 2: Code eingeben
  if (pendingEmail) {
    el.innerHTML = `
      <p class="muted">Wir haben dir einen Code an <strong>${escapeHtml(pendingEmail)}</strong> geschickt.</p>
      <form id="code-form" class="stack">
        <input class="text-input" id="code-input" inputmode="numeric" autocomplete="one-time-code" placeholder="Code aus der E-Mail" maxlength="10" required>
        <p class="error small" id="account-error" hidden></p>
        <div class="btn-row">
          <button type="button" class="btn" id="back-btn">Andere E-Mail</button>
          <button type="submit" class="btn primary">Anmelden</button>
        </div>
      </form>`;
    $('#back-btn').addEventListener('click', () => { pendingEmail = ''; renderAccount(); });
    $('#code-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const token = $('#code-input').value.replace(/\s/g, '');
      if (!/^\d{6,10}$/.test(token)) return showAccountError('Bitte gib den Code aus der E-Mail ein.');
      const { error } = await sb.auth.verifyOtp({ email: pendingEmail, token, type: 'email' });
      if (error) return showAccountError('Der Code stimmt nicht oder ist abgelaufen.');
      pendingEmail = '';
      toast('Angemeldet');
    });
    $('#code-input').focus();
    return;
  }

  // Schritt 1: E-Mail eingeben
  el.innerHTML = `
    <p class="muted">Melde dich an, um deine Daten später zwischen deinen Geräten abzugleichen und mit deinem Partner zu teilen. Du bekommst einen Code per E-Mail, ein Passwort brauchst du nicht.</p>
    <form id="email-form" class="stack">
      <input class="text-input" id="email-input" type="email" autocomplete="email" placeholder="deine@email.de" required>
      <p class="error small" id="account-error" hidden></p>
      <div class="btn-row"><button type="submit" class="btn primary">Code anfordern</button></div>
    </form>`;
  $('#email-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#email-input').value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showAccountError('Bitte gib eine gültige E-Mail-Adresse ein.');
    const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    if (error) {
      const wait = /rate|seconds|limit/i.test(error.message);
      return showAccountError(wait ? 'Zu viele Versuche. Bitte warte ein paar Minuten.' : 'Das hat nicht geklappt. Bitte versuch es noch einmal.');
    }
    pendingEmail = email;
    renderAccount();
  });
}

function showAccountError(message) {
  const el = $('#account-error');
  el.textContent = message;
  el.hidden = false;
}
