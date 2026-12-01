// sync.js – gleicht deine Einträge zwischen Gerät und Supabase ab.
//
// Grundidee ("die neueste Änderung gewinnt"):
// 1. Jeder Tag merkt sich, wann er zuletzt geändert wurde (updatedAt).
// 2. Beim Abgleich holen wir alle deine Tage aus der Datenbank.
//    Ist ein Tag dort neuer als auf dem Gerät, übernehmen wir ihn.
// 3. Danach laden wir alle Tage hoch, die auf dem Gerät geändert wurden ("dirty").
// Gelöschte Tage werden als "deleted" hochgeladen, damit andere Geräte sie auch löschen.
// Die App funktioniert dabei immer auch offline: Änderungen warten, bis wieder Internet da ist.

const SYNCED_SETTINGS = ['cycleLength', 'periodLength', 'reminderDays', 'icsFertile', 'icsOvulation'];
const EPOCH = '1970-01-01T00:00:00.000Z'; // für alte Einträge ohne Änderungszeit

let syncTimer = null;
let syncing = false;
let syncAgain = false;
let syncState = 'idle'; // 'idle' | 'running' | 'ok' | 'offline' | 'error'

const nowIso = () => new Date().toISOString();
const newer = (a, b) => new Date(a || EPOCH) > new Date(b || EPOCH);

// ---------- Lokale Änderungen vormerken (wird von app.js aufgerufen) ----------

function markDirty(day) {
  if (!data.sync.dirty.includes(day)) data.sync.dirty.push(day);
}

// Einen Tag speichern oder löschen (entry = null) und für den Upload vormerken.
function recordDay(day, entry) {
  const time = nowIso();
  if (entry) {
    data.days[day] = { ...entry, updatedAt: time };
    delete data.tombstones[day];
  } else {
    delete data.days[day];
    data.tombstones[day] = time;
  }
  markDirty(day);
}

// Alle Tage ersetzen (Backup importieren oder alles löschen). Fehlende Tage werden als gelöscht markiert.
function replaceAllDays(newDays) {
  for (const day of Object.keys(data.days)) {
    if (!newDays[day]) recordDay(day, null);
  }
  for (const [day, entry] of Object.entries(newDays)) recordDay(day, entry);
}

function touchSettings() {
  data.settingsUpdatedAt = nowIso();
  data.sync.settingsDirty = true;
}

function scheduleSync(delay = 1500) {
  if (typeof currentUser === 'undefined' || !currentUser || viewingOwner) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(syncNow, delay);
}

// ---------- Abgleich ----------

