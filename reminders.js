// reminders.js – erstellt eine Kalenderdatei (.ics) mit den erwarteten Perioden.
// Das .ics-Format versteht jede Kalender-App (iPhone, Google, Outlook).
// Die Erinnerungen ("Alarme") stecken direkt in den Terminen, so braucht die App keinen Server.

const CALENDAR_CYCLES = 6; // wie viele Zyklen im Voraus eingetragen werden

function icsDate(key) {
  return key.replace(/-/g, '');
}

function icsEscape(text) {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

// Erinnerung um 9 Uhr morgens, X Tage vor dem Termin.
// Ganztägige Termine beginnen um 0 Uhr, deshalb z. B. 2 Tage vorher = 1 Tag und 15 Stunden davor.
function icsTrigger(daysBefore) {
  if (daysBefore === 0) return 'PT9H';
  if (daysBefore === 1) return '-PT15H';
  return `-P${daysBefore - 1}DT15H`;
}

function buildCalendar(analysis, settings, todayKey) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const note = 'Vorhersage aus deiner Zyklus-App. Schätzung, keine Verhütungsmethode.';
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Zyklus//Zyklus-Tracker//DE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Zyklus',
  ];

  function addEvent(uid, start, endInclusive, title) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${uid}@zyklus-tracker`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${icsDate(start)}`,
      `DTEND;VALUE=DATE:${icsDate(addDays(endInclusive, 1))}`,
      `SUMMARY:${icsEscape(title)}`,
      `DESCRIPTION:${icsEscape(note)}`,
      'TRANSP:TRANSPARENT' // blockiert keine Zeit im Kalender
    );
    if (settings.reminderDays >= 0) {
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEscape(title)}`, `TRIGGER:${icsTrigger(settings.reminderDays)}`, 'END:VALARM');
    }
    lines.push('END:VEVENT');
  }

  // Die Zyklus-Nummer macht jede UID eindeutig. Exportierst du später erneut,
  // kann der Kalender so bestehende Termine erkennen statt sie doppelt anzulegen.
  let count = 0;
  analysis.predicted.slice(0, CALENDAR_CYCLES).forEach((p, i) => {
    const cycleNo = analysis.periods.length + i;
    if (p.end >= todayKey) {
      addEvent(`periode-${cycleNo}`, p.start, p.end, 'Periode erwartet');
      count++;
    }
    if (settings.icsFertile && p.fertileEnd >= todayKey) {
      addEvent(`fruchtbar-${cycleNo}`, p.fertileStart, p.fertileEnd, 'Fruchtbare Tage');
      count++;
    }
    if (settings.icsOvulation && p.ovulation >= todayKey) {
      addEvent(`eisprung-${cycleNo}`, p.ovulation, p.ovulation, 'Eisprung (geschätzt)');
      count++;
    }
  });

  lines.push('END:VCALENDAR');
  return { text: lines.map(foldLine).join('\r\n') + '\r\n', count };
}

// Der Standard verlangt kurze Zeilen: lange werden umgebrochen, Folgezeilen beginnen mit einem Leerzeichen.
function foldLine(line) {
  const parts = [];
  while (line.length > 60) {
    parts.push(line.slice(0, 60));
    line = ' ' + line.slice(60);
  }
  parts.push(line);
  return parts.join('\r\n');
}
