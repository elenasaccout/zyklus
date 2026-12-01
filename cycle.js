// cycle.js – die "Mathematik" der App: Perioden erkennen und Vorhersagen berechnen.

// ---------- Datumshilfen ----------
// Tage werden als Text "JJJJ-MM-TT" gespeichert. Das ist eindeutig, sortierbar
// und vermeidet Probleme mit Zeitzonen.

function toKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function fromKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function addDays(key, n) {
  const date = fromKey(key);
  date.setDate(date.getDate() + n);
  return toKey(date);
}

// Anzahl Tage von a bis b (positiv, wenn b später ist).
function diffDays(a, b) {
  return Math.round((fromKey(b) - fromKey(a)) / 86400000);
}

function average(numbers) {
  return numbers.reduce((sum, n) => sum + n, 0) / numbers.length;
}

// ---------- Annahmen ----------
const LUTEAL_PHASE = 14;     // Eisprung ≈ 14 Tage vor der nächsten Periode
const FERTILE_BEFORE = 5;    // Spermien überleben bis zu 5 Tage
const FERTILE_AFTER = 1;     // Eizelle lebt ca. 24 Stunden
const MIN_CYCLE = 15;        // kürzere/längere "Zyklen" sind vermutlich Eingabefehler
const MAX_CYCLE = 60;
const CYCLES_TO_AVERAGE = 6; // nur die letzten 6 Zyklen zählen
const MAX_GAP = 2;           // Blutungstage mit max. 1 Tag Pause gehören zur selben Periode

// Fasst einzelne Blutungstage zu Perioden zusammen: [{ start, end }, ...]
function findPeriods(days) {
  const flowDays = Object.keys(days).filter((k) => days[k].flow > 0).sort();
  const periods = [];
  for (const key of flowDays) {
    const last = periods[periods.length - 1];
    if (last && diffDays(last.end, key) <= MAX_GAP) {
      last.end = key;
    } else {
      periods.push({ start: key, end: key });
    }
  }
  return periods;
}

// Berechnet alles, was die App anzeigt.
function analyzeCycles(days, settings, todayKey) {
  const periods = findPeriods(days);

  // Abgeschlossene Zyklen: von einem Periodenbeginn bis zum nächsten
  const cycles = [];
  for (let i = 0; i < periods.length - 1; i++) {
    cycles.push({
      start: periods[i].start,
      length: diffDays(periods[i].start, periods[i + 1].start),
      periodLength: diffDays(periods[i].start, periods[i].end) + 1,
    });
  }

  const recent = cycles
    .filter((c) => c.length >= MIN_CYCLE && c.length <= MAX_CYCLE)
    .slice(-CYCLES_TO_AVERAGE);
  const lengths = recent.map((c) => c.length);

  const avgCycle = lengths.length ? Math.round(average(lengths)) : settings.cycleLength;
  // Die letzte Periode kann noch laufen – deshalb nur abgeschlossene zählen, sobald es welche gibt.
  const finished = periods.length > 1 ? periods.slice(0, -1) : periods;
  const periodLengths = finished.slice(-CYCLES_TO_AVERAGE).map((p) => diffDays(p.start, p.end) + 1);
  const avgPeriod = periodLengths.length ? Math.round(average(periodLengths)) : settings.periodLength;
  const irregular = lengths.length >= 3 && Math.max(...lengths) - Math.min(...lengths) > 7;

  const result = {
    hasData: periods.length > 0,
    periods,
    cycles,
    avgCycle,
    avgPeriod,
    basedOn: lengths.length,
    irregular,
  };
  if (!result.hasData) return result;

  const lastStart = periods[periods.length - 1].start;
  const nextStart = addDays(lastStart, avgCycle);

  // Vorhersagen für die nächsten 12 Zyklen
  const predicted = [];
  for (let i = 0; i < 12; i++) {
    const start = addDays(nextStart, i * avgCycle);
    const ovulation = addDays(start, -LUTEAL_PHASE);
    predicted.push({
      start,
      end: addDays(start, avgPeriod - 1),
      ovulation,
      fertileStart: addDays(ovulation, -FERTILE_BEFORE),
      fertileEnd: addDays(ovulation, FERTILE_AFTER),
    });
  }

  return {
    ...result,
    lastStart,
    nextStart,
    cycleDay: diffDays(lastStart, todayKey) + 1,
    daysUntilNext: diffDays(todayKey, nextStart),
    predicted,
  };
}