async function syncNow() {
  if (!sb || !currentUser || viewingOwner) return;
  if (syncing) { syncAgain = true; return; }
  if (!navigator.onLine) return setSyncState('offline');

  syncing = true;
  setSyncState('running');
  const uid = currentUser.id;

  try {
    // Erster Abgleich mit diesem Konto auf diesem Gerät
    if (data.sync.userId !== uid) {
      if (data.sync.userId) {
        // Vorher war ein anderes Konto angemeldet: dessen Daten nicht vermischen
        const days = data.days;
        data.days = {};
        data.tombstones = {};
        data.sync = emptySync();
        if (Object.keys(days).length) console.info('Lokale Daten eines anderen Kontos verworfen');
      }
      data.sync.userId = uid;
      for (const [day, entry] of Object.entries(data.days)) {
        if (!entry.updatedAt) entry.updatedAt = EPOCH;
        markDirty(day);
      }
      for (const day of Object.keys(data.tombstones)) markDirty(day);
      data.sync.settingsDirty = true;
      if (!data.settingsUpdatedAt) data.settingsUpdatedAt = EPOCH;
    }

    let changed = false;

    // 1. Holen: nur die eigenen Tage (geteilte Daten anderer sehen wir hier bewusst nicht)
    const { data: rows, error } = await sb
      .from('entries')
      .select('day, flow, symptoms, mood, note, deleted, updated_at')
      .eq('user_id', uid);
    if (error) throw error;

    for (const row of rows) {
      const local = data.days[row.day];
      const localTime = local ? local.updatedAt : data.tombstones[row.day];
      if (!localTime || newer(row.updated_at, localTime)) {
        if (row.deleted) {
          if (local) { delete data.days[row.day]; changed = true; }
          data.tombstones[row.day] = row.updated_at;
        } else {
          data.days[row.day] = {
            flow: row.flow,
            symptoms: row.symptoms || [],
            mood: row.mood || [],
            note: row.note || '',
            updatedAt: row.updated_at,
          };
          delete data.tombstones[row.day];
          changed = true;
        }
        data.sync.dirty = data.sync.dirty.filter((d) => d !== row.day);
      }
    }

    const { data: srow, error: sError } = await sb.from('settings').select('data, updated_at').eq('user_id', uid).maybeSingle();
    if (sError) throw sError;
    if (srow && newer(srow.updated_at, data.settingsUpdatedAt)) {
      for (const key of SYNCED_SETTINGS) if (key in srow.data) data.settings[key] = srow.data[key];
      data.settingsUpdatedAt = srow.updated_at;
      data.sync.settingsDirty = false;
      changed = true;
    }

    // 2. Hochladen: alles, was auf dem Gerät geändert wurde
    const pushed = {};
    const payload = data.sync.dirty.map((day) => {
      const entry = data.days[day];
      const time = entry ? entry.updatedAt || nowIso() : data.tombstones[day] || nowIso();
      pushed[day] = time;
      return entry
        ? { user_id: uid, day, flow: entry.flow, symptoms: entry.symptoms, mood: entry.mood, note: entry.note, deleted: false, updated_at: time }
        : { user_id: uid, day, flow: 0, symptoms: [], mood: [], note: '', deleted: true, updated_at: time };
    });
    if (payload.length) {
      const { error: upError } = await sb.from('entries').upsert(payload, { onConflict: 'user_id,day' });
      if (upError) throw upError;
      // Nur die Tage abhaken, die sich während des Uploads nicht noch einmal geändert haben
      data.sync.dirty = data.sync.dirty.filter((day) => {
        const time = data.days[day] ? data.days[day].updatedAt : data.tombstones[day];
        return pushed[day] !== time;
      });
    }

    if (data.sync.settingsDirty) {
      const settings = {};
      for (const key of SYNCED_SETTINGS) settings[key] = data.settings[key];
      const { error: setError } = await sb
        .from('settings')
        .upsert({ user_id: uid, data: settings, updated_at: data.settingsUpdatedAt || nowIso() }, { onConflict: 'user_id' });
      if (setError) throw setError;
      data.sync.settingsDirty = false;
    }

    data.sync.lastSync = nowIso();
    persist();
    if (changed) {
      render();
      fillSettingsInputs();
    }
    setSyncState('ok');
  } catch (e) {
    console.warn('Synchronisation fehlgeschlagen', e);
    persist();
    setSyncState(navigator.onLine ? 'error' : 'offline');
  } finally {
    syncing = false;
    if (syncAgain) {
      syncAgain = false;
      scheduleSync(500);
    }
  }
}

// ---------- Anzeige im Konto-Bereich ----------

function setSyncState(state) {
  syncState = state;
  renderSyncStatus();
}

function renderSyncStatus() {
  const el = document.querySelector('#sync-status');
  if (!el) return;
  const time = data.sync.lastSync
    ? new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(data.sync.lastSync))
    : null;
  const pending = data.sync.dirty.length;
  const texts = {
    idle: time ? `Zuletzt synchronisiert: ${time}` : 'Noch nicht synchronisiert',
    running: 'Synchronisiere …',
    ok: `Synchronisiert: ${time}`,
    offline: `Offline – ${pending ? `${pending} Änderungen warten` : 'Änderungen werden später abgeglichen'}`,
    error: 'Synchronisation fehlgeschlagen. Die App versucht es später noch einmal.',
  };
  el.textContent = texts[syncState];
  el.classList.toggle('error', syncState === 'error');
}

window.addEventListener('online', () => scheduleSync(0));
