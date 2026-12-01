// nutrition.js – Infos zu den Zyklusphasen und passende Nährstoffe/Lebensmittel.
// Hier kannst du Texte, Nährstoffe und Lebensmittel einfach selbst anpassen oder ergänzen.
//
// evidence: wie gut der Nutzen in dieser Phase wissenschaftlich belegt ist
//   'good'    = gut belegt
//   'some'    = es gibt Hinweise aus Studien
//   'general' = allgemein gesund, aber nicht speziell für diese Phase belegt

const EVIDENCE_LABELS = {
  good: 'Gut belegt',
  some: 'Hinweise aus Studien',
  general: 'Allgemein gesund',
};

const PHASE_ORDER = ['menstruation', 'follicular', 'ovulation', 'luteal'];

const PHASES = {
  menstruation: {
    name: 'Menstruation',
    description: 'Die Gebärmutterschleimhaut wird abgestoßen. Östrogen und Progesteron sind niedrig, viele fühlen sich müder und brauchen mehr Ruhe.',
    nutrients: [
      {
        name: 'Eisen',
        evidence: 'good',
        why: 'Gleicht den Eisenverlust durch die Blutung aus. Eisenmangel ist bei Menstruierenden häufig.',
        foods: ['Linsen', 'Kichererbsen', 'Haferflocken', 'Kürbiskerne', 'Spinat', 'Rindfleisch'],
        tip: 'Mit Vitamin C kombinieren, das verbessert die Aufnahme. Kaffee und schwarzen Tee lieber mit etwas Abstand zum Essen trinken.',
      },
      {
        name: 'Vitamin C',
        evidence: 'good',
        why: 'Hilft dem Körper, Eisen aus pflanzlichen Lebensmitteln aufzunehmen.',
        foods: ['Paprika', 'Brokkoli', 'Orangen', 'Kiwi', 'Beeren'],
      },
      {
        name: 'Omega-3-Fettsäuren',
        evidence: 'some',
        why: 'Wirken entzündungshemmend und können Regelschmerzen etwas lindern.',
        foods: ['Lachs', 'Makrele', 'Leinsamen', 'Walnüsse', 'Chiasamen'],
      },
    ],
    tip: 'Wärme, leichte Bewegung und genug trinken können bei Krämpfen helfen.',
  },

  follicular: {
    name: 'Follikelphase',
    description: 'Östrogen steigt, ein neues Ei reift heran. Energie, Stimmung und Motivation nehmen bei vielen zu, eine gute Zeit für intensiveren Sport.',
    nutrients: [
      {
        name: 'Eiweiß',
        evidence: 'general',
        why: 'Unterstützt Muskelaufbau und Regeneration, besonders wenn du jetzt mehr trainierst.',
        foods: ['Eier', 'Skyr / Joghurt', 'Tofu', 'Linsen', 'Hähnchen', 'Quinoa'],
      },
      {
        name: 'B-Vitamine',
        evidence: 'general',
        why: 'Wichtig für den Energiestoffwechsel.',
        foods: ['Vollkornprodukte', 'Hülsenfrüchte', 'Eier', 'Grünes Blattgemüse'],
      },
      {
        name: 'Ballaststoffe & Fermentiertes',
        evidence: 'general',
        why: 'Gut für die Darmflora, die auch am Abbau von Östrogen beteiligt ist.',
        foods: ['Sauerkraut', 'Kimchi', 'Kefir', 'Haferflocken', 'Gemüse'],
      },
    ],
  },

  ovulation: {
    name: 'Ovulation',
    description: 'Der Eisprung: Östrogen ist auf dem Höhepunkt, das Hormon LH steigt stark an. Jetzt ist die Chance, schwanger zu werden, am höchsten.',
    nutrients: [
      {
        name: 'Folsäure',
        evidence: 'good',
        why: 'Besonders wichtig, falls du schwanger werden möchtest. Folsäure schützt das Baby in den ersten Wochen.',
        foods: ['Spinat', 'Brokkoli', 'Spargel', 'Kichererbsen', 'Avocado'],
        tip: 'Bei Kinderwunsch wird zusätzlich ein Folsäure-Präparat (400 µg täglich) empfohlen, am besten schon einige Wochen vorher.',
      },
      {
        name: 'Zink',
        evidence: 'general',
        why: 'Beteiligt an Hormonbildung und Immunsystem.',
        foods: ['Kürbiskerne', 'Cashews', 'Haferflocken', 'Linsen', 'Käse', 'Rindfleisch'],
      },
      {
        name: 'Antioxidantien',
        evidence: 'general',
        why: 'Schützen Zellen vor oxidativem Stress.',
        foods: ['Beeren', 'Tomaten', 'Paprika', 'Grüner Tee', 'Nüsse'],
      },
    ],
  },

  luteal: {
    name: 'Lutealphase',
    description: 'Progesteron steigt. Gegen Ende können PMS-Beschwerden wie Heißhunger, Blähungen, Brustspannen oder Stimmungsschwankungen auftreten.',
    nutrients: [
      {
        name: 'Magnesium',
        evidence: 'some',
        why: 'Kann PMS-Beschwerden und Krämpfe lindern.',
        foods: ['Kürbiskerne', 'Mandeln', 'Haferflocken', 'Dunkle Schokolade (70 %+)', 'Spinat', 'Bananen'],
      },
      {
        name: 'Vitamin B6',
        evidence: 'some',
        why: 'Kann PMS-bedingte Stimmungsschwankungen lindern.',
        foods: ['Bananen', 'Kichererbsen', 'Kartoffeln', 'Lachs', 'Walnüsse'],
      },
      {
        name: 'Calcium',
        evidence: 'some',
        why: 'Studien zeigen, dass genug Calcium PMS-Symptome verringern kann.',
        foods: ['Joghurt', 'Käse', 'Grünkohl', 'Brokkoli', 'Calciumreiches Mineralwasser', 'Angereicherte Pflanzendrinks'],
      },
      {
        name: 'Komplexe Kohlenhydrate',
        evidence: 'general',
        why: 'Halten den Blutzucker stabil und helfen gegen Heißhunger.',
        foods: ['Vollkornbrot', 'Süßkartoffeln', 'Haferflocken', 'Hülsenfrüchte'],
      },
    ],
    tip: 'Weniger Salz, Alkohol und Koffein können Blähungen und Brustspannen verringern.',
  },
};