// Was gilt für einen bestimmten Tag? (für Kalenderfarben und Status)
function getDayInfo(key, analysis, days, todayKey) {
  const info = {
    flow: (days[key] && days[key].flow) || 0,
    predictedPeriod: false,
    fertile: false,
    high: false,
    ovulation: false,
  };
  if (!analysis.hasData || key < analysis.lastStart) return info; // keine Prognosen für die Vergangenheit

  // Läuft die Periode gerade? Dann die restlichen Tage als "erwartet" markieren.
  const last = analysis.periods[analysis.periods.length - 1];
  const ongoing = last.end >= addDays(todayKey, -1);
  if (!info.flow && ongoing && key > todayKey && key <= addDays(last.start, analysis.avgPeriod - 1)) {
    info.predictedPeriod = true;
  }

  for (const p of analysis.predicted) {
    if (key >= p.start && key <= p.end && key >= todayKey && !info.flow) {
      info.predictedPeriod = true;
    }
    if (key >= p.fertileStart && key <= p.fertileEnd) {
      info.fertile = true;
      const daysToOvulation = diffDays(key, p.ovulation);
      if (daysToOvulation >= 0 && daysToOvulation <= 2) info.high = true; // 2 Tage davor + Eisprung
      if (daysToOvulation === 0) info.ovulation = true;
    }
  }
  return info;
}

// In welcher Zyklusphase liegt ein Tag?
// Ergebnis: { id: 'menstruation' | 'follicular' | 'ovulation' | 'luteal', predicted, late } oder null
//   Menstruation: Blutungstage
//   Follikelphase: nach der Periode bis kurz vor dem Eisprung
//   Ovulation: Eisprungtag ± 1 Tag
//   Lutealphase: nach dem Eisprung bis zur nächsten Periode
function getPhase(key, analysis, days, todayKey) {
  if (!analysis.hasData || key < analysis.periods[0].start) return null;
  if (days[key] && days[key].flow > 0) return { id: 'menstruation', predicted: false };

  // Periode überfällig: Der Eisprung ist vorbei, also noch Lutealphase
  if (analysis.daysUntilNext < 0 && key >= analysis.nextStart && key <= todayKey) {
    return { id: 'luteal', predicted: false, late: true };
  }

  const predicted = key > todayKey;
  // Alle Zyklusanfänge: echte (aus deinen Einträgen) und vorhergesagte
  const starts = [
    ...analysis.periods.map((p) => ({ start: p.start, end: p.end, actual: true })),
    ...analysis.predicted.map((p) => ({ start: p.start, end: p.end, actual: false })),
  ];
  let i = 0;
  while (i + 1 < starts.length && starts[i + 1].start <= key) i++;
  const current = starts[i];
  const next = starts[i + 1];
  if (!next) return null;

  let periodEnd = current.end;
  if (current.actual && current.start === analysis.lastStart && predicted) {
    const expectedEnd = addDays(current.start, analysis.avgPeriod - 1);
    if (expectedEnd > periodEnd) periodEnd = expectedEnd;
  }
  if (key <= periodEnd) return { id: 'menstruation', predicted };

  const ovulation = addDays(next.start, -LUTEAL_PHASE);
  const fromOvulation = diffDays(ovulation, key);
  if (Math.abs(fromOvulation) <= 1) return { id: 'ovulation', predicted };
  return { id: fromOvulation < 0 ? 'follicular' : 'luteal', predicted };
}

// Typische Zyklustage jeder Phase bei deiner durchschnittlichen Zykluslänge
function phaseRanges(avgCycle, avgPeriod) {
  const ovulationDay = avgCycle - LUTEAL_PHASE + 1;
  return {
    menstruation: [1, avgPeriod],
    follicular: [avgPeriod + 1, ovulationDay - 2],
    ovulation: [ovulationDay - 1, ovulationDay + 1],
    luteal: [ovulationDay + 2, avgCycle],
  };
}
