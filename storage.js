// storage.js – Laden und Speichern der Daten im Browser (localStorage).
// Die Daten liegen immer auf dem Gerät. Wenn du angemeldet bist, gleicht sync.js sie zusätzlich mit Supabase ab.
//
// Aufbau der Daten:
// {
//   version: 1,
//   days: {
//     "2026-12-01": { flow: 2, symptoms: ["Krämpfe"], mood: ["Müde"], note: "...", updatedAt: "2026-12-01T09:00:00.000Z" }
//   },
//   tombstones: { "2026-11-03": "2026-12-01T09:00:00.000Z" },  // gelöschte Tage (damit andere Geräte es mitbekommen)
//   settings: { cycleLength: 28, periodLength: 5, ... },
//   settingsUpdatedAt: "...",
//   sync: { userId: null, dirty: [], settingsDirty: false, lastSync: null }  // Stand der Synchronisation
// }
// flow: 0 = keine, 1 = leicht, 2 = mittel, 3 = stark

const STORAGE_KEY = 'zyklus-data-v1';
const DEFAULT_SETTINGS = {
  cycleLength: 28,
  periodLength: 5,
  calendarMode: 'fertility',
  theme: 'auto',        // 'auto' (wie das iPhone), 'light' oder 'dark'
  reminderDays: 2,      // Erinnerung X Tage vorher (-1 = keine)
  icsFertile: false,    // fruchtbare Tage mit in den Kalender
  icsOvulation: false,  // Eisprung mit in den Kalender
};

function emptySync() {
  return { userId: null, dirty: [], settingsDirty: false, lastSync: null };
}

function emptyData() {
  return { version: 1, days: {}, tombstones: {}, settings: { ...DEFAULT_SETTINGS }, settingsUpdatedAt: null, sync: emptySync() };
}

// Prüft importierte oder gespeicherte Daten und bringt sie in die richtige Form.
function normalizeData(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.days !== 'object' || raw.days === null) {
    throw new Error('Ungültiges Format');
  }
  const days = {};
  for (const [key, entry] of Object.entries(raw.days)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !entry || typeof entry !== 'object') continue;
    days[key] = {
      flow: Math.min(3, Math.max(0, Number(entry.flow) || 0)),
      symptoms: Array.isArray(entry.symptoms) ? entry.symptoms.map(String) : [],
      mood: Array.isArray(entry.mood) ? entry.mood.map(String) : [],
      note: typeof entry.note === 'string' ? entry.note : '',
      updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : null,
    };
  }
  const tombstones = {};
  for (const [key, time] of Object.entries(raw.tombstones || {})) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(key) && typeof time === 'string' && !days[key]) tombstones[key] = time;
  }
  const sync = { ...emptySync(), ...(raw.sync && typeof raw.sync === 'object' ? raw.sync : {}) };
  if (!Array.isArray(sync.dirty)) sync.dirty = [];
  return {
    version: 1,
    days,
    tombstones,
    settings: { ...DEFAULT_SETTINGS, ...(raw.settings || {}) },
    settingsUpdatedAt: typeof raw.settingsUpdatedAt === 'string' ? raw.settingsUpdatedAt : null,
    sync,
  };
}

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return normalizeData(JSON.parse(raw));
  } catch (e) {
    console.warn('Daten konnten nicht geladen werden', e);
  }
  return emptyData();
}

function saveData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (e) {
    console.error('Speichern fehlgeschlagen', e);
    return false;
  }
}

// Bittet den Browser, die Daten nicht automatisch zu löschen.
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist().catch(() => {});
}
