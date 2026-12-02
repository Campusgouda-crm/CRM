/* Campus Gouda CRM — de app. Gemaakt door scripts/maak_bron.mjs; niet met de hand aanpassen. */
const { useState, useEffect, useMemo } = React;

/* ============================================================
   CONSTANTEN
   ============================================================ */
const THEME = window.CG_THEME;
// versienummer van de app (alleen in de geïnstalleerde app; de bestandsversie heeft er geen)
const APP_VERSIE = (document.querySelector('meta[name="cg-versie"]') || {}).content || '';
const THEMAS = ['Zorg', 'Bodem', 'Logistiek'];
const STATUSSEN = ['Idee', 'In behandeling', 'Definitief', 'Actief', 'Afgerond'];
// Semesters/startmomenten voor trajecten (een traject kan in meerdere semesters vallen)
const SEMESTERS = [
  'Semester 1 2025/2026', 'Semester 2 2025/2026',
  'Semester 1 2026/2027', 'Semester 2 2026/2027',
  'Semester 1 2027/2028', 'Semester 2 2027/2028',
];
// Themaprefix voor automatische groepsnummering (Zorg 1.x, Logistiek 2.x, Bodem 3.x)
const GROEP_THEMA_PREFIX = { 'Zorg': 1, 'Logistiek': 2, 'Bodem': 3 };
const DEFINITIEF_OPTS = ['ja', 'nee', 'in behandeling'];
const TRAJECT_TYPES = ['Nieuw traject', 'Eerder onderzocht'];
// Interne collega's Campus Gouda — vaste keuzelijsten
// Keuzelijsten senior/junior: gevuld uit de gegevens (zie vulTeamLijsten), nooit vaste namen in de code
const SENIOREN = [];
const JUNIOREN = [];
function vulTeamLijsten(trajecten, team) {
  const uitTeam = (re) => (team || []).filter(p => re.test(String(p.rol || ''))).map(p => String(p.naam || '').trim()).filter(Boolean);
  // staat de rol in het team, dan alleen het team (één schrijfwijze); anders wat er in de trajecten staat
  const uniek = (k, re) => [...new Set(uitTeam(re).length ? uitTeam(re) : (trajecten || []).map(t => String(t[k] || '').trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'nl'));
  SENIOREN.splice(0, SENIOREN.length, ...uniek('senior', /senior/i));
  JUNIOREN.splice(0, JUNIOREN.length, ...uniek('junior', /junior/i));
}
// Team: namen en rollen staan in de gegevens (gedeelde map), niet in de code
const TEAM_ROLLEN = ['Junior projectleider', 'Senior projectleider', 'Programmamanager', 'Office manager', 'Facilitair ondersteuner'];
const TEAM_NAMEN = [];
function vulTeamNamen(team) {
  TEAM_NAMEN.splice(0, TEAM_NAMEN.length, ...[...new Set((team || []).map(p => String(p.naam || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'nl')));
}
// "naam1, naam2 en naam3" → ['naam1', 'naam2', 'naam3']
function naamLijst(tekst) { return String(tekst || '').split(/[,;/&]| en /).map(x => x.trim()).filter(Boolean); }
function heeftNaam(tekst, naam) { const n = String(naam || '').trim().toLowerCase(); return !!n && naamLijst(tekst).some(x => x.toLowerCase() === n); }
function wisselNaam(tekst, naam) {
  const lijst = naamLijst(tekst);
  return (heeftNaam(tekst, naam) ? lijst.filter(x => x.toLowerCase() !== naam.toLowerCase()) : [...lijst, naam]).join(', ');
}
// alle plekken waar een naam van een collega staat
const normNaam = n => String(n || '').trim().replace(/\s+/g, ' ').toLowerCase();
function teamNaamVoor(naam, teamNamen) {
  const k = normNaam(naam); if (!k) return '';
  const exact = (teamNamen || []).find(n => normNaam(n) === k); if (exact) return exact;
  const voor = k.split(' ')[0];
  const opVoornaam = (teamNamen || []).filter(n => normNaam(n).split(' ')[0] === voor);
  return opVoornaam.length === 1 ? opVoornaam[0] : '';
}
// loopt langs elk naamveld; fn(waarde) geeft de nieuwe waarde terug
function overNaamvelden(d, fn) {
  const st = (o, k) => { const oud = o[k]; if (typeof oud !== 'string' || !oud) return o; const nw = fn(oud); return nw === oud ? o : { ...o, [k]: nw }; };
  return {
    trajecten: (d.trajecten || []).map(t => st(st(t, 'senior'), 'junior')),
    groepen: (d.groepen || []).map(g => {
      let x = st(st(st(g, 'contactCG'), 'cgSenior'), 'cgJunior');
      if (Array.isArray(x.taken)) x = { ...x, taken: x.taken.map(t => st(t, 'door')) };
      if (Array.isArray(x.aantekeningen)) x = { ...x, aantekeningen: x.aantekeningen.map(a => st(a, 'door')) };
      return x;
    }),
    contacten: (d.contacten || []).map(c => {
      let x = st(c, 'eigenaar');
      if (Array.isArray(x.interacties)) x = { ...x, interacties: x.interacties.map(i => {
        let y = st(i, 'aanwezig');
        if (Array.isArray(y.acties)) y = { ...y, acties: y.acties.map(a => st(a, 'eigenaar')) };
        return y;
      }) };
      return x;
    }),
    uren: (d.uren || []).map(r => st(r, 'interneCollega')),
  };
}
// telt alle namen (per deel, dus "naam1, naam2" telt twee namen)
function namenInGegevens(d) {
  const tel = new Map();
  overNaamvelden(d, v => { naamLijst(v).forEach(n => tel.set(n, (tel.get(n) || 0) + 1)); return v; });
  return tel;
}
// vervangt namen volgens een tabel { 'oude schrijfwijze': 'teamnaam' }
function vervangNamen(v, tabel) {
  const delen = naamLijst(v);
  if (!delen.length) return v;
  const nieuw = delen.map(n => tabel[n] || n);
  if (nieuw.every((n, i) => n === delen[i])) return v;
  return [...new Set(nieuw)].join(', ');
}
// alles wat een collega aan jou richtte: berichten waarin je getagd bent en opvolgingen die je kreeg
function isZelfde(a, b) { return !!a && !!b && normNaam(a) === normNaam(b); }
function voorJouVan(groepen, ik) {
  const uit = [];
  if (!ik) return uit;
  (groepen || []).forEach(g => {
    (g.berichten || []).forEach(b => {
      if ((b.vermeld || []).some(n => isZelfde(n, ik)) && !Object.keys(b.gezien || {}).some(n => isZelfde(n, ik))) uit.push({ soort: 'bericht', g, b, tijd: b.tijd || '' });
    });
    CGT.takenVan(g).forEach(t => {
      if (t.voor && isZelfde(t.voor, ik) && !isZelfde(t.door, ik) && t.status !== 'klaar' && !t.gezienDoorVoor) uit.push({ soort: 'taak', g, t, tijd: t.aangemaakt || '' });
    });
  });
  return uit.sort((a, b) => String(b.tijd).localeCompare(String(a.tijd)));
}
function sorteerTeam(team) {
  const plek = (rol) => { const i = TEAM_ROLLEN.findIndex(r => r.toLowerCase() === String(rol || '').trim().toLowerCase()); return i < 0 ? TEAM_ROLLEN.length : i; };
  return [...(team || [])].sort((a, b) => plek(a.rol) - plek(b.rol) || String(a.naam).localeCompare(String(b.naam), 'nl'));
}
const INTERACTIE_TYPES = ['gesprek', 'e-mail', 'meeting', 'telefonisch', 'presentatie'];

// Leadstatus / pipeline-fases voor contacten
const LEADSTATUSSEN = ['Koud', 'Eerste contact', 'Geïnteresseerd', 'Traject in ontwikkeling', 'Definitief', 'Actief', 'Afgerond'];

const STATUS_KLEUR = {
  'Idee':            'bg-slate-100 text-slate-700 border-slate-200',
  'In behandeling':  'bg-amber-100 text-amber-800 border-amber-200',
  'Definitief':      'bg-sky-100 text-sky-800 border-sky-200',
  'Actief':          'bg-emerald-100 text-emerald-800 border-emerald-200',
  'Afgerond':        'bg-slate-200 text-slate-600 border-slate-300',
};
// Leadstatus-kleuren in huisstijl (zacht accent op wit)
const LEAD_KLEUR = {
  'Koud':                     'bg-slate-100 text-slate-600 border-slate-200',
  'Eerste contact':           'bg-regio/10 text-regio border-regio/30',
  'Geïnteresseerd':           'bg-midgroen/25 text-ink border-midgroen',
  'Traject in ontwikkeling':  'bg-themalogistiek/30 text-ink border-themalogistiek',
  'Definitief':               'bg-brandlight text-branddark border-brand/30',
  'Actief':                   'bg-brand/15 text-branddark border-brand',
  'Afgerond':                 'bg-slate-200 text-slate-600 border-slate-300',
};
// Living Lab themakleuren als zacht accent op wit, tekst in donkerblauw
const THEMA_KLEUR = {
  'Zorg':      'bg-themazorg/20 text-ink border-themazorg',
  'Bodem':     'bg-themabodem/25 text-ink border-themabodem',
  'Logistiek': 'bg-themalogistiek/30 text-ink border-themalogistiek',
  'Overig':    'bg-midgroen/25 text-ink border-midgroen',
};
// themakleur als streep links (taken, opvolgingen, groepen) en als zacht vlak (kop van de groepspagina)
const THEMA_STREEP = { 'Zorg': 'border-l-themazorg', 'Bodem': 'border-l-themabodem', 'Logistiek': 'border-l-themalogistiek', 'Overig': 'border-l-midgroen' };
const THEMA_VLAK = { 'Zorg': 'bg-themazorg/15', 'Bodem': 'bg-themabodem/20', 'Logistiek': 'bg-themalogistiek/25', 'Overig': 'bg-midgroen/15' };
const themaStreep = g => 'border-l-4 ' + (THEMA_STREEP[g && g.thema] || 'border-l-transparent');

// --- Uren-registratie ---
const UREN_THEMAS = ['Zorg', 'Bodem', 'Logistiek', 'Overig'];
const UREN_TYPES  = ['Werkveld', 'Overheid', 'Onderwijs', 'Overig'];
// Gemeenten in de regio (laatste optie 'Overig' = zelf invoeren)
const GEMEENTEN = ['Gouda', 'Zuidplas', 'Waddinxveen', 'Krimpenerwaard', 'Bodegraven-Reeuwijk', 'Overig'];
// thema-hexkleuren voor de grafieken (consistent met de badges)
const THEMA_HEX = { 'Zorg': '#F0948A', 'Bodem': '#D2B38B', 'Logistiek': '#F3D671', 'Overig': '#7DC3A2' };
// de vijf urencategorieën waaruit het regeltotaal wordt opgeteld
const UREN_CATS = [
  { key: 'urenLLO',        label: 'LLO',            hex: '#1A7754' },
  { key: 'urenTrajecten',  label: 'Trajecten',      hex: '#306095' },
  { key: 'urenChallenge',  label: 'Challenge',      hex: '#7DC3A2' },
  { key: 'urenInnovatie',  label: 'Innovatietafel', hex: '#0E3A5C' },
  { key: 'urenOverig',     label: 'Overig',         hex: '#94A3B8' },
];

const LS_TRAJ = 'cgt_trajecten_v2';
const LS_CONT = 'cgt_contacten_v2';
const LS_UREN = 'cgt_uren_v1';
const LS_TARGETS = 'cgt_uren_targets_v1';
const LS_GROEPEN = 'cgt_groepen_v1';
const LS_CHECKLIST = 'cgt_checklist_v1';
const LS_TEAM = 'cgt_team_v1';
const LS_EVALUATIES = 'cgt_evaluaties_v1', LS_VERBETERPUNTEN = 'cgt_verbeterpunten_v1', LS_WEEKUREN = 'cgt_weekuren_v1';
// laatste stand die gelijk was aan de gedeelde map (om wijzigingen van tussendoor niet kwijt te raken)
const LS_SYNC_STAND = 'cgt_sync_stand_v1';
const LS_FEEDBACK = 'cgt_feedback_v1';

// Checklist per traject — fases met items (volgorde = weergavevolgorde)
const CHECKLIST = [
  { fase: 'Acties voorafgaand aan start', items: [
    'Kick-off plannen met kerngroep',
    'Studenten zijn toegewezen',
    'Emailadressen studenten verzameld en toegevoegd',
    'Emailadres docent toegevoegd',
    'Eerste en tweede contactpersoon vanuit ons toewijzen',
    'Oude studentengroepen verwijderen uit Embrace',
    'Map aanmaken op Embrace voor de verschillende groepen',
    'Studenten + kerngroepleden toegevoegd aan Embrace + welkomstbericht',
    'Documentatie delen met studenten via Embrace',
    'Kick-off gepland + studenten uitgenodigd & locatie gedeeld',
    'Afspraken met docent over contact en werkwijze',
    'Basisdocument voor studenten delen met de docent',
  ]},
  { fase: 'Eerste kennismaking', items: [
    'Afspraken maken over hoe vaak en wanneer we elkaar spreken',
    'Nummers voor spoedgevallen uitwisselen',
    'Documentatie van voorgaande groepen bespreken',
    'Opdracht geven om de info van voorgaande groepen door te nemen en te bespreken',
    'Opdracht geven om goed voorbereid naar de kick-off te komen',
    'Afspraak maken pages bij te houden voor voortgangsoverleggen',
  ]},
  { fase: 'Tijdens kick-off met OG', items: [
    'Tussentijdse & eindpresentatie vastleggen',
    'De studenten de inhoudelijke afspraken laten herhalen',
    'Afspraken maken over vorm van contact met opdrachtgever',
  ]},
  { fase: 'Na de kick-off', items: [
    'Bevestiging tussentijdse en eindpresentatie tijdstip + locatie sturen',
    'Dubbel check: staan de check-ins met het groepje in de/hun agenda\'s',
    'Check: bepalen moment tussentijdse presentatie oefenen + feedback',
    'Check: studenten expliciet vragen naar betrokkenheid kerngroepleden tot zover',
  ]},
  { fase: 'Tijdens tussentijdse evaluatie', items: [
    'Expliciet aan kernteam vragen of de richting een go of no go is',
    'Verwachtingen eindproduct uitspreken',
    'Afspraken vastleggen en gezamenlijk vaststellen (o.a. frequentie contact in laatste fase)',
  ]},
  { fase: 'Na tussentijdse evaluatie', items: [
    'Bespreken verwachtingen eindsymposium',
    'Check: bepalen moment eindpresentatie oefenen + feedback',
    'Bespreken hoe en wat ze gaan opleveren + kennis overdragen',
  ]},
  { fase: 'Tijdens de eindpresentatie', items: [
    'Vorm van overdracht van de rapportage en prototype richting opdrachtgever',
    'Afspreken wat we mogen doen met hun eindproducten',
    'Campus Gouda alumninetwerk introduceren',
    'Studenten een bedankje geven namens Campus Gouda',
  ]},
  { fase: 'Na de eindpresentatie', items: [
    'Contact met docent afronden',
    'Uitnodigen studenten mailinglijst alumninetwerk (https://www.campusgouda.nl/alumninetwerk/)',
    'Checken of alle producten compleet zijn opgeleverd',
  ]},
];
const CHECKLIST_TOTAAL = CHECKLIST.reduce((n, f) => n + f.items.length, 0);
CGT.init(CHECKLIST);
// testen met een andere datum: ?vandaag=2026-11-02
(() => { const v = new URLSearchParams(location.search).get('vandaag'); if (v && CGT.geldigeIso(v)) window.CGT_VANDAAG = v; })();

/* ============================================================
   HELPERS
   ============================================================ */
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

// testmodus: ?testmap=<adres>&gebruiker=<naam> — elke testcollega eigen browseropslag
const TEST_PARAMS = new URLSearchParams(location.search);
const TEST_MAP = (['localhost', '127.0.0.1'].includes(location.hostname) && TEST_PARAMS.get('testmap')) || '';
const TEST_GEBRUIKER = TEST_MAP ? (TEST_PARAMS.get('gebruiker') || 'Test') : '';
const LS_VOORVOEGSEL = TEST_MAP ? 'test-' + TEST_GEBRUIKER + ':' : '';
const PEIL_MS = TEST_MAP ? 1500 : 4000;
function loadLS(key, fallback) {
  try {
    const raw = localStorage.getItem(LS_VOORVOEGSEL + key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) { return fallback; }
}
function saveLS(key, val) {
  try { localStorage.setItem(LS_VOORVOEGSEL + key, JSON.stringify(val)); } catch (e) {}
}

function csvEscape(v) {
  const s = (v == null ? '' : String(v)).replace(/"/g, '""');
  return `"${s}"`;
}
function downloadCSV(rows, filename) {
  const csv = rows.map(r => r.map(csvEscape).join(';')).join('\r\n');
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

const STALE_DAGEN = 28; // > 4 weken geen contact = signalering
// Laatste interactiedatum (ISO yyyy-mm-dd) of null
function laatsteInteractie(c) {
  const data = (c.interacties || []).map(i => i.datum).filter(Boolean).sort();
  return data.length ? data[data.length - 1] : null;
}
// ---------- bewaartermijn per contact (AVG) ----------
// Contacten zonder gesprek: de termijn telt vanaf de invoering van deze regel.
const BEWAAR_START = '2026-10-22';
const BEWAAR_SOORTEN = [
  { id: 'netwerk', kort: 'Netwerkcontact', label: 'Netwerkcontact — elke 2 jaar een check', dagen: 730, check: true },
  { id: 'tijdelijk-1j', kort: 'Tijdelijk', label: 'Tijdelijk (bijv. student) — 1 jaar na het laatste contact', dagen: 365 },
  { id: 'tijdelijk-6m', kort: 'Tijdelijk', label: 'Tijdelijk — half jaar na het laatste contact', dagen: 182 },
];
function bewaarSoortAuto(c) { return /student|stagiair|afstudeer/i.test(String((c && c.functie) || '')) ? 'tijdelijk-1j' : 'netwerk'; }
function bewaarSoort(c) { return BEWAAR_SOORTEN.find(x => x.id === ((c && c.bewaren) || bewaarSoortAuto(c))) || BEWAAR_SOORTEN[0]; }
// datum waarop de termijn afloopt (tijdelijk) of een check nodig is (netwerk)
function bewaarDatum(c) {
  const ref = [laatsteInteractie(c), c.bewaarCheck].filter(Boolean).sort().pop() || BEWAAR_START;
  return CGT.addDays(ref, bewaarSoort(c).dagen);
}
const datumMetJaar = iso => iso ? new Date(iso + 'T00:00:00').toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
function bewaarVerlopen(c, vandaag) { return bewaarDatum(c) <= (vandaag || CGT.vandaagISO()); }
function dagenGeleden(isoDatum) {
  if (!isoDatum) return null;
  const d = new Date(isoDatum + 'T00:00:00');
  if (isNaN(d)) return null;
  return Math.floor((Date.now() - d.getTime()) / 86400000);
}
// true als er nog géén of >4 weken geen contact is geweest
function isStale(c) {
  const last = laatsteInteractie(c);
  if (!last) return true;
  const d = dagenGeleden(last);
  return d != null && d > STALE_DAGEN;
}
function openActiesVan(c) {
  return (c.interacties || []).reduce((n, i) => n + (i.acties || []).filter(a => !a.done).length, 0);
}

/* ---------------- Uren-helpers ---------------- */
// Normaliseer een organisatienaam tot een vergelijkbare sleutel:
// kleine letters, spaties en streepjes verwijderd. Alleen intern voor matchen.
function normaliseerOrg(naam) {
  return (naam == null ? '' : String(naam))
    .toLowerCase()
    .replace(/[\s\-]+/g, '')
    .trim();
}
// true als de regel als dubbel is gemarkeerd (telt niet mee in totalen)
// handmatige dubbel-markering (Excel "Check Dubbel" of via formulier)
function isDubbel(r) {
  return String(r && r.dubbel || '').trim().toUpperCase() === 'DUBBEL';
}
// vingerafdruk van een regel (zonder id/handmatige vlag) om exacte herhalingen te herkennen
function urenSignature(r) {
  return [
    normaliseerOrg(r.organisatie), r.thema || '', r.type || '', (r.gemeente || '').trim().toLowerCase(),
    (r.verbondenPersoon || '').trim().toLowerCase(), r.datum || '',
    (r.interneCollega || '').trim().toLowerCase(), (r.beschrijving || '').trim().toLowerCase(),
    r.ondertekenaar || '', ...UREN_CATS.map(c => parseFloat(r[c.key]) || 0),
  ].join('§');
}
// id's van regels die een exacte herhaling zijn van een eerdere regel (eerste blijft origineel)
function duplicaatIds(uren) {
  const seen = new Set(), dups = new Set();
  (uren || []).forEach(r => {
    if (!normaliseerOrg(r.organisatie) && urenTotaal(r) === 0) return; // lege regels overslaan
    const sig = urenSignature(r);
    if (seen.has(sig)) dups.add(r.id); else seen.add(sig);
  });
  return dups;
}
// een regel telt niet mee als hij handmatig DUBBEL is óf automatisch als duplicaat is herkend
function isUitgesloten(r, dups) {
  return isDubbel(r) || (dups && dups.has(r.id));
}
// regeltotaal = som van de vijf urencategorieën (niet uit een aparte kolom)
function urenTotaal(r) {
  return UREN_CATS.reduce((s, c) => s + (parseFloat(r[c.key]) || 0), 0);
}
// Excel-datum (serienummer of tekst) → ISO yyyy-mm-dd, of '' / origineel bij ongeldige tekst
function parseExcelDatum(v) {
  if (v == null || v === '') return '';
  // Excel-serienummer (dagen sinds 1899-12-30)
  if (typeof v === 'number' && isFinite(v)) {
    const ms = Math.round((v - 25569) * 86400 * 1000); // 25569 = dagen tussen 1899-12-30 en 1970-01-01
    const d = new Date(ms);
    return isNaN(d) ? '' : d.toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  // dd-mm-jjjj of dd/mm/jjjj
  let m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (m) {
    const dd = m[1].padStart(2,'0'), mm = m[2].padStart(2,'0');
    return `${m[3]}-${mm}-${dd}`;
  }
  // jjjj-mm-dd al goed
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  // niet-herkenbare tekst: ongewijzigd laten
  return s;
}
// ---------- uren uit gesprekken ----------
// Gesprekken vanaf deze datum tellen automatisch mee; oudere uren staan in de handmatige urenregistratie.
const UREN_UIT_GESPREKKEN_VANAF = '2026-10-22';
const KANS_NAAR_UREN = { 'Innovatietraject': 'urenTrajecten', 'Challenge': 'urenChallenge', 'LLO': 'urenLLO', 'Innovatietafel': 'urenInnovatie' };
function catUitKansen(kansen) { const k = (kansen || []).find(x => KANS_NAAR_UREN[x]); return k ? KANS_NAAR_UREN[k] : 'urenOverig'; }
function gesprekTeltMee(i) { return !!i && ((i.datum || '') >= UREN_UIT_GESPREKKEN_VANAF || String(i.gemaakt || '').slice(0, 10) >= UREN_UIT_GESPREKKEN_VANAF); }
function gesprekUren(i) { return (Number(i.duur) || 0) * Math.max(1, parseInt(i.aantalExtern, 10) || 1); }
const uurTekst = n => String(n).replace('.', ',') + ' uur';
// regels voor de urenverantwoording, berekend uit de gesprekken bij contacten (worden niet apart opgeslagen)
function urenUitGesprekken(contacten) {
  const uit = [];
  (contacten || []).forEach(c => (c.interacties || []).forEach(i => {
    if (!gesprekTeltMee(i)) return;
    const totaal = gesprekUren(i);
    if (!totaal) return;
    const r = Object.assign(leegUur(), {
      id: 'gesprek-' + i.id, bron: 'gesprek', contactId: c.id,
      organisatie: c.organisatie || '', thema: (c.themas || [])[0] || 'Overig', type: c.typeExtern || 'Overig',
      gemeente: (c.orgAdres && c.orgAdres.gemeente) || '', verbondenPersoon: c.naam || '',
      interneCollega: i.aanwezig || '', datum: i.datum || '', ondertekenaar: 'nee', dubbel: 'OK',
      beschrijving: [i.type, i.samenvatting].filter(Boolean).join(': ').slice(0, 200),
    });
    r[i.urenCat || catUitKansen(i.kansen)] = String(totaal);
    uit.push(r);
  }));
  return uit;
}
function leegUur() {
  return {
    id: uid(), organisatie: '', thema: 'Overig', type: 'Werkveld', ondertekenaar: 'nee',
    gemeente: '', verbondenPersoon: '', urenLLO: '', urenTrajecten: '', urenChallenge: '',
    urenInnovatie: '', urenOverig: '', datum: '', interneCollega: '', beschrijving: '', dubbel: 'OK',
  };
}

/* ---------------- Studentengroep-helpers ---------------- */
function leegStudent() {
  return { id: uid(), naam: '', woonplaats: '', mail: '', telefoon: '', priveMail: '', isContact: false };
}
function leegGroep() {
  return {
    id: uid(), groepsnummer: '', trajectId: '', thema: 'Zorg', titel: '', vorm: '',
    onderwijsinstelling: '', opleiding: '', contactCG: '', docent: '', docentMail: '',
    wekelijkseAfspraak: '', kickoff: '', tussenpresentatie: '', eindpresentatie: '', studenten: [],
  };
}
// volgend automatisch groepsnummer voor een thema (Zorg 1.x, Logistiek 2.x, Bodem 3.x)
function nextGroepsnummer(thema, groepen, excludeId) {
  const prefix = GROEP_THEMA_PREFIX[thema];
  if (!prefix) return '';
  let max = 0;
  (groepen || []).forEach(g => {
    if (g.id === excludeId) return;
    // herkent zowel "1.2" als "Groep 1.2" — pakt het major.minor-nummer aan het eind
    const m = String(g.groepsnummer || '').trim().match(/(\d+)\.(\d+)\s*$/);
    if (m && parseInt(m[1], 10) === prefix) max = Math.max(max, parseInt(m[2], 10));
  });
  return `${prefix}.${max + 1}`;
}
// checklist-itemsleutel (stabiel op basis van fase- en itemindex)
const checklistKey = (fi, ii) => `F${fi}I${ii}`;
function checklistVoortgang(state) {
  const st = state || {};
  let done = 0;
  CHECKLIST.forEach((f, fi) => f.items.forEach((_, ii) => { if (st[checklistKey(fi, ii)]) done++; }));
  return { done, total: CHECKLIST_TOTAAL };
}

/* ============================================================
   INITIËLE DATA (uit Excel)
   ============================================================ */
function leegTraject() {
  return {
    id: uid(), thema: 'Zorg', speerpunt: '', titel: '', lead: '', // 'lead' = aantal studenten (label in UI: "Aantal studenten")
    definitief: 'nee', opleidingen: '', contactpersoon: '', interneCollegaId: '', weken: '',
    contactOnderwijsId: '', contactBedrijfId: '', senior: '', junior: '', semesters: [],
    trajectType: 'Nieuw traject', eerderOnderzocht: '', iteratie: '1', bestanden: [], gearchiveerd: false,
    startdatum: '', jaars: '', partners: '', kernwoorden: '',
    studierichting: '', context: '', hoofdvragen: '', status: 'Idee',
  };
}

// Geen startgegevens in de openbare versie: alles komt uit de gedeelde map.
function seedTrajecten() { return []; }

function seedContacten(trajecten) { return []; }

/* ============================================================
   KLEINE UI-COMPONENTEN
   ============================================================ */
// ---------- tegelijk bewerken ----------
// Een formulier toont de stand van het moment van openen. Bij opslaan gaan alleen de velden die jij
// veranderde over de actuele versie heen; wat een collega intussen aan andere velden deed, blijft staan.
const zelfde = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function voegFormulierSamen(origineel, formulier, huidig) {
  if (!huidig || !origineel) return formulier;
  const uit = { ...huidig };
  new Set([...Object.keys(origineel), ...Object.keys(formulier)]).forEach(k => {
    if (!zelfde(origineel[k], formulier[k])) { if (formulier[k] === undefined) delete uit[k]; else uit[k] = formulier[k]; }
  });
  return uit;
}
// lijst (bijv. het team): wat jij toevoegde, verwijderde of aanpaste; de rest blijft zoals het nu is
function voegLijstSamen(origineel, nieuw, huidig) {
  const oId = new Map((origineel || []).map(x => [x.id, x])), nId = new Map((nieuw || []).map(x => [x.id, x]));
  const uit = (huidig || []).filter(x => !(oId.has(x.id) && !nId.has(x.id)))
    .map(x => nId.has(x.id) ? voegFormulierSamen(oId.get(x.id) || x, nId.get(x.id), x) : x);
  (nieuw || []).forEach(x => { if (!oId.has(x.id) && !uit.some(y => y.id === x.id)) uit.push(x); });
  return uit;
}
function AndereWijziging({ origineel, huidig, wat }) {
  if (!origineel || !huidig || zelfde(origineel, huidig)) return null;
  return (
    <div className="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="status">
      Een collega heeft {wat} net aangepast. Geen probleem: bij opslaan worden alleen de velden bijgewerkt die jij verandert. Wat je collega deed, blijft staan.
    </div>
  );
}

function Badge({ children, className = '' }) {
  return <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium border ${className}`}>{children}</span>;
}

// Detailrij voor een gekoppeld contact: naam (link) + contactgegevens + laatst gesproken
function ContactRow({ label, contact, fallback, laatst, onOpen }) {
  return (
    <div className="py-2 border-b border-slate-100 grid grid-cols-3 gap-2 text-sm">
      <div className="text-slate-500 font-medium">{label}</div>
      <div className="col-span-2">
        {contact ? (
          <div>
            <button onClick={() => onOpen(contact.id)} className="text-brand hover:underline text-left font-medium">{contact.naam}{contact.organisatie ? <span className="text-slate-400 font-normal"> · {contact.organisatie}</span> : ''} →</button>
            {(contact.email || contact.telefoon) && (
              <div className="text-xs text-slate-400">
                {contact.email && <a className="hover:underline" href={'mailto:' + contact.email}>{contact.email}</a>}
                {contact.email && contact.telefoon && ' · '}
                {contact.telefoon}
              </div>
            )}
            {laatst && <div className="text-xs text-slate-400">{laatst(contact)}</div>}
          </div>
        ) : (fallback ? <span className="text-slate-600">{fallback} <span className="text-slate-300">(niet gekoppeld)</span></span> : <span className="text-slate-300">—</span>)}
      </div>
    </div>
  );
}

// Contactkeuze met de mogelijkheid direct een nieuw contact aan te maken (zonder naar de contactpagina)
function ContactKiezer({ label, value, onChange, contacten, onCreateContact }) {
  const [nieuw, setNieuw] = useState(false);
  const [n, setN] = useState({ naam: '', organisatie: '', email: '', telefoon: '' });
  const opties = [...contacten].sort((a, b) => (a.naam || '').localeCompare(b.naam || ''));
  const maakAan = () => {
    if (!n.naam.trim() || !onCreateContact) return;
    const id = onCreateContact(n);
    onChange(id);
    setNieuw(false); setN({ naam: '', organisatie: '', email: '', telefoon: '' });
  };
  return (
    <Field label={label}>
      {!nieuw ? (
        <div className="flex gap-2">
          <select className={inputCls} value={value || ''} onChange={e => onChange(e.target.value)}>
            <option value="">— geen / kies contact —</option>
            {opties.map(c => <option key={c.id} value={c.id}>{c.naam}{c.organisatie ? ` · ${c.organisatie}` : ''}</option>)}
          </select>
          {onCreateContact && <button type="button" onClick={() => setNieuw(true)} className="px-2 rounded-lg border border-slate-300 text-sm text-slate-500 hover:bg-slate-50 shrink-0" title="Nieuw contact aanmaken">+ nieuw</button>}
        </div>
      ) : (
        <div className="border border-slate-200 rounded-lg p-2 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <input className="border border-slate-300 rounded px-2 py-1 text-sm" value={n.naam} onChange={e=>setN({...n,naam:e.target.value})} placeholder="naam *" />
            <input className="border border-slate-300 rounded px-2 py-1 text-sm" value={n.organisatie} onChange={e=>setN({...n,organisatie:e.target.value})} placeholder="organisatie" />
            <input className="border border-slate-300 rounded px-2 py-1 text-sm" value={n.email} onChange={e=>setN({...n,email:e.target.value})} placeholder="e-mail" />
            <input className="border border-slate-300 rounded px-2 py-1 text-sm" value={n.telefoon} onChange={e=>setN({...n,telefoon:e.target.value})} placeholder="telefoon" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setNieuw(false)} className="px-3 py-1 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">Annuleren</button>
            <button type="button" onClick={maakAan} disabled={!n.naam.trim()} className="px-3 py-1 rounded-lg bg-brand text-white text-sm hover:bg-branddark disabled:opacity-40">Aanmaken & koppelen</button>
          </div>
        </div>
      )}
    </Field>
  );
}

// Gemeentekeuze: vaste opties + 'Overig' (zelf invoeren). Geeft de inner control terug (zonder Field-wrapper).
function GemeenteKiezer({ value, onChange }) {
  const known = GEMEENTEN.slice(0, -1); // zonder 'Overig'
  const [overig, setOverig] = useState(value !== '' && value != null && !known.includes(value));
  const selVal = overig ? 'Overig' : (known.includes(value) ? value : '');
  return (
    <div className="flex gap-2">
      <select className={inputCls} value={selVal} onChange={e => {
        if (e.target.value === 'Overig') { setOverig(true); onChange(''); }
        else { setOverig(false); onChange(e.target.value); }
      }}>
        <option value="">— kies gemeente —</option>
        {GEMEENTEN.map(g => <option key={g}>{g}</option>)}
      </select>
      {overig && <input className={inputCls} value={value || ''} onChange={e => onChange(e.target.value)} placeholder="gemeente invoeren" />}
    </div>
  );
}

function Field({ label, children, full }) {
  return (
    <label className={`block ${full ? 'sm:col-span-2' : ''}`}>
      <span className="block text-xs font-semibold text-slate-600 mb-1">{label}</span>
      {children}
    </label>
  );
}
const inputCls = "w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40 focus:border-brand";

function Modal({ open, onClose, title, children, wide }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 overflow-y-auto" onClick={onClose}>
      <div className={`bg-white rounded-2xl shadow-xl w-full ${wide ? 'max-w-3xl' : 'max-w-2xl'} my-8`} onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 sticky top-0 bg-white rounded-t-2xl">
          <h2 className="text-lg font-semibold text-ink">{title}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 text-2xl leading-none">&times;</button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

/* ============================================================
   TRAJECT-FORMULIER
   ============================================================ */
function TrajectForm({ initial, contacten = [], onCreateContact, onSave, onCancel }) {
  const [f, setF] = useState({ ...initial, bestanden: (initial.bestanden || []).map(b => ({ ...b })) });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const [linkNaam, setLinkNaam] = useState('');
  const [linkUrl, setLinkUrl] = useState('');

  const addLink = () => {
    const naam = linkNaam.trim() || linkUrl.trim();
    if (!linkUrl.trim()) return;
    setF(p => ({ ...p, bestanden: [...(p.bestanden || []), { id: uid(), naam, url: linkUrl.trim() }] }));
    setLinkNaam(''); setLinkUrl('');
  };
  const delBestand = (id) => setF(p => ({ ...p, bestanden: (p.bestanden || []).filter(b => b.id !== id) }));
  const uploadBestand = (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 3 * 1024 * 1024 && !confirm(`"${file.name}" is ${(file.size/1048576).toFixed(1)} MB. Grote bestanden vullen de lokale opslag snel — beter een link gebruiken. Toch insluiten?`)) return;
    const reader = new FileReader();
    reader.onload = () => setF(p => ({ ...p, bestanden: [...(p.bestanden || []), { id: uid(), naam: file.name, dataUrl: reader.result, size: file.size }] }));
    reader.readAsDataURL(file);
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <Field label="Titel" full>
        <input className={inputCls} value={f.titel} onChange={set('titel')} placeholder="Titel van het traject" />
      </Field>
      <Field label="Thema">
        <select className={inputCls} value={f.thema} onChange={set('thema')}>
          {THEMAS.map(x => <option key={x}>{x}</option>)}
        </select>
      </Field>
      <Field label="Speerpunt">
        <input className={inputCls} value={f.speerpunt} onChange={set('speerpunt')} placeholder="Hoofdcategorie binnen thema" />
      </Field>
      <Field label="Status">
        <select className={inputCls} value={f.status} onChange={set('status')}>
          {STATUSSEN.map(x => <option key={x}>{x}</option>)}
        </select>
      </Field>
      <Field label="Definitief">
        <select className={inputCls} value={f.definitief} onChange={set('definitief')}>
          {DEFINITIEF_OPTS.map(x => <option key={x}>{x}</option>)}
        </select>
      </Field>
      <Field label="Aantal studenten">
        <input className={inputCls} value={f.lead} onChange={set('lead')} placeholder="bijv. 5" />
      </Field>
      <Field label="Aantal weken">
        <input className={inputCls} value={f.weken} onChange={set('weken')} placeholder="bijv. 20 of 7/10" />
      </Field>
      <Field label="Plekken (hoeveel groepen kunnen dit oppakken)">
        <input type="number" min="1" className={inputCls} value={f.plekken || ''} onChange={set('plekken')} placeholder="1" />
      </Field>
      <Field label="Opleiding(en)">
        <input className={inputCls} value={f.opleidingen} onChange={set('opleidingen')} placeholder="bijv. ICT, Projectmanagement" />
      </Field>
      <ContactKiezer label="Contactpersoon onderwijs" value={f.contactOnderwijsId}
        onChange={(id) => setF(p => ({ ...p, contactOnderwijsId: id }))} contacten={contacten} onCreateContact={onCreateContact} />
      <ContactKiezer label="Contactpersoon bedrijf/organisatie" value={f.contactBedrijfId}
        onChange={(id) => setF(p => ({ ...p, contactBedrijfId: id }))} contacten={contacten} onCreateContact={onCreateContact} />
      <Field label="Gekoppelde senior">
        <input className={inputCls} list="cg-senioren" value={f.senior || ''} onChange={set('senior')} placeholder="naam (kies of typ)" />
        <datalist id="cg-senioren">{SENIOREN.map(x => <option key={x} value={x} />)}</datalist>
      </Field>
      <Field label="Gekoppelde junior">
        <input className={inputCls} list="cg-junioren" value={f.junior || ''} onChange={set('junior')} placeholder="naam (kies of typ)" />
        <datalist id="cg-junioren">{JUNIOREN.map(x => <option key={x} value={x} />)}</datalist>
      </Field>
      <Field label="Startdatum">
        <input className={inputCls} value={f.startdatum} onChange={set('startdatum')} placeholder="bijv. september / 31 aug" />
      </Field>
      <Field label="Jaars">
        <input className={inputCls} value={f.jaars} onChange={set('jaars')} placeholder="bijv. 3e / 4e" />
      </Field>
      <Field label="Semester(s) — een traject kan in meerdere semesters vallen" full>
        <div className="flex flex-wrap gap-x-4 gap-y-1 border border-slate-200 rounded-lg p-2">
          {[...new Set([...SEMESTERS, huidigSemesterNaam(), volgendSemesterNaam(), ...(f.semesters || [])])].sort((a, b) => semesterVolgorde(a) - semesterVolgorde(b)).map(sem => {
            const checked = (f.semesters || []).includes(sem);
            return (
              <label key={sem} className="flex items-center gap-1.5 text-sm cursor-pointer">
                <input type="checkbox" checked={checked} className="accent-brand"
                  onChange={() => setF(p => ({ ...p, semesters: checked ? (p.semesters||[]).filter(x=>x!==sem) : [...(p.semesters||[]), sem] }))} />
                {sem}
              </label>
            );
          })}
        </div>
      </Field>
      <Field label="Partnerorganisatie(s)" full>
        <input className={inputCls} value={f.partners} onChange={set('partners')} placeholder="komma-gescheiden" />
      </Field>
      <Field label="Kernwoorden (tags)" full>
        <input className={inputCls} value={f.kernwoorden} onChange={set('kernwoorden')} placeholder="komma-gescheiden" />
      </Field>
      <Field label="Studierichting suggestie" full>
        <input className={inputCls} value={f.studierichting} onChange={set('studierichting')} />
      </Field>
      <Field label="Nieuw of eerder onderzocht?">
        <select className={inputCls} value={f.trajectType || 'Nieuw traject'} onChange={set('trajectType')}>
          {TRAJECT_TYPES.map(x => <option key={x}>{x}</option>)}
        </select>
      </Field>
      <Field label="Iteratie (hoeveelste keer)">
        <input className={inputCls} type="number" min="1" value={f.iteratie || ''} onChange={set('iteratie')} placeholder="bijv. 1" />
      </Field>
      {f.trajectType === 'Eerder onderzocht' && (
        <Field label="Wat is eerder onderzocht?" full>
          <textarea className={inputCls + ' h-20'} value={f.eerderOnderzocht} onChange={set('eerderOnderzocht')} placeholder="Korte samenvatting van eerdere bevindingen / wat al onderzocht is" />
        </Field>
      )}
      <Field label="Context" full>
        <textarea className={inputCls + ' h-24'} value={f.context} onChange={set('context')} />
      </Field>
      <Field label="Hoofdvragen" full>
        <textarea className={inputCls + ' h-24'} value={f.hoofdvragen} onChange={set('hoofdvragen')} />
      </Field>
      <Field label="Gekoppelde bestanden / (eind)producten" full>
        <div className="border border-slate-200 rounded-lg p-2 space-y-2">
          {(f.bestanden || []).length > 0 && (
            <div className="space-y-1">
              {f.bestanden.map(b => (
                <div key={b.id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="truncate">{b.url ? '🔗' : '📎'} {b.naam}{b.size ? <span className="text-slate-400"> ({(b.size/1024).toFixed(0)} kB)</span> : ''}</span>
                  <button type="button" onClick={() => delBestand(b.id)} className="text-slate-400 hover:text-rose-600 shrink-0">verwijderen</button>
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-wrap gap-2 items-end">
            <input className="border border-slate-300 rounded px-2 py-1 text-sm flex-1 min-w-[120px]" value={linkNaam} onChange={e=>setLinkNaam(e.target.value)} placeholder="naam (optioneel)" />
            <input className="border border-slate-300 rounded px-2 py-1 text-sm flex-1 min-w-[160px]" value={linkUrl} onChange={e=>setLinkUrl(e.target.value)} placeholder="https://… (link, bijv. SharePoint/Embrace)" />
            <button type="button" onClick={addLink} className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">+ link</button>
            <label className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm hover:bg-slate-50 cursor-pointer">
              bestand uploaden<input type="file" onChange={uploadBestand} className="hidden" />
            </label>
          </div>
          <p className="text-xs text-slate-400">Tip: gebruik bij voorkeur een link naar grote (eind)producten; geüploade bestanden worden in de lokale opslag bewaard.</p>
        </div>
      </Field>
      <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
        <button onClick={onCancel} className="px-4 py-2 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">Annuleren</button>
        <button onClick={() => onSave(f)} disabled={!f.titel.trim()}
          className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-branddark disabled:opacity-40">
          Opslaan
        </button>
      </div>
    </div>
  );
}

/* ============================================================
   TRAJECT-DETAIL
   ============================================================ */
function tagList(str) {
  return (str || '').split(',').map(s => s.trim()).filter(Boolean);
}

function TrajectDetail({ traject, contacten, groepen = [], onOpenGroep, onToggleArchief, onEdit, onDelete, onBack, onOpenContact, stand, periode = '*', onWijzig, match }) {
  const t = traject;
  const gekoppeld = contacten.filter(c => (c.trajectIds || []).includes(t.id));
  const collega = contacten.find(c => c.id === t.interneCollegaId);
  const contactOnderwijs = contacten.find(c => c.id === t.contactOnderwijsId);
  const contactBedrijf = contacten.find(c => c.id === t.contactBedrijfId);
  const groepenVanTraject = groepen.filter(g => g.trajectId === t.id);
  const laatstGesproken = (c) => { const d = laatsteInteractie(c); return d ? `laatst gesproken: ${d} (${dagenGeleden(d)} dagen geleden)` : 'nog niet gesproken'; };
  const Row = ({ label, value }) => (
    <div className="py-2 border-b border-slate-100 grid grid-cols-3 gap-2 text-sm">
      <div className="text-slate-500 font-medium">{label}</div>
      <div className="col-span-2 text-slate-800">{value || <span className="text-slate-300">—</span>}</div>
    </div>
  );
  return (
    <div>
      <button onClick={onBack} className="text-sm text-brand hover:underline mb-3">&larr; Terug naar overzicht</button>
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <Badge className={THEMA_KLEUR[t.thema]}>{t.thema}</Badge>
            <Badge className={STATUS_KLEUR[t.status]}>{t.status}</Badge>
            {t.definitief === 'ja' && <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">Definitief</Badge>}
            <Badge className={t.trajectType === 'Eerder onderzocht' ? 'bg-regio/10 text-regio border-regio/30' : 'bg-brandlight text-branddark border-brand/30'}>{t.trajectType || 'Nieuw traject'}</Badge>
            {t.iteratie && <Badge className="bg-slate-100 text-slate-600 border-slate-200">Iteratie {t.iteratie}</Badge>}
            {t.gearchiveerd && <Badge className="bg-slate-200 text-slate-600 border-slate-300">📦 Gearchiveerd</Badge>}
          </div>
          <h1 className="text-2xl font-light text-ink">{t.titel}</h1>
          {t.speerpunt && <p className="text-slate-500">{t.speerpunt}</p>}
        </div>
        <div className="flex gap-2 shrink-0">
          <button onClick={() => nieuweEvaluatie({ soort: 'Innovatietraject', trajectId: t.id })} className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-600 text-sm hover:bg-slate-50">+ Evaluatie</button>
          <button onClick={onEdit} className="px-3 py-1.5 rounded-lg bg-brand text-white text-sm hover:bg-branddark">Bewerken</button>
          <button onClick={() => onToggleArchief && onToggleArchief(t.id)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-600 text-sm hover:bg-slate-50">{t.gearchiveerd ? 'Herstellen' : 'Archiveren'}</button>
          <button onClick={onDelete} className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-600 text-sm hover:bg-rose-50">Verwijderen</button>
        </div>
      </div>

      {stand && onWijzig && <UitzetBlok t={t} s={stand} periode={periode} contacten={contacten} onWijzig={onWijzig} match={match} />}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <Row label="Aantal studenten" value={t.lead} />
          <Row label="Aantal weken" value={t.weken} />
          <Row label="Startdatum" value={t.startdatum} />
          <Row label="Jaars" value={t.jaars} />
          <Row label="Opleiding(en)" value={t.opleidingen} />
          <ContactRow label="Contactpersoon onderwijs" contact={contactOnderwijs} fallback={t.contactpersoon} laatst={laatstGesproken} onOpen={onOpenContact} />
          <ContactRow label="Contactpersoon bedrijf/organisatie" contact={contactBedrijf} laatst={laatstGesproken} onOpen={onOpenContact} />
          <Row label="Gekoppelde senior" value={t.senior} />
          <Row label="Gekoppelde junior" value={t.junior} />
          <Row label="Partners" value={t.partners} />
          <Row label="Studierichting" value={t.studierichting} />
          <div className="py-2 border-b border-slate-100 grid grid-cols-3 gap-2 text-sm">
            <div className="text-slate-500 font-medium">Semester(s)</div>
            <div className="col-span-2 flex flex-wrap gap-1">
              {(t.semesters||[]).map((s,i)=><Badge key={i} className="bg-regio/10 text-regio border-regio/30">{s}</Badge>)}
              {(t.semesters||[]).length===0 && <Badge className="bg-amber-50 text-amber-800 border-amber-200">geen semester: staat bij het huidige semester</Badge>}
            </div>
          </div>
          <div className="py-2 grid grid-cols-3 gap-2 text-sm">
            <div className="text-slate-500 font-medium">Kernwoorden</div>
            <div className="col-span-2 flex flex-wrap gap-1">
              {tagList(t.kernwoorden).map((k, i) => <Badge key={i} className="bg-brandlight text-branddark border-brand/20">{k}</Badge>)}
              {tagList(t.kernwoorden).length === 0 && <span className="text-slate-300">—</span>}
            </div>
          </div>
        </div>
        <div className="space-y-4">
          {t.trajectType === 'Eerder onderzocht' && t.eerderOnderzocht && (
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <h3 className="font-semibold text-ink mb-1 text-sm">Eerder onderzocht</h3>
              <p className="text-sm text-slate-600 whitespace-pre-wrap">{t.eerderOnderzocht}</p>
            </div>
          )}
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <h3 className="font-semibold text-ink mb-1 text-sm">Context</h3>
            <p className="text-sm text-slate-600 whitespace-pre-wrap">{t.context || <span className="text-slate-300">Nog niet ingevuld</span>}</p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <h3 className="font-semibold text-ink mb-1 text-sm">Hoofdvragen</h3>
            <p className="text-sm text-slate-600 whitespace-pre-wrap">{t.hoofdvragen || <span className="text-slate-300">Nog niet ingevuld</span>}</p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <h3 className="font-semibold text-ink mb-2 text-sm">Gekoppelde contacten</h3>
            {gekoppeld.length === 0 && <p className="text-sm text-slate-300">Geen contacten gekoppeld</p>}
            <div className="space-y-1">
              {gekoppeld.map(c => (
                <button key={c.id} onClick={() => onOpenContact(c.id)}
                  className="block text-left text-sm text-brand hover:underline">
                  {c.naam} <span className="text-slate-400">· {c.organisatie}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <h3 className="font-semibold text-ink mb-2 text-sm">Studentengroep(en)</h3>
            {groepenVanTraject.length === 0 && <p className="text-sm text-slate-300">Geen groep gekoppeld</p>}
            <div className="space-y-1">
              {groepenVanTraject.map(g => (
                <button key={g.id} onClick={() => onOpenGroep && onOpenGroep(g.id)}
                  className="block text-left text-sm text-brand hover:underline">
                  {g.groepsnummer} <span className="text-slate-400">· {g.onderwijsinstelling || '—'} · {(g.studenten||[]).length} studenten</span>
                </button>
              ))}
            </div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <h3 className="font-semibold text-ink mb-2 text-sm">Bestanden / (eind)producten</h3>
            {(t.bestanden || []).length === 0 && <p className="text-sm text-slate-300">Geen bestanden gekoppeld</p>}
            <div className="space-y-1">
              {(t.bestanden || []).map(b => (
                <a key={b.id} href={b.url || b.dataUrl} target="_blank" rel="noopener" download={b.dataUrl ? b.naam : undefined}
                  className="block text-sm text-brand hover:underline truncate">
                  {b.url ? '🔗' : '📎'} {b.naam}
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   TRAJECTEN-TAB
   ============================================================ */
function TrajectenTab({ periode = '*', mijn = '', targets = {}, setTargets, trajecten, setTrajecten, contacten, groepen = [], onCreateContact, onOpenContact, onOpenGroep, externalDetail, clearExternal }) {
  const [view, setView] = useState('lijst'); // lijst | kanban
  const [detailId, setDetailId] = useState(null);
  const [dragId, setDragId] = useState(null);       // traject dat gesleept wordt
  const [dragOverCol, setDragOverCol] = useState(null);
  const [wervingOpen, setWervingOpen] = useState(false);
  const [wervingSel, setWervingSel] = useState([]);   // geselecteerde traject-ids
  const [wervingPartner, setWervingPartner] = useState('');
  const [wervingIntro, setWervingIntro] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [importSemester, setImportSemester] = useState('');
  const [importParsed, setImportParsed] = useState(null); // {trajecten:[...], bestand:'...'}
  const importFileRef = React.useRef(null);

  // open een traject-detail dat vanuit een contact is aangeroepen
  useEffect(() => {
    if (externalDetail) { setDetailId(externalDetail); clearExternal && clearExternal(); }
  }, [externalDetail]);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [zoek, setZoek] = useState('');
  const [fThema, setFThema] = useState('');
  const [fOpleiding, setFOpleiding] = useState('');
  const [fContact, setFContact] = useState('');
  const [fCollega, setFCollega] = useState('');
  const [fDefinitief, setFDefinitief] = useState('');
  const [fStatus, setFStatus] = useState('');
  const [fArchief, setFArchief] = useState('actief'); // actief | gearchiveerd | alle
  const [fVergeef, setFVergeef] = useState(''); // stand uit VERGEEF_STANDEN, of 'uitgezet'
  const [wervingUitzetten, setWervingUitzetten] = useState(true);

  const contactById = useMemo(() => Object.fromEntries(contacten.map(c => [c.id, c])), [contacten]);
  const naamVan = (id) => (contactById[id] || {}).naam || '';
  // namen die bij een traject horen (onderwijs + bedrijf + legacy), voor filter & lijst
  const trajectContactNamen = (t) => [naamVan(t.contactOnderwijsId), naamVan(t.contactBedrijfId), t.contactpersoon].filter(Boolean);
  const contactNaam = (t) => naamVan(t.contactOnderwijsId) || t.contactpersoon || naamVan(t.contactBedrijfId) || '';

  const opleidingen = useMemo(() => {
    const set = new Set();
    trajecten.forEach(t => tagList(t.opleidingen).forEach(o => set.add(o)));
    return [...set].sort();
  }, [trajecten]);
  const collegasTraject = useMemo(() => losseNamen(trajecten.flatMap(t => [t.senior, t.junior]).filter(Boolean), TEAM_NAMEN), [trajecten]);
  const contactpersonen = useMemo(() => {
    const set = new Set();
    trajecten.forEach(t => trajectContactNamen(t).forEach(n => naamLijst(n).forEach(x => set.add(x))));
    return losseNamen([...set]);
  }, [trajecten, contactById]);

  // ook "van mij": trajecten waar ik bij een studentengroep senior of junior ben
  const mijnTrajectIds = useMemo(() => new Set(mijn ? groepen.filter(g => g.trajectId && groepVanMij(g, mijn)).map(g => g.trajectId) : []), [groepen, mijn]);
  const gekoppeldPerTraject = useMemo(() => gekoppeldPerTrajectVan(groepen, periode), [groepen, periode]);
  const standen = useMemo(() => new Map(trajecten.map(t => [t.id, vergeefStand(t, gekoppeldPerTraject.get(t.id) || 0, periode)])), [trajecten, gekoppeldPerTraject, periode]);
  const match = useMemo(() => matchTelling(trajecten, standen, periode, targets), [trajecten, standen, periode, targets]);
  function wijzigStreef() {
    const v = prompt(`Streefgetal gematchte trajecten voor ${periode}:`, String(match.streef));
    if (v == null) return;
    const n = parseInt(v, 10);
    if (!(n > 0)) { alert('Vul een getal groter dan 0 in.'); return; }
    setTargets && setTargets(prev => ({ ...prev, matchStreef: { ...((prev || {}).matchStreef || {}), [periode]: String(n) } }));
  }
  const voorVergeef = useMemo(() => {
    const q = zoek.trim().toLowerCase();
    return trajecten.filter(t => {
      if (fArchief === 'actief' && t.gearchiveerd) return false;
      if (fArchief === 'gearchiveerd' && !t.gearchiveerd) return false;
      if (fThema && t.thema !== fThema) return false;
      if (fStatus && t.status !== fStatus) return false;
      if (fDefinitief && t.definitief !== fDefinitief) return false;
      if (fContact && !trajectContactNamen(t).some(n => heeftNaam(n, fContact))) return false;
      if (fCollega && !heeftNaam(t.senior, fCollega) && !heeftNaam(t.junior, fCollega)) return false;
      if (fOpleiding && !tagList(t.opleidingen).includes(fOpleiding)) return false;
      if (!trajectInPeriode(t, periode)) return false;
      if (mijn && !trajectVanMij(t, mijn) && !mijnTrajectIds.has(t.id)) return false;
      if (q) {
        const blob = Object.values(t).join(' ').toLowerCase();
        if (!blob.includes(q)) return false;
      }
      return true;
    });
  }, [trajecten, zoek, fThema, fOpleiding, fContact, fCollega, fDefinitief, fStatus, periode, fArchief, contactById, mijn, mijnTrajectIds]);
  const filtered = useMemo(() => !fVergeef ? voorVergeef
    : voorVergeef.filter(t => fVergeef === 'uitgezet' ? standen.get(t.id).stand !== 'niet' : standen.get(t.id).stand === fVergeef), [voorVergeef, fVergeef, standen]);
  function markeerUitgezet(ids) {
    if (!ids.length) return;
    if (!confirm(`${ids.length} traject(en) op "uitgezet" zetten met de datum van vandaag?`)) return;
    const set = new Set(ids), vandaag = CGT.vandaagISO();
    setTrajecten(prev => prev.map(t => set.has(t.id) && !t.uitgezetOp ? { ...t, uitgezetOp: vandaag } : t));
  }

  const detail = trajecten.find(t => t.id === detailId);

  function saveTraject(f) {
    setTrajecten(prev => {
      const exists = prev.some(t => t.id === f.id);
      return exists ? prev.map(t => t.id === f.id ? voegFormulierSamen(editing, f, t) : t) : [...prev, f];
    });
    setFormOpen(false); setEditing(null);
    setDetailId(f.id);
  }
  function delTraject(id) {
    if (!confirm('Dit traject verwijderen?')) return;
    setTrajecten(prev => prev.filter(t => t.id !== id));
    setDetailId(null);
  }
  function moveTraject(id, status) {
    setTrajecten(prev => prev.map(t => t.id === id ? { ...t, status } : t));
  }
  function toggleArchief(id) {
    setTrajecten(prev => prev.map(t => t.id === id ? { ...t, gearchiveerd: !t.gearchiveerd } : t));
  }
  function exportCSV() {
    const naamVan = (id) => { const c = contacten.find(x => x.id === id); return c ? c.naam : ''; };
    // header + getter in één lijst → kolommen kunnen niet uit de pas lopen
    const columns = [
      ['Titel',          t => t.titel],
      ['Thema',          t => t.thema],
      ['Speerpunt',      t => t.speerpunt],
      ['Aantal studenten', t => t.lead],
      ['Definitief',     t => t.definitief],
      ['Status',         t => t.status],
      ['Opleidingen',    t => t.opleidingen],
      ['Contactpersoon onderwijs', t => naamVan(t.contactOnderwijsId) || t.contactpersoon || ''],
      ['Contactpersoon bedrijf/organisatie', t => naamVan(t.contactBedrijfId)],
      ['Gekoppelde senior', t => t.senior || ''],
      ['Gekoppelde junior', t => t.junior || ''],
      ['Semesters',      t => (t.semesters || []).join(', ')],
      ['Weken',          t => t.weken],
      ['Startdatum',     t => t.startdatum],
      ['Jaars',          t => t.jaars],
      ['Partners',       t => t.partners],
      ['Kernwoorden',    t => t.kernwoorden],
      ['Studierichting', t => t.studierichting],
    ];
    const rows = [columns.map(c => c[0]), ...filtered.map(t => columns.map(c => c[1](t)))];
    downloadCSV(rows, 'campus-gouda-trajecten.csv');
  }
  function resetFilters() {
    setZoek(''); setFThema(''); setFOpleiding(''); setFContact(''); setFCollega(''); setFDefinitief(''); setFStatus(''); setFArchief('actief'); setFVergeef('');
  }

  // Werving-uitdraai openen: standaard alle nu-gefilterde trajecten geselecteerd
  function openWerving() {
    setWervingSel(filtered.map(t => t.id));
    setWervingOpen(true);
  }
  function genereerWerving() {
    const gekozen = trajecten.filter(t => wervingSel.includes(t.id));
    if (!gekozen.length) { alert('Selecteer minimaal één traject.'); return; }
    if (wervingUitzetten) { const vandaag = CGT.vandaagISO(); setTrajecten(prev => prev.map(t => wervingSel.includes(t.id) && !t.uitgezetOp ? { ...t, uitgezetOp: vandaag } : t)); }
    const esc = (s) => String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    const nl = (s) => esc(s).replace(/\n/g,'<br>');
    const datum = new Date().toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' });
    const kaarten = gekozen.map(t => {
      const hex = THEMA_HEX[t.thema] || '#7DC3A2';
      const tags = tagList(t.kernwoorden).map(k => `<span class="tag">${esc(k)}</span>`).join('');
      const meta = [
        t.weken && `${esc(t.weken)} weken`,
        t.opleidingen && `Opleiding: ${esc(t.opleidingen)}`,
        t.lead && `${esc(t.lead)} studenten`,
        t.jaars && `${esc(t.jaars)} jaars`,
      ].filter(Boolean).join(' &nbsp;·&nbsp; ');
      const iter = `${esc(t.trajectType || 'Nieuw traject')}${t.iteratie ? ` · iteratie ${esc(t.iteratie)}` : ''}`;
      return `
        <div class="kaart">
          <div class="kaart-head" style="border-color:${hex}">
            <span class="thema" style="background:${hex}33;border-color:${hex}">${esc(t.thema)}</span>
            <span class="iter">${iter}</span>
          </div>
          <h2>${esc(t.titel)}</h2>
          ${t.speerpunt ? `<div class="speer">${esc(t.speerpunt)}</div>` : ''}
          ${meta ? `<div class="meta">${meta}</div>` : ''}
          ${t.context ? `<h3>Context</h3><p>${nl(t.context)}</p>` : ''}
          ${t.hoofdvragen ? `<h3>Hoofdvragen</h3><p>${nl(t.hoofdvragen)}</p>` : ''}
          ${t.trajectType === 'Eerder onderzocht' && t.eerderOnderzocht ? `<h3>Eerder onderzocht</h3><p>${nl(t.eerderOnderzocht)}</p>` : ''}
          ${tags ? `<div class="tags">${tags}</div>` : ''}
        </div>`;
    }).join('');
    const html = `<!DOCTYPE html><html lang="nl"><head><meta charset="utf-8">
      <title>Campus Gouda — Innovatietrajecten</title>
      <style>
        @import url('${new URL('fonts/manrope.css', location.href).href}');
        * { box-sizing: border-box; }
        body { font-family: Manrope, Arial, sans-serif; color: #0E3A5C; margin: 0; padding: 32px; background: #fff; }
        .top { display:flex; align-items:center; gap:14px; border-bottom:3px solid #1A7754; padding-bottom:14px; margin-bottom:18px; }
        .logo { height:44px; width:44px; border-radius:8px; background:#CAE5E0; color:#0E3A5C; display:flex; align-items:center; justify-content:center; font-weight:700; }
        .top h1 { font-size:20px; margin:0; font-weight:700; }
        .top .sub { font-size:12px; color:#306095; }
        .intro { font-size:14px; line-height:1.5; margin-bottom:20px; white-space:pre-wrap; }
        .kaart { border:1px solid #e2e8f0; border-radius:12px; padding:16px 18px; margin-bottom:16px; page-break-inside:avoid; }
        .kaart-head { display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px; }
        .thema { font-size:11px; font-weight:600; padding:2px 10px; border-radius:999px; border:1px solid; }
        .iter { font-size:11px; color:#64748b; }
        .kaart h2 { font-size:17px; margin:2px 0 2px; font-weight:600; }
        .speer { font-size:12px; color:#306095; margin-bottom:6px; }
        .meta { font-size:12px; color:#475569; margin-bottom:8px; }
        .kaart h3 { font-size:12px; text-transform:uppercase; letter-spacing:.04em; color:#1A7754; margin:10px 0 2px; }
        .kaart p { font-size:13px; line-height:1.5; margin:0 0 4px; }
        .tags { margin-top:8px; }
        .tag { display:inline-block; font-size:11px; background:#CAE5E0; color:#0A5256; border-radius:999px; padding:2px 9px; margin:0 4px 4px 0; }
        .foot { margin-top:18px; font-size:11px; color:#94a3b8; border-top:1px solid #e2e8f0; padding-top:10px; }
        .printbtn { position:fixed; top:16px; right:16px; background:#1A7754; color:#fff; border:none; border-radius:8px; padding:8px 14px; font:inherit; font-size:13px; cursor:pointer; }
        @media print { .printbtn { display:none; } body { padding:0; } }
      </style></head><body>
      <button class="printbtn" onclick="window.print()">Afdrukken / opslaan als PDF</button>
      <div class="top">
        <div class="logo">CG</div>
        <div><h1>Campus Gouda · Innovatietrajecten</h1>
        <div class="sub">Voorstel voor samenwerking${wervingPartner ? ' — ' + esc(wervingPartner) : ''} · ${datum}</div></div>
      </div>
      ${wervingIntro ? `<div class="intro">${nl(wervingIntro)}</div>` : ''}
      ${kaarten}
      <div class="foot">Campus Gouda · ${gekozen.length} traject(en) · ${datum}</div>
      </body></html>`;
    const w = window.open('', '_blank');
    if (!w) { alert('Pop-up geblokkeerd — sta pop-ups toe om de uitdraai te openen.'); return; }
    w.document.open(); w.document.write(html); w.document.close();
    setWervingOpen(false);
  }
  const toggleWerving = (id) => setWervingSel(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);

  // --- Trajecten importeren uit Excel (Leads-/Overzicht-bestanden) ---
  function parseTrajectenExcel(buf, semester) {
    const wb = window.XLSX.read(buf, { type: 'binary' });
    const sval = (v) => (v == null ? '' : String(v)).trim();
    const join = (a, b) => { const set = new Set([...(a ? a.split(',').map(s=>s.trim()) : []), ...(b ? [b.trim()] : [])].filter(Boolean)); return [...set].join(', '); };
    const out = [];
    let studentenOverzicht = false;
    // kop van de titelkolom: "Titel", of "Traject"/"Trajecten" zoals in de overzichten van Campus Gouda
    const isTitelKop = (v) => /^(titel|traject|trajecten)$/.test(sval(v).toLowerCase());
    wb.SheetNames.forEach(sheetNaam => {
      const thema = THEMAS.find(t => t.toLowerCase() === sheetNaam.trim().toLowerCase()) || '';
      const ws = wb.Sheets[sheetNaam];
      const matrix = window.XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true });
      // headerrij = eerste rij met een cel "Titel", "Traject" of "Trajecten"
      let hi = matrix.findIndex(r => r.some(isTitelKop));
      if (hi < 0) return;
      const heads = matrix[hi].map(c => sval(c).toLowerCase());
      // een blad met studentnamen is een studentenoverzicht: dat hoort bij Studentengroepen, niet hier
      if (heads.some(h => /\b(naam|namen|student)/.test(h))) { studentenOverzicht = true; return; }
      const col = (...pats) => heads.findIndex(h => pats.some(p => h.includes(p)));
      const cSpeer = (() => { const i = col('speerpunt'); return i >= 0 ? i : col('thema'); })();
      const cTitel = (() => { const i = heads.findIndex(h => h === 'titel'); return i >= 0 ? i : heads.findIndex(h => isTitelKop(h)); })(), cLead = col('lead'), cDef = col('defin'), cOpl = col('opleiding'),
            cCon = col('contact'), cWeek = col('weeks', 'weken'), cStart = col('startdatum'), cJaars = col('jaars'),
            cCtx = (() => { let i = col('context'); if (i<0) i = col('wat is de vraag','de vraag'); if (i<0) i = col('omschrijving'); return i; })(),
            cHoofd = (() => { let i = col('hoofdvragen'); if (i<0) i = col('deelvragen'); if (i<0) i = col('onderwerp'); return i; })(),
            cPart = col('partner'), cKern = col('kernwoord'), cStudie = (() => { let i = col('studieri'); if (i<0) i = col('suggestie'); return i; })();
      const g = (r, i) => i >= 0 ? sval(r[i]) : '';
      const defMap = (v) => { const s = v.toLowerCase(); if (/\b(ja|definitief|wel)\b/.test(s)) return 'ja'; if (s.includes('niet') || s.includes('nee')) return 'nee'; return v ? 'in behandeling' : 'nee'; };
      let speer = '', last = null;
      matrix.slice(hi + 1).forEach(r => {
        if (!r.some(c => sval(c) !== '')) return;
        const sp = g(r, cSpeer); if (sp) speer = sp;
        const titel = g(r, cTitel);
        const opl = g(r, cOpl), con = g(r, cCon);
        if (titel) {
          last = { ...leegTraject(), thema: thema || 'Zorg', speerpunt: speer, titel,
            lead: g(r, cLead), definitief: defMap(g(r, cDef)), opleidingen: opl, contactpersoon: con,
            weken: g(r, cWeek), startdatum: g(r, cStart), jaars: g(r, cJaars),
            context: g(r, cCtx), hoofdvragen: g(r, cHoofd), partners: g(r, cPart),
            kernwoorden: g(r, cKern), studierichting: g(r, cStudie),
            semesters: semester ? [semester] : [], status: 'Idee' };
          out.push(last);
        } else if (last && (opl || con)) {
          // vervolgrij: extra opleiding/contactpersoon voor het traject erboven
          last.opleidingen = join(last.opleidingen, opl);
          last.contactpersoon = join(last.contactpersoon, con);
        }
      });
    });
    out.studentenOverzicht = studentenOverzicht;
    return out;
  }
  function onImportFileChosen(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (!window.XLSX) { alert('Excel-bibliotheek nog niet geladen.'); return; }
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = parseTrajectenExcel(ev.target.result, importSemester);
        if (!parsed.length) {
          alert(parsed.studentenOverzicht
            ? 'Dit lijkt een studentenoverzicht (met namen van studenten). Importeer het bij het tabblad Studentengroepen → Excel-import.'
            : 'Geen trajecten herkend. Controleer of er een kolom "Titel", "Traject" of "Trajecten" is.');
          return;
        }
        setImportParsed({ trajecten: parsed, bestand: file.name });
      } catch (err) { alert('Kon het Excel-bestand niet inlezen: ' + err.message); }
    };
    reader.readAsBinaryString(file);
  }
  // velden die bij samenvoegen worden aangevuld als ze in het bestaande traject leeg zijn
  const MERGE_VELDEN = ['speerpunt','lead','definitief','opleidingen','contactpersoon','weken','startdatum','jaars','context','hoofdvragen','partners','kernwoorden','studierichting'];
  function mergeTraject(bestaand, imp) {
    const out = { ...bestaand };
    MERGE_VELDEN.forEach(k => { if ((!out[k] || out[k] === '') && imp[k]) out[k] = imp[k]; });
    out.semesters = [...new Set([...(out.semesters || []), ...(imp.semesters || [])])];
    // staat het traject weer op de planning voor een semester? dan uit het archief halen
    if (out.gearchiveerd && (imp.semesters || []).length) out.gearchiveerd = false;
    return out;
  }
  function bevestigImport(vervang) {
    if (!importParsed) return;
    const imp = importParsed.trajecten;
    let nieuw = 0, samengevoegd = 0;
    if (vervang) {
      setTrajecten(imp);
    } else {
      setTrajecten(prev => {
        const result = [...prev];
        const idxByKey = new Map(prev.map((t, i) => [normaliseerOrg(t.titel), i]));
        imp.forEach(it => {
          const key = normaliseerOrg(it.titel);
          if (idxByKey.has(key)) { const i = idxByKey.get(key); result[i] = mergeTraject(result[i], it); samengevoegd++; }
          else { idxByKey.set(key, result.length); result.push(it); nieuw++; }
        });
        return result;
      });
    }
    setImportParsed(null); setImportOpen(false);
    alert(vervang ? `${imp.length} traject(en) geïmporteerd (vervangen).` : `${nieuw} nieuw, ${samengevoegd} samengevoegd op titel.`);
  }

  if (detail) {
    return (
      <div>
        <TrajectDetail
          traject={detail} contacten={contacten} groepen={groepen}
          stand={standen.get(detail.id)} periode={periode} match={match}
          onWijzig={(fn) => setTrajecten(prev => prev.map(t => t.id === detail.id ? fn(t) : t))}
          onOpenGroep={onOpenGroep} onToggleArchief={toggleArchief}
          onBack={() => setDetailId(null)}
          onEdit={() => { setEditing(detail); setFormOpen(true); }}
          onDelete={() => delTraject(detail.id)}
          onOpenContact={(cid) => onOpenContact(cid)}
        />
        <Modal open={formOpen} onClose={() => { setFormOpen(false); setEditing(null); }} title="Traject bewerken" wide>
          <AndereWijziging origineel={editing} huidig={editing && trajecten.find(t => t.id === editing.id)} wat="dit traject" />
          <TrajectForm initial={editing || leegTraject()} contacten={contacten} onCreateContact={onCreateContact} onSave={saveTraject} onCancel={() => { setFormOpen(false); setEditing(null); }} />
        </Modal>
      </div>
    );
  }

  return (
    <div>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="flex rounded-lg border border-slate-300 overflow-hidden">
          <button onClick={() => setView('lijst')} className={`px-3 py-1.5 text-sm ${view==='lijst'?'bg-brand text-white':'bg-white text-slate-600 hover:bg-slate-50'}`}>Lijst</button>
          <button onClick={() => setView('kanban')} className={`px-3 py-1.5 text-sm ${view==='kanban'?'bg-brand text-white':'bg-white text-slate-600 hover:bg-slate-50'}`}>Kanban</button>
        </div>
        <input value={zoek} onChange={e => setZoek(e.target.value)} placeholder="Zoek in alle velden…"
          className="flex-1 min-w-[180px] border border-slate-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40" />
        <button onClick={exportCSV} className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">CSV-export</button>
        <button onClick={() => { setImportParsed(null); setImportOpen(true); }} className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm hover:bg-slate-50" title="Importeer trajecten uit een Excel-bestand (Leads/Overzicht)">Excel-import</button>
        <button onClick={openWerving} className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm hover:bg-slate-50" title="Maak een partner-uitdraai van geselecteerde trajecten">Werving-uitdraai</button>
        <button onClick={() => { setEditing({ ...leegTraject(), semesters: allePeriodes(periode) ? [] : [periode] }); setFormOpen(true); }}
          className="px-3 py-1.5 rounded-lg bg-brand text-white text-sm font-medium hover:bg-branddark">+ Nieuw traject</button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 mb-4 items-center">
        <select value={fArchief} onChange={e=>setFArchief(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm" title="Toon actieve of gearchiveerde trajecten">
          <option value="actief">Actief</option>
          <option value="gearchiveerd">Gearchiveerd</option>
          <option value="alle">Alle (incl. archief)</option>
        </select>
        <select value={fThema} onChange={e=>setFThema(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm">
          <option value="">Alle thema's</option>{THEMAS.map(x=><option key={x}>{x}</option>)}
        </select>
        <select value={fStatus} onChange={e=>setFStatus(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm">
          <option value="">Alle statussen</option>{STATUSSEN.map(x=><option key={x}>{x}</option>)}
        </select>
        <select value={fOpleiding} onChange={e=>setFOpleiding(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm">
          <option value="">Alle opleidingen</option>{opleidingen.map(x=><option key={x}>{x}</option>)}
        </select>
        <select value={fContact} onChange={e=>setFContact(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm">
          <option value="">Alle contactpersonen</option>{contactpersonen.map(x=><option key={x}>{x}</option>)}
        </select>
        <select value={fCollega} onChange={e=>setFCollega(e.target.value)} aria-label="Collega (senior of junior)" className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm">
          <option value="">Alle collega's (senior/junior)</option>{collegasTraject.map(x=><option key={x}>{x}</option>)}
        </select>
        <select value={fDefinitief} onChange={e=>setFDefinitief(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm">
          <option value="">Definitief: alle</option>{DEFINITIEF_OPTS.map(x=><option key={x}>{x}</option>)}
        </select>
        <select value={fVergeef} onChange={e=>setFVergeef(e.target.value)} aria-label="Vergeven" className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm">
          <option value="">Vergeven: alle</option><option value="uitgezet">Alles wat is uitgezet</option>{VERGEEF_STANDEN.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}
        </select>
        <button onClick={resetFilters} className="text-sm text-slate-500 hover:text-slate-700 underline">Wissen</button>
        <span className="text-sm text-slate-400 ml-auto">{filtered.length} van {trajecten.length}</span>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_17rem] gap-4 items-start">
      <div className="min-w-0 order-2 xl:order-1">
      {view === 'lijst' ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-left">
              <tr>
                <th className="px-3 py-2 font-semibold">Titel</th>
                <th className="px-3 py-2 font-semibold">Thema</th>
                <th className="px-3 py-2 font-semibold">Status</th>
                <th className="px-3 py-2 font-semibold">Vergeven</th>
                <th className="px-3 py-2 font-semibold">Studenten</th>
                <th className="px-3 py-2 font-semibold">Opleiding</th>
                <th className="px-3 py-2 font-semibold">Contact</th>
                <th className="px-3 py-2 font-semibold">Weken</th>
                <th className="px-3 py-2 font-semibold">Partner</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(t => (
                <tr key={t.id} onClick={() => setDetailId(t.id)} className="border-t border-slate-100 hover:bg-brandlight/50 cursor-pointer">
                  <td className="px-3 py-2 font-medium text-slate-800">{t.titel}</td>
                  <td className="px-3 py-2"><Badge className={THEMA_KLEUR[t.thema]}>{t.thema}</Badge></td>
                  <td className="px-3 py-2"><Badge className={STATUS_KLEUR[t.status]}>{t.status}</Badge></td>
                  <td className="px-3 py-2"><VergeefBadge s={standen.get(t.id)} klein /></td>
                  <td className="px-3 py-2">{t.lead || '—'}</td>
                  <td className="px-3 py-2 text-slate-600">{t.opleidingen || '—'}</td>
                  <td className="px-3 py-2 text-slate-600">{contactNaam(t) || '—'}</td>
                  <td className="px-3 py-2 text-slate-600">{t.weken || '—'}</td>
                  <td className="px-3 py-2 text-slate-600">{t.partners || '—'}</td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan="9" className="px-3 py-8 text-center text-slate-400">Geen trajecten gevonden.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-4">
          {STATUSSEN.map(st => {
            const items = filtered.filter(t => t.status === st);
            return (
              <div key={st}
                onDragOver={e => { e.preventDefault(); if (dragOverCol !== st) setDragOverCol(st); }}
                onDragLeave={() => setDragOverCol(c => c === st ? null : c)}
                onDrop={e => { e.preventDefault(); if (dragId) moveTraject(dragId, st); setDragId(null); setDragOverCol(null); }}
                className={`rounded-xl p-2 w-72 shrink-0 transition-colors ${dragOverCol===st ? 'bg-brandlight ring-2 ring-brand/40' : 'bg-slate-100'}`}>
                <div className="flex items-center justify-between px-2 py-1 mb-2">
                  <span className="font-semibold text-sm text-slate-700">{st}</span>
                  <span className="text-xs text-slate-400">{items.length}</span>
                </div>
                <div className="space-y-2 min-h-[2rem]">
                  {items.map(t => (
                    <div key={t.id} draggable
                      onDragStart={e => { setDragId(t.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', t.id); }}
                      onDragEnd={() => { setDragId(null); setDragOverCol(null); }}
                      onClick={() => setDetailId(t.id)}
                      className={`bg-white rounded-lg border border-slate-200 p-3 cursor-move hover:shadow-sm ${dragId===t.id ? 'opacity-40' : ''}`}>
                      <div className="flex items-center gap-1 mb-1 flex-wrap">
                        <Badge className={THEMA_KLEUR[t.thema]}>{t.thema}</Badge>
                        {t.lead && <Badge className="bg-slate-100 text-slate-600 border-slate-200">{t.lead} studenten</Badge>}
                      </div>
                      <div className="font-medium text-sm text-slate-800">{t.titel}</div>
                      <div className="mt-1"><VergeefBadge s={standen.get(t.id)} klein /></div>
                      <div className="text-xs text-slate-500 mt-1">{t.partners}</div>
                      {contactNaam(t) && <div className="text-xs text-slate-400 mt-1">{contactNaam(t)}</div>}
                    </div>
                  ))}
                  {items.length === 0 && <div className="text-xs text-slate-300 px-2 py-3">Sleep hierheen…</div>}
                </div>
              </div>
            );
          })}
        </div>
      )}
      </div>
      <div className="order-1 xl:order-2">
        <UitzetOverzicht lijst={voorVergeef} standen={standen} periode={periode} filter={fVergeef} zetFilter={setFVergeef}
          onOpen={(id) => setDetailId(id)} onMarkeerUitgezet={markeerUitgezet} match={match} onWijzigStreef={wijzigStreef} />
      </div>
      </div>

      <Modal open={formOpen} onClose={() => { setFormOpen(false); setEditing(null); }}
        title={editing && trajecten.some(t=>t.id===editing.id) ? 'Traject bewerken' : 'Nieuw traject'} wide>
        <AndereWijziging origineel={editing} huidig={editing && trajecten.find(t => t.id === editing.id)} wat="dit traject" />
          <TrajectForm initial={editing || leegTraject()} contacten={contacten} onCreateContact={onCreateContact} onSave={saveTraject} onCancel={() => { setFormOpen(false); setEditing(null); }} />
      </Modal>

      <Modal open={wervingOpen} onClose={() => setWervingOpen(false)} title="Werving-uitdraai genereren" wide>
        <div className="space-y-4">
          <p className="text-sm text-slate-500">Selecteer de trajecten die je naar een partner wilt sturen. Er wordt een nette, printbare uitdraai geopend (afdrukken of opslaan als PDF).</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Partner (optioneel)"><input className={inputCls} value={wervingPartner} onChange={e=>setWervingPartner(e.target.value)} placeholder="naam partnerorganisatie" /></Field>
            <div className="flex items-end gap-2 text-sm">
              <button onClick={()=>setWervingSel(filtered.map(t=>t.id))} className="px-3 py-2 rounded-lg border border-slate-300 hover:bg-slate-50">Alles (huidige filter)</button>
              <button onClick={()=>setWervingSel([])} className="px-3 py-2 rounded-lg border border-slate-300 hover:bg-slate-50">Niets</button>
            </div>
          </div>
          <Field label="Inleidende tekst (optioneel)"><textarea className={inputCls + ' h-20'} value={wervingIntro} onChange={e=>setWervingIntro(e.target.value)} placeholder="Korte introductie boven aan de uitdraai…" /></Field>
          <div className="border border-slate-200 rounded-lg p-2 max-h-72 overflow-y-auto space-y-1">
            {trajecten.map(t => (
              <label key={t.id} className="flex items-center gap-2 text-sm py-0.5 cursor-pointer hover:bg-slate-50 rounded px-1">
                <input type="checkbox" checked={wervingSel.includes(t.id)} onChange={() => toggleWerving(t.id)} className="accent-brand" />
                <Badge className={THEMA_KLEUR[t.thema] || THEMA_KLEUR['Overig']}>{t.thema}</Badge>
                <span className="flex-1">{t.titel}</span>
                <span className="text-xs text-slate-400">{t.trajectType === 'Eerder onderzocht' ? `iteratie ${t.iteratie||'?'}` : 'nieuw'}</span>
              </label>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" checked={wervingUitzetten} onChange={e => setWervingUitzetten(e.target.checked)} className="accent-brand" />
            Zet deze trajecten op "uitgezet" (datum van vandaag)
          </label>
          <div className="flex justify-between items-center pt-1">
            <span className="text-sm text-slate-400">{wervingSel.length} geselecteerd</span>
            <div className="flex gap-2">
              <button onClick={() => setWervingOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">Annuleren</button>
              <button onClick={genereerWerving} disabled={!wervingSel.length} className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-branddark disabled:opacity-40">Genereer uitdraai</button>
            </div>
          </div>
        </div>
      </Modal>

      <Modal open={importOpen} onClose={() => { setImportOpen(false); setImportParsed(null); }} title="Trajecten importeren uit Excel">
        <div className="space-y-4">
          <p className="text-sm text-slate-500">Leest alle tabbladen (Zorg/Bodem/Logistiek = thema). Speerpunt, titel, aantal studenten, opleiding, contactpersoon, context, hoofdvragen, partners, kernwoorden en studierichting worden overgenomen. Extra opleidings-/contactregels onder een traject worden bij datzelfde traject gevoegd.</p>
          <Field label="Toewijzen aan semester (optioneel)">
            <select className={inputCls} value={importSemester} onChange={e=>setImportSemester(e.target.value)}>
              <option value="">— geen semester —</option>{SEMESTERS.map(s=><option key={s}>{s}</option>)}
            </select>
          </Field>
          {!importParsed ? (
            <div>
              <button onClick={() => importFileRef.current && importFileRef.current.click()} className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-branddark">Excel-bestand kiezen…</button>
              <input ref={importFileRef} type="file" accept=".xlsx,.xls" onChange={onImportFileChosen} className="hidden" />
            </div>
          ) : (
            <div className="space-y-3">
              <div className="bg-brandlight/50 border border-brand/20 rounded-lg p-3 text-sm">
                <strong>{importParsed.trajecten.length} traject(en)</strong> herkend uit "{importParsed.bestand}"{importSemester ? ` · semester: ${importSemester}` : ''}.
                <div className="mt-2 max-h-40 overflow-y-auto space-y-0.5">
                  {importParsed.trajecten.map((t,i) => (
                    <div key={i} className="text-xs text-slate-600 flex items-center gap-2">
                      <Badge className={THEMA_KLEUR[t.thema] || THEMA_KLEUR['Overig']}>{t.thema}</Badge>
                      <span className="flex-1 truncate">{t.titel}</span>
                      {t.contactpersoon && <span className="text-slate-400 truncate max-w-[40%]">{t.contactpersoon}</span>}
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <button onClick={() => setImportParsed(null)} className="px-4 py-2 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">Ander bestand</button>
                <button onClick={() => bevestigImport(false)} className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-branddark" title="Bestaande trajecten met dezelfde titel worden bijgewerkt i.p.v. dubbel toegevoegd">Samenvoegen op titel</button>
                <button onClick={() => { if (confirm('Alle huidige trajecten vervangen door de import?')) bevestigImport(true); }} className="px-4 py-2 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">Vervang alle trajecten</button>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}

/* ============================================================
   CONTACT-FORMULIER
   ============================================================ */
/* ---------- Kansen, type extern en adressen (fase A) ---------- */
const KANS_STANDAARD = ['Innovatietraject', 'Challenge', 'LLO', 'Innovatietafel'];
const REGIO_MH = ['Gouda', 'Bodegraven-Reeuwijk', 'Krimpenerwaard', 'Waddinxveen', 'Zuidplas'];
// alle kanssoorten: de vaste vier plus wat collega's zelf hebben toegevoegd
function kansSoortenUit(contacten) {
  const eigen = new Set();
  (contacten || []).forEach(c => (c.interacties || []).forEach(i => (i.kansen || []).forEach(k => { if (k && !KANS_STANDAARD.includes(k)) eigen.add(k); })));
  return [...KANS_STANDAARD, ...[...eigen].sort()];
}
// voorstel voor het type op basis van de naam van de organisatie
function stelTypeVoor(org) {
  const n = String(org || '').toLowerCase();
  if (!n.trim()) return '';
  if (/gemeente|provincie|ministerie|waterschap|hoogheemraadschap|rijkswaterstaat|ggd|omgevingsdienst|veiligheidsregio|rijksoverheid|odmh|rvo/.test(n)) return 'Overheid';
  if (/hogeschool|universiteit|\bmbo\b|\broc\b|college|school|lyceum|academie|\bhbo\b|\bhu\b|\bhr\b|\bche\b|saxion|inholland|\btu\b|\bwur\b/.test(n)) return 'Onderwijs';
  return '';
}
const leegAdres = () => ({ postcode: '', huisnummer: '', toevoeging: '', straat: '', plaats: '', gemeente: '', provincie: '', regio: '' });
const heeftAdres = a => !!(a && (a.straat || a.plaats || a.postcode));
function adresTekst(a) {
  if (!heeftAdres(a)) return '';
  return [[a.straat, [a.huisnummer, a.toevoeging].filter(Boolean).join('')].filter(Boolean).join(' '), [a.postcode, a.plaats].filter(Boolean).join(' ')].filter(Boolean).join(', ');
}
function regioVan(gemeente, provincie) { return REGIO_MH.includes(gemeente) ? 'Midden-Holland' : (provincie || ''); }
// adres opzoeken bij PDOK (Kadaster/overheid); alleen postcode en huisnummer gaan mee
async function zoekAdresOp(postcode, huisnummer, toevoeging) {
  const pc = String(postcode || '').toUpperCase().replace(/\s+/g, '');
  const nr = String(huisnummer || '').trim();
  if (!/^\d{4}[A-Z]{2}$/.test(pc) || !/^\d+$/.test(nr)) throw new Error('Vul een postcode (1234 AB) en een huisnummer in.');
  const url = 'https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?fq=type:adres&rows=10&fl=straatnaam,huisnummer,huisletter,huisnummertoevoeging,postcode,woonplaatsnaam,gemeentenaam,provincienaam'
    + '&q=' + encodeURIComponent(`postcode:${pc} and huisnummer:${nr}`);
  const r = await fetch(url);
  if (!r.ok) throw new Error('PDOK is nu niet bereikbaar. Vul het adres zelf in.');
  const docs = ((await r.json()).response || {}).docs || [];
  if (!docs.length) throw new Error('Dit adres is niet gevonden. Controleer postcode en huisnummer.');
  const t = String(toevoeging || '').trim().toLowerCase();
  const d = docs.find(x => String((x.huisletter || '') + (x.huisnummertoevoeging || '')).toLowerCase() === t) || docs[0];
  return { postcode: d.postcode, huisnummer: String(d.huisnummer), toevoeging: (d.huisletter || '') + (d.huisnummertoevoeging ? '-' + d.huisnummertoevoeging : ''),
    straat: d.straatnaam, plaats: d.woonplaatsnaam, gemeente: d.gemeentenaam, provincie: d.provincienaam, regio: regioVan(d.gemeentenaam, d.provincienaam) };
}
// wat collega's bij dezelfde organisatie al hebben (adres en type)
function organisatieInfo(contacten, org, behalveId) {
  const key = normaliseerOrg(org);
  if (!key) return null;
  const collegas = (contacten || []).filter(c => c.id !== behalveId && normaliseerOrg(c.organisatie) === key);
  if (!collegas.length) return null;
  const metAdres = collegas.find(c => heeftAdres(c.orgAdres));
  const metType = collegas.find(c => c.typeExtern);
  return { aantal: collegas.length, orgAdres: metAdres ? metAdres.orgAdres : null, typeExtern: metType ? metType.typeExtern : '' };
}

function AdresVelden({ waarde, onChange, label }) {
  const a = { ...leegAdres(), ...(waarde || {}) };
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState('');
  const zet = (k, v) => onChange({ ...a, [k]: v });
  const zoek = async () => {
    setFout(''); setBezig(true);
    try { onChange(await zoekAdresOp(a.postcode, a.huisnummer, a.toevoeging)); }
    catch (e) { setFout(e.message || 'Opzoeken is niet gelukt.'); }
    setBezig(false);
  };
  const klein = "border border-slate-300 rounded-lg px-2 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40 min-w-0";
  return (
    <div className="border border-slate-200 rounded-lg p-3 space-y-2">
      {label && <div className="text-xs font-semibold text-slate-600">{label}</div>}
      <div className="grid grid-cols-[minmax(0,7rem)_minmax(0,5rem)_minmax(0,4rem)_auto] gap-2 items-center">
        <input className={klein} value={a.postcode} onChange={e => zet('postcode', e.target.value)} placeholder="2801 JG" aria-label="Postcode" />
        <input className={klein} value={a.huisnummer} onChange={e => zet('huisnummer', e.target.value)} placeholder="nr" aria-label="Huisnummer"
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); zoek(); } }} />
        <input className={klein} value={a.toevoeging} onChange={e => zet('toevoeging', e.target.value)} placeholder="toev." aria-label="Toevoeging" />
        <button type="button" onClick={zoek} disabled={bezig} className="px-3 py-2 rounded-lg bg-brand text-white text-sm hover:bg-branddark disabled:opacity-50 whitespace-nowrap">{bezig ? 'Zoeken…' : 'Adres invullen'}</button>
      </div>
      {fout && <div className="text-xs text-rose-600">{fout}</div>}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <input className={klein} value={a.straat} onChange={e => zet('straat', e.target.value)} placeholder="Straat" aria-label="Straat" />
        <input className={klein} value={a.plaats} onChange={e => zet('plaats', e.target.value)} placeholder="Plaats" aria-label="Plaats" />
        <input className={klein} value={a.gemeente} onChange={e => onChange({ ...a, gemeente: e.target.value, regio: regioVan(e.target.value, a.provincie) })} placeholder="Gemeente" aria-label="Gemeente" />
      </div>
      {a.regio && <div className="text-xs text-slate-500">Regio: <span className={a.regio === 'Midden-Holland' ? 'font-semibold text-branddark' : ''}>{a.regio}</span>{a.provincie && a.regio === 'Midden-Holland' ? ` · ${a.provincie}` : ''}</div>}
    </div>
  );
}

function ContactForm({ initial, trajecten, contacten = [], onSave, onCancel }) {
  const [f, setF] = useState({ ...initial, trajectIds: initial.trajectIds || [], themas: initial.themas || [], typeExtern: initial.typeExtern || '',
    orgAdres: { ...leegAdres(), ...(initial.orgAdres || {}) }, vestiging: initial.vestiging ? { ...leegAdres(), ...initial.vestiging } : null });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const [overgenomen, setOvergenomen] = useState('');
  // organisatie ingevuld: neem type en adres over van collega's bij dezelfde organisatie
  const neemOrganisatieOver = () => {
    const info = organisatieInfo(contacten, f.organisatie, f.id);
    const voorstel = stelTypeVoor(f.organisatie);
    const uit = { ...f };
    const delen = [];
    if (info && info.typeExtern && !f.typeExtern) { uit.typeExtern = info.typeExtern; delen.push('type'); }
    else if (!f.typeExtern && voorstel) uit.typeExtern = voorstel;
    if (info && info.orgAdres && !heeftAdres(f.orgAdres)) { uit.orgAdres = { ...leegAdres(), ...info.orgAdres }; delen.push('adres'); }
    setOvergenomen(delen.length ? `${delen.join(' en ')} overgenomen van ${info.aantal} ${info.aantal === 1 ? 'collega' : "collega's"} bij ${f.organisatie}` : '');
    setF(uit);
  };
  const collegasBijOrg = organisatieInfo(contacten, f.organisatie, f.id);
  const toggleTraj = (id) => setF(prev => ({
    ...prev,
    trajectIds: prev.trajectIds.includes(id) ? prev.trajectIds.filter(x => x !== id) : [...prev.trajectIds, id],
  }));
  const toggleThema = (th) => setF(prev => ({
    ...prev,
    themas: (prev.themas || []).includes(th) ? prev.themas.filter(x => x !== th) : [...(prev.themas || []), th],
  }));
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <Field label="Naam"><input className={inputCls} value={f.naam} onChange={set('naam')} /></Field>
      <Field label="Organisatie">
        <input className={inputCls} value={f.organisatie} onChange={set('organisatie')} onBlur={neemOrganisatieOver} list="cg-organisaties" />
        <datalist id="cg-organisaties">{[...new Set(contacten.map(c => c.organisatie).filter(Boolean))].sort().map(o => <option key={o} value={o} />)}</datalist>
        {overgenomen && <span className="block text-xs text-branddark mt-1">✓ {overgenomen}</span>}
      </Field>
      <Field label="Type extern">
        <select className={inputCls} value={f.typeExtern} onChange={set('typeExtern')}>
          <option value="">Kies…</option>{UREN_TYPES.map(x => <option key={x}>{x}</option>)}
        </select>
        {!f.typeExtern && stelTypeVoor(f.organisatie) && <button type="button" onClick={() => setF(p => ({ ...p, typeExtern: stelTypeVoor(p.organisatie) }))} className="text-xs text-brand hover:underline mt-1">Voorstel: {stelTypeVoor(f.organisatie)}</button>}
      </Field>
      <Field label="Functie"><input className={inputCls} value={f.functie} onChange={set('functie')} /></Field>
      <Field label="E-mail"><input className={inputCls} value={f.email} onChange={set('email')} type="email" /></Field>
      <Field label="Telefoon"><input className={inputCls} value={f.telefoon} onChange={set('telefoon')} /></Field>
      <Field label="Leadstatus">
        <select className={inputCls} value={f.leadstatus || 'Koud'} onChange={set('leadstatus')}>
          {LEADSTATUSSEN.map(x => <option key={x}>{x}</option>)}
        </select>
      </Field>
      <Field label="Eigenaar (Campus Gouda)">
        <input className={inputCls} list="cg-team" value={f.eigenaar || ''} onChange={set('eigenaar')} placeholder="verantwoordelijk teamlid (kies of typ)" />
      </Field>
      <Field label="Bewaartermijn (AVG)" full>
        <select className={inputCls} value={f.bewaren || ''} onChange={set('bewaren')}>
          <option value="">Automatisch: {bewaarSoort({ ...f, bewaren: '' }).label}</option>
          {BEWAAR_SOORTEN.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
        </select>
        <p className="text-xs text-slate-400 mt-1">Telt vanaf het laatste gesprek. Is de termijn voorbij, dan krijg je bij Taken de vraag: behouden of verwijderen. Er wordt niets vanzelf verwijderd.</p>
      </Field>
      <Field label="Relevant voor thema('s)" full>
        <div className="flex flex-wrap gap-x-4 gap-y-1 border border-slate-200 rounded-lg p-2">
          {THEMAS.map(th => {
            const checked = (f.themas || []).includes(th);
            return (
              <label key={th} className="flex items-center gap-1.5 text-sm cursor-pointer">
                <input type="checkbox" checked={checked} onChange={() => toggleThema(th)} className="accent-brand" />
                {th}
              </label>
            );
          })}
        </div>
      </Field>
      <Field label="Adres" full>
        <AdresVelden label={`Adres van ${f.organisatie || 'de organisatie'}${collegasBijOrg ? ` (geldt ook voor ${collegasBijOrg.aantal} ${collegasBijOrg.aantal === 1 ? 'collega' : "collega's"})` : ''}`}
          waarde={f.orgAdres} onChange={a => setF(p => ({ ...p, orgAdres: a }))} />
        <label className="flex items-center gap-2 text-sm text-slate-600 mt-2">
          <input type="checkbox" className="accent-brand" checked={!!f.vestiging} onChange={e => setF(p => ({ ...p, vestiging: e.target.checked ? leegAdres() : null }))} />
          Deze persoon werkt op een andere vestiging
        </label>
        {f.vestiging && <div className="mt-2"><AdresVelden label="Vestiging van deze persoon" waarde={f.vestiging} onChange={a => setF(p => ({ ...p, vestiging: a }))} /></div>}
      </Field>
      <Field label="Notities" full><textarea className={inputCls + ' h-24'} value={f.notities} onChange={set('notities')} /></Field>
      <Field label="Gekoppelde trajecten" full>
        <div className="border border-slate-200 rounded-lg p-2 max-h-40 overflow-y-auto space-y-1">
          {trajecten.map(t => (
            <label key={t.id} className="flex items-center gap-2 text-sm py-0.5 cursor-pointer hover:bg-slate-50 rounded px-1">
              <input type="checkbox" checked={f.trajectIds.includes(t.id)} onChange={() => toggleTraj(t.id)} className="accent-brand" />
              <span>{t.titel} <span className="text-slate-400">· {t.thema}</span></span>
            </label>
          ))}
        </div>
      </Field>
      <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
        <button onClick={onCancel} className="px-4 py-2 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">Annuleren</button>
        <button onClick={() => onSave(f)} disabled={!f.naam.trim()}
          className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-branddark disabled:opacity-40">Opslaan</button>
      </div>
    </div>
  );
}

/* ============================================================
   CONTACT-DETAIL + LOGBOEK
   ============================================================ */
function ContactDetail({ contact, trajecten, uren = [], kansSoorten = KANS_STANDAARD, onBack, onEdit, onDelete, onUpdate, onOpenTraject, onOpenUrenOrg }) {
  const c = contact;
  const [intOpen, setIntOpen] = useState(false);
  const [nieuw, setNieuw] = useState(null);

  const gekoppeld = trajecten.filter(t => (c.trajectIds || []).includes(t.id));
  const collegaVan = trajecten.filter(t => t.interneCollegaId === c.id);
  // uren van de organisatie van dit contact (genormaliseerde match)
  const orgKey = normaliseerOrg(c.organisatie);
  const urenDups = duplicaatIds(uren);
  const orgUren = orgKey ? uren.filter(r => normaliseerOrg(r.organisatie) === orgKey) : [];
  const orgUrenTotaal = orgUren.filter(r => !isUitgesloten(r, urenDups)).reduce((s, r) => s + urenTotaal(r), 0);

  function leegInteractie() {
    return { id: uid(), datum: new Date().toISOString().slice(0,10), type: 'gesprek', aanwezig: '', samenvatting: '', acties: [], gemaakt: new Date().toISOString(), aantalExtern: 1 };
  }
  function saveInteractie(itx) {
    const exists = (c.interacties || []).some(i => i.id === itx.id);
    const interacties = exists
      ? c.interacties.map(i => i.id === itx.id ? voegFormulierSamen(nieuw, itx, i) : i)
      : [itx, ...(c.interacties || [])];
    onUpdate({ ...c, interacties });
    setIntOpen(false); setNieuw(null);
  }
  function delInteractie(id) {
    if (!confirm('Deze interactie verwijderen?')) return;
    onUpdate({ ...c, interacties: c.interacties.filter(i => i.id !== id) });
  }
  function toggleActie(itxId, actieId) {
    onUpdate({
      ...c,
      interacties: c.interacties.map(i => i.id !== itxId ? i : {
        ...i, acties: i.acties.map(a => a.id !== actieId ? a : { ...a, done: !a.done })
      })
    });
  }

  const sorted = [...(c.interacties || [])].sort((a,b) => (b.datum||'').localeCompare(a.datum||''));

  return (
    <div>
      <button onClick={onBack} className="text-sm text-brand hover:underline mb-3">&larr; Terug naar contacten</button>
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <Badge className={LEAD_KLEUR[c.leadstatus] || LEAD_KLEUR['Koud']}>{c.leadstatus || 'Koud'}</Badge>
            {c.typeExtern && <Badge className="bg-white text-ink border-slate-300">{c.typeExtern}</Badge>}
            {(c.vestiging && c.vestiging.regio || c.orgAdres && c.orgAdres.regio) === 'Midden-Holland' && <Badge className="bg-brandlight text-branddark border-brand/30">Midden-Holland</Badge>}
            {(c.themas || []).map(th => <Badge key={th} className={THEMA_KLEUR[th] || THEMA_KLEUR['Overig']}>{th}</Badge>)}
            {isStale(c) && <Badge className="bg-rose-100 text-rose-700 border-rose-200">⚠ Geen recent contact</Badge>}
          </div>
          <h1 className="text-2xl font-light text-ink">{c.naam}</h1>
          <p className="text-slate-500">{[c.functie, c.organisatie].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="flex gap-2 shrink-0">
          <button onClick={() => nieuweEvaluatie({ contactId: c.id, organisatie: c.organisatie || '' })} className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-600 text-sm hover:bg-slate-50" title="Waardering of evaluatie van deze partner vastleggen">+ Waardering</button>
          <button onClick={onEdit} className="px-3 py-1.5 rounded-lg bg-brand text-white text-sm hover:bg-branddark">Bewerken</button>
          <button onClick={onDelete} className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-600 text-sm hover:bg-rose-50">Verwijderen</button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Linkerkolom: gegevens */}
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 text-sm space-y-2">
            {c.email && <div><span className="text-slate-500">E-mail: </span><a href={'mailto:'+c.email} className="text-brand hover:underline">{c.email}</a></div>}
            {c.telefoon && <div><span className="text-slate-500">Tel: </span>{c.telefoon}</div>}
            <div><span className="text-slate-500">Eigenaar: </span>{c.eigenaar || <span className="text-slate-300">—</span>}</div>
            <div><span className="text-slate-500">Adres organisatie: </span>{adresTekst(c.orgAdres) || <span className="text-slate-300">—</span>}{c.orgAdres && c.orgAdres.gemeente && c.orgAdres.gemeente !== c.orgAdres.plaats ? <span className="text-slate-400"> · gemeente {c.orgAdres.gemeente}</span> : null}</div>
            {c.vestiging && heeftAdres(c.vestiging) && <div><span className="text-slate-500">Vestiging: </span>{adresTekst(c.vestiging)}{c.vestiging.gemeente && c.vestiging.gemeente !== c.vestiging.plaats ? <span className="text-slate-400"> · gemeente {c.vestiging.gemeente}</span> : null}</div>}
            <div><span className="text-slate-500">Laatste contact: </span>{
              laatsteInteractie(c)
                ? <span>{laatsteInteractie(c)} <span className="text-slate-400">({dagenGeleden(laatsteInteractie(c))} dagen geleden)</span></span>
                : <span className="text-slate-300">nog geen</span>
            }</div>
            <div><span className="text-slate-500">Bewaren: </span>
              {bewaarSoort(c).check ? 'check op ' : 'verwijderen na '}{datumMetJaar(bewaarDatum(c))}
              <span className="text-slate-400"> ({bewaarSoort(c).kort}{c.bewaren ? '' : ', automatisch'})</span>
              {bewaarVerlopen(c) && <Badge className="ml-1 bg-amber-50 text-amber-700 border-amber-200">termijn voorbij</Badge>}
            </div>
          </div>
          {c.notities && (
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <h3 className="font-semibold text-ink mb-1 text-sm">Notities</h3>
              <p className="text-sm text-slate-600 whitespace-pre-wrap">{c.notities}</p>
            </div>
          )}
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <h3 className="font-semibold text-ink mb-2 text-sm">Gekoppelde trajecten</h3>
            {gekoppeld.length === 0 && <p className="text-sm text-slate-300">Geen</p>}
            <div className="space-y-1">
              {gekoppeld.map(t => (
                <button key={t.id} onClick={() => onOpenTraject(t.id)} className="block text-left text-sm text-brand hover:underline">
                  {t.titel} <span className="text-slate-400">· {t.thema}</span>
                </button>
              ))}
            </div>
          </div>
          {collegaVan.length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <h3 className="font-semibold text-ink mb-2 text-sm">Interne collega bij</h3>
              <div className="space-y-1">
                {collegaVan.map(t => (
                  <button key={t.id} onClick={() => onOpenTraject(t.id)} className="block text-left text-sm text-brand hover:underline">
                    {t.titel} <span className="text-slate-400">· {t.thema}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {/* Uren van deze organisatie */}
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-semibold text-ink text-sm">Uren van deze organisatie</h3>
              {orgUren.length > 0 && <span className="text-sm font-medium text-branddark">{orgUrenTotaal} uur</span>}
            </div>
            {orgUren.length === 0 ? (
              <p className="text-sm text-slate-300">Nog geen uren geregistreerd</p>
            ) : (
              <>
                <div className="space-y-1 mb-2">
                  {orgUren.slice(0, 6).map(r => {
                    const uit = isUitgesloten(r, urenDups);
                    return (
                      <div key={r.id} className={`flex justify-between text-sm ${uit ? 'opacity-50' : ''}`}>
                        <span className="text-slate-600">{r.datum || '—'} · {r.thema}{uit && ' (dubbel)'}</span>
                        <span className="text-ink">{urenTotaal(r)} u</span>
                      </div>
                    );
                  })}
                  {orgUren.length > 6 && <div className="text-xs text-slate-400">+ {orgUren.length - 6} regel(s)</div>}
                </div>
                {onOpenUrenOrg && (
                  <button onClick={() => onOpenUrenOrg(c.organisatie)} className="text-sm text-brand hover:underline">
                    Bekijk in Uren-tab →
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Rechterkolom: logboek */}
        <div className="lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-ink">Logboek ({sorted.length})</h3>
            <button onClick={() => { setNieuw(leegInteractie()); setIntOpen(true); }}
              className="px-3 py-1.5 rounded-lg bg-brand text-white text-sm hover:bg-branddark">+ Nieuwe interactie</button>
          </div>
          <div className="space-y-3">
            {sorted.length === 0 && <p className="text-sm text-slate-400 bg-white rounded-xl border border-slate-200 p-4">Nog geen interacties vastgelegd.</p>}
            {sorted.map(i => (
              <div key={i.id} className="bg-white rounded-xl border border-slate-200 p-4">
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge className="bg-brandlight text-branddark border-brand/20">{i.type}</Badge>
                    <span className="text-sm text-slate-500">{i.datum}</span>
                    {(i.kansen || []).map(k => <Badge key={k} className="bg-themalogistiek/30 text-ink border-themalogistiek">kans: {k}</Badge>)}
                    {i.aanwezig && <span className="text-xs text-slate-400">· CG: {i.aanwezig}</span>}
                    {gesprekTeltMee(i) && i.duur !== undefined && i.duur !== '' && <span className="text-xs text-slate-400">· {i.geenUren ? 'geen uren' : uurTekst(gesprekUren(i)) + ' (' + ((UREN_CATS.find(c => c.key === (i.urenCat || catUitKansen(i.kansen))) || {}).label || '') + ')'}</span>}
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => { setNieuw(i); setIntOpen(true); }} className="text-xs text-slate-400 hover:text-brand">bewerken</button>
                    <button onClick={() => delInteractie(i.id)} className="text-xs text-slate-400 hover:text-rose-600">verwijderen</button>
                  </div>
                </div>
                <p className="text-sm text-slate-700 whitespace-pre-wrap mb-2">{i.samenvatting}</p>
                {i.acties && i.acties.length > 0 && (
                  <div className="border-t border-slate-100 pt-2">
                    <div className="text-xs font-semibold text-slate-500 mb-1">Vervolgacties</div>
                    {i.acties.map(a => (
                      <label key={a.id} className="flex items-start gap-2 text-sm py-0.5 cursor-pointer">
                        <input type="checkbox" checked={!!a.done} onChange={() => toggleActie(i.id, a.id)} className="accent-brand mt-0.5" />
                        <span className="flex-1">
                          <span className={a.done ? 'line-through text-slate-400' : 'text-slate-700'}>{a.tekst}</span>
                          {(a.deadline || a.eigenaar) && (
                            <span className="ml-2 text-xs text-slate-400">
                              {a.deadline && <span className={(!a.done && dagenGeleden(a.deadline) > 0) ? 'text-rose-600 font-medium' : ''}>⏱ {a.deadline}</span>}
                              {a.deadline && a.eigenaar && ' · '}
                              {a.eigenaar && <span>{a.eigenaar}</span>}
                            </span>
                          )}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      <Modal open={intOpen} onClose={() => { setIntOpen(false); setNieuw(null); }} title={nieuw && (c.interacties||[]).some(i=>i.id===nieuw.id) ? 'Interactie bewerken' : 'Nieuwe interactie'}>
        {nieuw && <AndereWijziging origineel={nieuw} huidig={(c.interacties || []).find(i => i.id === nieuw.id)} wat="dit gesprek" />}
        {nieuw && <InteractieForm initial={nieuw} kansSoorten={kansSoorten} onSave={saveInteractie} onCancel={() => { setIntOpen(false); setNieuw(null); }} />}
      </Modal>
    </div>
  );
}

function InteractieForm({ initial, kansSoorten = KANS_STANDAARD, onSave, onCancel }) {
  const [f, setF] = useState({ ...initial, acties: initial.acties ? initial.acties.map(a=>({...a})) : [], kansen: initial.kansen || [] });
  const [soorten, setSoorten] = useState(() => [...new Set([...kansSoorten, ...(initial.kansen || [])])]);
  const [nieuweSoort, setNieuweSoort] = useState('');
  const toggleKans = k => setF(p => ({ ...p, kansen: p.kansen.includes(k) ? p.kansen.filter(x => x !== k) : [...p.kansen, k] }));
  const voegSoortToe = () => {
    const t = nieuweSoort.trim(); if (!t) return;
    if (!soorten.includes(t)) setSoorten(s => [...s, t]);
    if (!f.kansen.includes(t)) toggleKans(t);
    setNieuweSoort('');
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const [actieTekst, setActieTekst] = useState('');
  const [vraagUren, setVraagUren] = useState(false);
  const telt = gesprekTeltMee(f);
  const bewaar = () => {
    if (!telt) return onSave(f);
    const leeg = f.duur === '' || f.duur === undefined || f.duur === null;
    if (leeg && !f.geenUren) { setVraagUren(true); return; }
    if (!f.geenUren) {
      const d = Number(f.duur);
      if (!(d >= 0.5) || Math.abs(d * 2 - Math.round(d * 2)) > 1e-9) { alert('Vul de duur in halve uren in, vanaf 0,5 uur (bijv. 0,5 · 1 · 1,5).'); return; }
    }
    onSave({ ...f, duur: f.geenUren ? 0 : Number(f.duur), aantalExtern: Math.max(1, parseInt(f.aantalExtern, 10) || 1) });
  };
  const addActie = () => {
    const t = actieTekst.trim(); if (!t) return;
    setF(p => ({ ...p, acties: [...p.acties, { id: uid(), tekst: t, done: false, deadline: '', eigenaar: '' }] }));
    setActieTekst('');
  };
  const delActie = (id) => setF(p => ({ ...p, acties: p.acties.filter(a => a.id !== id) }));
  const setActie = (id, k, v) => setF(p => ({ ...p, acties: p.acties.map(a => a.id===id ? { ...a, [k]: v } : a) }));

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <Field label="Datum"><input type="date" className={inputCls} value={f.datum} onChange={set('datum')} /></Field>
      <Field label="Type">
        <select className={inputCls} value={f.type} onChange={set('type')}>{INTERACTIE_TYPES.map(x=><option key={x}>{x}</option>)}</select>
      </Field>
      <Field label="Wie van Campus Gouda was erbij?" full>
        {TEAM_NAMEN.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-2">
            {TEAM_NAMEN.map(n => {
              const aan = heeftNaam(f.aanwezig, n);
              return <button key={n} type="button" onClick={() => setF(p => ({ ...p, aanwezig: wisselNaam(p.aanwezig, n) }))}
                className={`text-sm px-3 py-1 rounded-full border ${aan ? 'bg-brand text-white border-brand' : 'border-slate-300 text-slate-600 hover:border-brand'}`}>{aan ? '✓ ' : ''}{n}</button>;
            })}
          </div>
        )}
        <input className={inputCls} list="cg-team" value={f.aanwezig || ''} onChange={set('aanwezig')} placeholder={TEAM_NAMEN.length ? 'of typ hier een andere naam' : 'naam/namen teamlid Campus Gouda (vul het team in via ⚙ Opslag → Team en rollen)'} />
      </Field>
      <Field label="Samenvatting" full><textarea className={inputCls + ' h-28'} value={f.samenvatting} onChange={set('samenvatting')} /></Field>
      <Field label="Kans voor… (meerdere mogelijk)" full>
        <div className="flex flex-wrap gap-1.5">
          {soorten.map(k => (
            <button key={k} type="button" onClick={() => toggleKans(k)}
              className={`text-sm px-3 py-1 rounded-full border ${f.kansen.includes(k) ? 'bg-brand text-white border-brand' : 'border-slate-300 text-slate-600 hover:border-brand'}`}>{f.kansen.includes(k) ? '✓ ' : ''}{k}</button>
          ))}
        </div>
        <div className="flex gap-2 mt-2">
          <input className={inputCls} value={nieuweSoort} onChange={e => setNieuweSoort(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); voegSoortToe(); } }} placeholder="Andere soort kans, bijv. Stage of Afstudeeropdracht" />
          <button type="button" onClick={voegSoortToe} className="px-3 py-2 rounded-lg border border-slate-300 text-sm hover:bg-slate-50 shrink-0">Toevoegen</button>
        </div>
      </Field>
      {telt ? (
        <Field label="Uren partner (urenverantwoording)" full>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm text-slate-600 mr-1">Duur</span>
            {[0.5, 1, 1.5, 2, 3].map(d => (
              <button key={d} type="button" onClick={() => { setF(p => ({ ...p, duur: d, geenUren: false })); setVraagUren(false); }}
                className={`text-sm px-3 py-1 rounded-full border ${Number(f.duur) === d && !f.geenUren ? 'bg-brand text-white border-brand' : 'border-slate-300 text-slate-600 hover:border-brand'}`}>{String(d).replace('.', ',')}</button>
            ))}
            <input type="number" min="0.5" step="0.5" value={f.geenUren ? '' : (f.duur ?? '')} onChange={e => { setF(p => ({ ...p, duur: e.target.value, geenUren: false })); setVraagUren(false); }}
              className="w-20 border border-slate-300 rounded-lg px-2 py-1 text-sm" aria-label="Duur in uren" placeholder="uur" />
            <span className="text-sm text-slate-600 ml-2">× externen</span>
            <input type="number" min="1" step="1" value={f.aantalExtern ?? 1} onChange={e => setF(p => ({ ...p, aantalExtern: e.target.value }))}
              className="w-16 border border-slate-300 rounded-lg px-2 py-1 text-sm" aria-label="Aantal externen" />
            <span className="text-sm text-slate-600">= <strong className="text-ink">{f.geenUren ? '0 uur' : uurTekst(gesprekUren(f))}</strong></span>
          </div>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            <span className="text-sm text-slate-600">Telt voor</span>
            <select value={f.urenCat || catUitKansen(f.kansen)} onChange={e => setF(p => ({ ...p, urenCat: e.target.value }))} className="border border-slate-300 rounded-lg px-2 py-1 text-sm" aria-label="Urencategorie">
              {UREN_CATS.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
            {!f.urenCat && <span className="text-xs text-slate-400">automatisch uit "kans voor"</span>}
            {f.urenCat && <button type="button" onClick={() => setF(p => ({ ...p, urenCat: '' }))} className="text-xs text-brand hover:underline">weer automatisch</button>}
          </div>
          <p className="text-xs text-slate-400 mt-1">Alleen de tijd van externen telt: duur × aantal mensen van buiten Campus Gouda. In halve uren.</p>
          {f.geenUren && <p className="text-xs text-slate-500 mt-1">Bevestigd: bij dit gesprek horen geen uren (0).</p>}
          {vraagUren && (
            <div className="mt-2 border border-amber-300 bg-amber-50 rounded-lg p-3 text-sm space-y-2">
              <div className="text-amber-900">Bij dit gesprek zijn geen uren ingevuld. Klopt dat?</div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => { setVraagUren(false); onSave({ ...f, duur: 0, geenUren: true, aantalExtern: Math.max(1, parseInt(f.aantalExtern, 10) || 1) }); }} className="px-3 py-1.5 rounded-lg bg-white border border-amber-400 text-amber-900 hover:bg-amber-100">Ja, geen uren (0)</button>
                <button type="button" onClick={() => setVraagUren(false)} className="px-3 py-1.5 rounded-lg bg-brand text-white hover:bg-branddark">Nee, ik vul de duur in</button>
              </div>
            </div>
          )}
        </Field>
      ) : (
        <p className="sm:col-span-2 text-xs text-slate-400">Gesprek van vóór {CGT.datumDM(UREN_UIT_GESPREKKEN_VANAF)}: de uren hiervan staan in de handmatige urenregistratie.</p>
      )}
      <Field label="Vervolgacties (met deadline en eigenaar)" full>
        <div className="space-y-2 mb-2">
          {f.acties.map(a => (
            <div key={a.id} className="flex flex-wrap items-center gap-2 text-sm border border-slate-200 rounded-lg p-2">
              <input type="checkbox" checked={!!a.done} onChange={() => setActie(a.id, 'done', !a.done)} className="accent-brand" />
              <input className="flex-1 min-w-[140px] border border-slate-300 rounded px-2 py-1" value={a.tekst} onChange={e=>setActie(a.id,'tekst',e.target.value)} placeholder="actie" />
              <input type="date" className="border border-slate-300 rounded px-2 py-1" value={a.deadline || ''} onChange={e=>setActie(a.id,'deadline',e.target.value)} title="deadline" />
              <input className="w-32 border border-slate-300 rounded px-2 py-1" list="cg-team" value={a.eigenaar || ''} onChange={e=>setActie(a.id,'eigenaar',e.target.value)} placeholder="eigenaar" />
              <button onClick={() => delActie(a.id)} className="text-slate-400 hover:text-rose-600 px-1">&times;</button>
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <input className={inputCls} value={actieTekst} onChange={e=>setActieTekst(e.target.value)}
            onKeyDown={e => { if (e.key==='Enter'){ e.preventDefault(); addActie(); } }} placeholder="Nieuwe actie + Enter" />
          <button onClick={addActie} className="px-3 py-2 rounded-lg border border-slate-300 text-sm hover:bg-slate-50 shrink-0">Toevoegen</button>
        </div>
      </Field>
      <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
        <button onClick={onCancel} className="px-4 py-2 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">Annuleren</button>
        <button onClick={bewaar} className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-branddark">Opslaan</button>
      </div>
    </div>
  );
}

/* ============================================================
   CONTACTEN-TAB
   ============================================================ */
function StatCard({ label, value, sub, accent }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4">
      <div className="text-xs font-semibold text-slate-500">{label}</div>
      <div className={`text-2xl font-light mt-1 ${accent || 'text-ink'}`}>{value}</div>
      {sub && <div className="text-xs text-slate-400 mt-1">{sub}</div>}
    </div>
  );
}

function ContactenTab({ mijn = '', contacten, setContacten, trajecten, uren = [], openContactId, setOpenContactId, pendingNewContact, clearPendingNewContact, onOpenTraject, onOpenUrenOrg }) {
  const [detailId, setDetailId] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [view, setView] = useState('lijst'); // lijst | pipeline
  const [zoek, setZoek] = useState('');
  const [fStatus, setFStatus] = useState('');
  const [fEigenaar, setFEigenaar] = useState('');
  const [fThema, setFThema] = useState('');
  const [fType, setFType] = useState('');
  const [fRegio, setFRegio] = useState('');
  const [fKans, setFKans] = useState('');
  const [fGesprek, setFGesprek] = useState('');
  const kansSoorten = useMemo(() => kansSoortenUit(contacten), [contacten]);
  const regioVanContact = c => (c.vestiging && heeftAdres(c.vestiging) ? c.vestiging.regio : c.orgAdres && c.orgAdres.regio) || '';
  const [dragId, setDragId] = useState(null);       // contact dat gesleept wordt
  const [dragOverCol, setDragOverCol] = useState(null);

  // externe navigatie (vanuit traject-detail)
  useEffect(() => {
    if (openContactId) { setDetailId(openContactId); setOpenContactId(null); }
  }, [openContactId]);
  // nieuw contact voorvullen (vanuit verbonden persoon in Uren-tab)
  useEffect(() => {
    if (pendingNewContact) {
      setDetailId(null);
      setEditing({ ...leegContact(), naam: pendingNewContact.naam || '', organisatie: pendingNewContact.organisatie || '' });
      setFormOpen(true);
      clearPendingNewContact && clearPendingNewContact();
    }
  }, [pendingNewContact]);

  const trajById = useMemo(() => Object.fromEntries(trajecten.map(t => [t.id, t])), [trajecten]);
  // thema's van een contact: expliciet aangevinkt + afgeleid uit gekoppelde trajecten
  const contactThemas = (c) => [...new Set([
    ...(c.themas || []),
    ...(c.trajectIds || []).map(id => trajById[id] && trajById[id].thema).filter(Boolean),
  ])];

  const eigenaren = useMemo(() => [...new Set([...TEAM_NAMEN, ...contacten.map(c=>c.eigenaar).filter(Boolean)])].sort((a, b) => a.localeCompare(b, 'nl')), [contacten]);
  // iedereen van Campus Gouda die bij een gesprek was (team + namen uit de gesprekken)
  const gesprekVoerders = useMemo(() => {
    const m = new Map();
    [...TEAM_NAMEN, ...contacten.flatMap(c => (c.interacties || []).flatMap(i => naamLijst(i.aanwezig)))].forEach(n => { const k = n.toLowerCase(); if (!m.has(k)) m.set(k, n); });
    return [...m.values()].sort((a, b) => a.localeCompare(b, 'nl'));
  }, [contacten]);

  const filtered = useMemo(() => {
    const q = zoek.trim().toLowerCase();
    return contacten.filter(c => {
      if (fStatus && (c.leadstatus || 'Koud') !== fStatus) return false;
      if (fEigenaar && c.eigenaar !== fEigenaar) return false;
      if (mijn && !contactVanMij(c, mijn)) return false;
      if (fThema && !contactThemas(c).includes(fThema)) return false;
      if (fType && (c.typeExtern || '') !== (fType === '(leeg)' ? '' : fType)) return false;
      if (fRegio && (fRegio === 'Midden-Holland' ? regioVanContact(c) !== 'Midden-Holland' : regioVanContact(c) === 'Midden-Holland')) return false;
      if (fKans && !(c.interacties || []).some(i => (i.kansen || []).includes(fKans))) return false;
      if (fGesprek && !(c.interacties || []).some(i => heeftNaam(i.aanwezig, fGesprek))) return false;
      if (q) {
        const blob = [c.naam,c.organisatie,c.functie,c.email,c.telefoon,c.eigenaar,c.leadstatus,c.notities,c.typeExtern,adresTekst(c.orgAdres),c.orgAdres && c.orgAdres.gemeente].join(' ').toLowerCase();
        if (!blob.includes(q)) return false;
      }
      return true;
    });
  }, [contacten, zoek, fStatus, fEigenaar, fThema, fType, fRegio, fKans, fGesprek, trajById, mijn]);

  // statistieken (over alle contacten)
  const stats = useMemo(() => {
    const perFase = {};
    LEADSTATUSSEN.forEach(s => perFase[s] = 0);
    let acties = 0, stale = 0;
    contacten.forEach(c => {
      perFase[c.leadstatus || 'Koud'] = (perFase[c.leadstatus || 'Koud'] || 0) + 1;
      acties += openActiesVan(c);
      if (isStale(c)) stale++;
    });
    return { totaal: contacten.length, perFase, acties, stale };
  }, [contacten]);

  const detail = contacten.find(c => c.id === detailId);

  function saveContact(f) {
    const key = normaliseerOrg(f.organisatie);
    setContacten(prev => {
      const lijst = prev.some(c=>c.id===f.id) ? prev.map(c=>c.id===f.id?voegFormulierSamen(editing, f, c):c) : [...prev, f];
      if (!key) return lijst;
      // adres en type horen bij de organisatie: ook bij collega's bijwerken
      return lijst.map(c => (c.id === f.id || normaliseerOrg(c.organisatie) !== key) ? c : {
        ...c,
        ...(heeftAdres(f.orgAdres) && JSON.stringify(c.orgAdres) !== JSON.stringify(f.orgAdres) ? { orgAdres: f.orgAdres } : {}),
        ...(f.typeExtern && c.typeExtern !== f.typeExtern ? { typeExtern: f.typeExtern } : {}),
      });
    });
    setFormOpen(false); setEditing(null); setDetailId(f.id);
  }
  function delContact(id) {
    if (!confirm('Dit contact verwijderen?')) return;
    setContacten(prev => prev.filter(c => c.id !== id));
    setDetailId(null);
  }
  function updateContact(c) { setContacten(prev => prev.map(x => x.id === c.id ? c : x)); }
  function moveContact(id, leadstatus) { setContacten(prev => prev.map(c => c.id === id ? { ...c, leadstatus } : c)); }
  function leegContact() {
    return { id: uid(), naam:'', organisatie:'', functie:'', email:'', telefoon:'', leadstatus:'Koud', eigenaar:'', themas:[], trajectIds:[], notities:'', interacties:[] };
  }

  if (detail) {
    return (
      <div>
        <ContactDetail
          contact={detail} trajecten={trajecten} uren={uren} kansSoorten={kansSoortenUit(contacten)}
          onBack={() => setDetailId(null)}
          onEdit={() => { setEditing(detail); setFormOpen(true); }}
          onDelete={() => delContact(detail.id)}
          onUpdate={updateContact}
          onOpenTraject={onOpenTraject}
          onOpenUrenOrg={onOpenUrenOrg}
        />
        <Modal open={formOpen} onClose={() => { setFormOpen(false); setEditing(null); }} title="Contact bewerken">
          <AndereWijziging origineel={editing} huidig={editing && contacten.find(x => x.id === editing.id)} wat="dit contact" />
          <ContactForm initial={editing} trajecten={trajecten} contacten={contacten} onSave={saveContact} onCancel={() => { setFormOpen(false); setEditing(null); }} />
        </Modal>
      </div>
    );
  }

  const faseSub = LEADSTATUSSEN.filter(s => stats.perFase[s] > 0).map(s => `${s}: ${stats.perFase[s]}`).join(' · ') || 'geen';

  const ContactKaart = ({ c, compact }) => {
    const acties = openActiesVan(c);
    const last = laatsteInteractie(c);
    return (
      <div draggable
        onDragStart={e => { setDragId(c.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.id); }}
        onDragEnd={() => { setDragId(null); setDragOverCol(null); }}
        onClick={() => setDetailId(c.id)}
        className={`bg-white rounded-lg border border-slate-200 p-3 cursor-move hover:shadow-sm transition ${dragId===c.id ? 'opacity-40' : ''}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="font-semibold text-ink leading-tight">{c.naam}</div>
          {isStale(c) && <span title="Geen recent contact (>4 weken)" className="text-rose-500 shrink-0">⚠</span>}
        </div>
        <div className="text-xs text-slate-500">{c.organisatie}</div>
        {!compact && <div className="text-xs text-slate-400 mt-1">{c.functie}</div>}
        <div className="flex items-center justify-between mt-2">
          <span className="text-xs text-slate-400">{last ? `laatst: ${last}` : 'nog geen contact'}</span>
          {acties > 0 && <Badge className="bg-themalogistiek/30 text-ink border-themalogistiek">{acties} open</Badge>}
        </div>
      </div>
    );
  };

  return (
    <div>
      {/* Overzichtskaarten */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <StatCard label="Totaal contacten" value={stats.totaal} />
        <StatCard label="Contacten per fase" value={LEADSTATUSSEN.filter(s=>stats.perFase[s]>0).length} sub={faseSub} />
        <StatCard label="Openstaande vervolgacties" value={stats.acties} accent={stats.acties>0?'text-branddark':'text-ink'} />
        <StatCard label="Zonder recente follow-up" value={stats.stale} sub=">4 weken geen contact" accent={stats.stale>0?'text-rose-600':'text-ink'} />
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="flex rounded-lg border border-slate-300 overflow-hidden">
          <button onClick={() => setView('lijst')} className={`px-3 py-1.5 text-sm ${view==='lijst'?'bg-brand text-white':'bg-white text-slate-600 hover:bg-slate-50'}`}>Lijst</button>
          <button onClick={() => setView('pipeline')} className={`px-3 py-1.5 text-sm ${view==='pipeline'?'bg-brand text-white':'bg-white text-slate-600 hover:bg-slate-50'}`}>Pipeline</button>
        </div>
        <input value={zoek} onChange={e=>setZoek(e.target.value)} placeholder="Zoek contacten…"
          className="flex-1 min-w-[160px] border border-slate-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40" />
        <button onClick={() => { setEditing(leegContact()); setFormOpen(true); }}
          className="px-3 py-1.5 rounded-lg bg-brand text-white text-sm font-medium hover:bg-branddark">+ Nieuw contact</button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 mb-4 items-center">
        <select value={fStatus} onChange={e=>setFStatus(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm">
          <option value="">Alle leadstatussen</option>{LEADSTATUSSEN.map(x=><option key={x}>{x}</option>)}
        </select>
        <select value={fEigenaar} onChange={e=>setFEigenaar(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm">
          <option value="">Alle eigenaren</option>{eigenaren.map(x=><option key={x}>{x}</option>)}
        </select>
        <select value={fThema} onChange={e=>setFThema(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm">
          <option value="">Alle thema's</option>{THEMAS.map(x=><option key={x}>{x}</option>)}
        </select>
        <select value={fType} onChange={e=>setFType(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm">
          <option value="">Alle typen</option>{UREN_TYPES.map(x=><option key={x}>{x}</option>)}<option value="(leeg)">Type onbekend</option>
        </select>
        <select value={fRegio} onChange={e=>setFRegio(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm">
          <option value="">Alle regio's</option><option>Midden-Holland</option><option value="Buiten">Buiten Midden-Holland</option>
        </select>
        <select value={fKans} onChange={e=>setFKans(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm">
          <option value="">Alle kansen</option>{kansSoorten.map(x=><option key={x} value={x}>Kans: {x}</option>)}
        </select>
        <select value={fGesprek} onChange={e=>setFGesprek(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm" aria-label="Filter op gesprekken met teamlid">
          <option value="">Alle gesprekken</option>{gesprekVoerders.map(x=><option key={x} value={x}>Gesprek met: {x}</option>)}
        </select>
        <button onClick={() => { setZoek(''); setFStatus(''); setFEigenaar(''); setFThema(''); setFType(''); setFRegio(''); setFKans(''); setFGesprek(''); }} className="text-sm text-slate-500 hover:text-slate-700 underline">Wissen</button>
        <span className="text-sm text-slate-400 ml-auto">{filtered.length} van {contacten.length}</span>
      </div>

      {view === 'lijst' ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-left">
              <tr>
                <th className="px-3 py-2 font-semibold">Naam</th>
                <th className="px-3 py-2 font-semibold">Organisatie</th>
                <th className="px-3 py-2 font-semibold">Type</th>
                <th className="px-3 py-2 font-semibold">Leadstatus</th>
                <th className="px-3 py-2 font-semibold">Eigenaar</th>
                <th className="px-3 py-2 font-semibold">Laatste contact</th>
                <th className="px-3 py-2 font-semibold">Open acties</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(c => {
                const last = laatsteInteractie(c);
                const acties = openActiesVan(c);
                return (
                  <tr key={c.id} onClick={() => setDetailId(c.id)} className="border-t border-slate-100 hover:bg-brandlight/40 cursor-pointer">
                    <td className="px-3 py-2 font-medium text-ink">
                      <span className="flex items-center gap-1 flex-wrap">{c.naam}{isStale(c) && <span title="Geen recent contact (>4 weken)" className="text-rose-500">⚠</span>}
                        {(c.themas || []).map(th => <Badge key={th} className={THEMA_KLEUR[th] || THEMA_KLEUR['Overig']}>{th}</Badge>)}
                      </span>
                      <span className="text-xs text-slate-400">{c.functie}</span>
                    </td>
                    <td className="px-3 py-2 text-slate-600">{c.organisatie || '—'}{regioVanContact(c) && <span className="block text-xs text-slate-400">{(c.vestiging && heeftAdres(c.vestiging) ? c.vestiging : c.orgAdres).plaats}{regioVanContact(c) === 'Midden-Holland' ? ' · Midden-Holland' : ''}</span>}</td>
                    <td className="px-3 py-2 text-slate-600">{c.typeExtern || <span className="text-slate-300">—</span>}</td>
                    <td className="px-3 py-2"><Badge className={LEAD_KLEUR[c.leadstatus]||LEAD_KLEUR['Koud']}>{c.leadstatus||'Koud'}</Badge></td>
                    <td className="px-3 py-2 text-slate-600">{c.eigenaar || '—'}</td>
                    <td className="px-3 py-2 text-slate-600">{last || <span className="text-slate-300">nog geen</span>}</td>
                    <td className="px-3 py-2">{acties > 0 ? <Badge className="bg-themalogistiek/30 text-ink border-themalogistiek">{acties}</Badge> : <span className="text-slate-300">0</span>}</td>
                  </tr>
                );
              })}
              {filtered.length === 0 && <tr><td colSpan="7" className="px-3 py-8 text-center text-slate-400">Geen contacten gevonden.</td></tr>}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-4">
          {LEADSTATUSSEN.map(st => {
            const items = filtered.filter(c => (c.leadstatus || 'Koud') === st);
            return (
              <div key={st}
                onDragOver={e => { e.preventDefault(); if (dragOverCol !== st) setDragOverCol(st); }}
                onDragLeave={() => setDragOverCol(c => c === st ? null : c)}
                onDrop={e => { e.preventDefault(); if (dragId) moveContact(dragId, st); setDragId(null); setDragOverCol(null); }}
                className={`rounded-xl p-2 w-64 shrink-0 transition-colors ${dragOverCol===st ? 'bg-brandlight ring-2 ring-brand/40' : 'bg-slate-100'}`}>
                <div className="flex items-center justify-between px-2 py-1 mb-2">
                  <span className="font-semibold text-sm text-ink">{st}</span>
                  <span className="text-xs text-slate-400">{items.length}</span>
                </div>
                <div className="space-y-2 min-h-[2rem]">
                  {items.map(c => <ContactKaart key={c.id} c={c} compact />)}
                  {items.length === 0 && <div className="text-xs text-slate-300 px-2 py-3">Sleep hierheen…</div>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={formOpen} onClose={() => { setFormOpen(false); setEditing(null); }} title="Nieuw contact">
        <AndereWijziging origineel={editing} huidig={editing && contacten.find(x => x.id === editing.id)} wat="dit contact" />
        <ContactForm initial={editing || leegContact()} trajecten={trajecten} contacten={contacten} onSave={saveContact} onCancel={() => { setFormOpen(false); setEditing(null); }} />
      </Modal>
    </div>
  );
}

/* ============================================================
   UREN-TAB
   ============================================================ */
// React-wrapper rond Chart.js (UMD-global), beheert aanmaken/opruimen
function ChartCanvas({ type, data, options }) {
  const ref = React.useRef(null);
  const inst = React.useRef(null);
  useEffect(() => {
    if (!ref.current || !window.Chart) return;
    window.Chart.defaults.font.family = 'Manrope, Arial, sans-serif';
    inst.current = new window.Chart(ref.current, { type, data, options });
    return () => { if (inst.current) inst.current.destroy(); };
  }, [type, JSON.stringify(data), JSON.stringify(options)]);
  return <canvas ref={ref} />;
}

function UurForm({ initial, contacten, collegas, onSave, onCancel }) {
  const [f, setF] = useState(initial);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const totaal = urenTotaal(f);
  const numCls = "w-full border border-slate-300 rounded-lg px-2 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40";
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <Field label="Organisatie" full>
        <input className={inputCls} value={f.organisatie} onChange={set('organisatie')} placeholder="naam partnerorganisatie" list="cg-uren-org"
          onBlur={() => {
            const info = organisatieInfo(contacten, f.organisatie, null);
            if (!info) return;
            setF(p => ({ ...p,
              ...(info.typeExtern ? { type: info.typeExtern } : {}),
              ...(info.orgAdres && info.orgAdres.gemeente && !p.gemeente ? { gemeente: GEMEENTEN.includes(info.orgAdres.gemeente) ? info.orgAdres.gemeente : 'Overig' } : {}) }));
          }} />
        <datalist id="cg-uren-org">{[...new Set((contacten || []).map(c => c.organisatie).filter(Boolean))].sort().map(o => <option key={o} value={o} />)}</datalist>
        {organisatieInfo(contacten, f.organisatie, null) && <span className="block text-xs text-slate-400 mt-1">Type en gemeente worden overgenomen van de contacten bij deze organisatie.</span>}
      </Field>
      <Field label="Thema">
        <select className={inputCls} value={f.thema} onChange={set('thema')}>{UREN_THEMAS.map(x=><option key={x}>{x}</option>)}</select>
      </Field>
      <Field label="Type">
        <select className={inputCls} value={f.type} onChange={set('type')}>{UREN_TYPES.map(x=><option key={x}>{x}</option>)}</select>
      </Field>
      <Field label="Ondertekenaar">
        <select className={inputCls} value={f.ondertekenaar} onChange={set('ondertekenaar')}><option>nee</option><option>ja</option></select>
      </Field>
      <Field label="Gemeente gevestigd"><GemeenteKiezer value={f.gemeente} onChange={(v)=>setF(p=>({...p, gemeente:v}))} /></Field>
      <Field label="Verbonden persoon organisatie"><input className={inputCls} value={f.verbondenPersoon} onChange={set('verbondenPersoon')} /></Field>
      <Field label="Interne collega (Campus Gouda)">
        <input className={inputCls} list="cg-collegas" value={f.interneCollega} onChange={set('interneCollega')} />
        <datalist id="cg-collegas">{collegas.map((n,i)=><option key={i} value={n} />)}</datalist>
      </Field>
      <Field label="Datum uurbesteding"><input type="date" className={inputCls} value={/^\d{4}-\d{2}-\d{2}$/.test(f.datum)?f.datum:''} onChange={set('datum')} />
        {f.datum && !/^\d{4}-\d{2}-\d{2}$/.test(f.datum) && <span className="block text-xs text-amber-600 mt-1">Niet-standaard datum: "{f.datum}"</span>}
      </Field>
      <Field label="Dubbele afspraak">
        <div className="text-sm text-slate-500 border border-slate-200 rounded-lg px-3 py-2 bg-slate-50">
          Wordt <strong>automatisch</strong> gecontroleerd: een afspraak die al eerder is toegevoegd (zelfde organisatie, datum, type, uren en beschrijving) telt niet mee in totalen, grafieken en bijdrage.
        </div>
      </Field>
      <div className="sm:col-span-2">
        <span className="block text-xs font-semibold text-slate-600 mb-1">Uren per categorie</span>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {UREN_CATS.map(c => (
            <label key={c.key} className="block">
              <span className="block text-[11px] text-slate-500 mb-1">{c.label}</span>
              <input type="number" step="0.5" min="0" className={numCls} value={f[c.key]} onChange={set(c.key)} placeholder="0" />
            </label>
          ))}
        </div>
        <div className="text-sm text-slate-600 mt-2">Totaal deze regel: <strong className="text-ink">{totaal} uur</strong></div>
      </div>
      <Field label="Beschrijving betrokkenheid" full><textarea className={inputCls + ' h-24'} value={f.beschrijving} onChange={set('beschrijving')} /></Field>
      <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
        <button onClick={onCancel} className="px-4 py-2 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">Annuleren</button>
        <button onClick={() => onSave(f)} disabled={!f.organisatie.trim()} className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-branddark disabled:opacity-40">Opslaan</button>
      </div>
    </div>
  );
}

function TargetsModal({ targets, onSave, onCancel }) {
  const [t, setT] = useState({ ...targets });
  const set = (k) => (e) => setT({ ...t, [k]: e.target.value });
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">Doelstellingen in uren per thema en totaal. Laat leeg/0 als nog niet bekend.</p>
      <div className="grid grid-cols-2 gap-3">
        {UREN_THEMAS.map(th => (
          <label key={th} className="block">
            <span className="block text-xs font-semibold text-slate-600 mb-1">Doel {th}</span>
            <input type="number" min="0" step="1" className={inputCls} value={t[th] ?? ''} onChange={set(th)} placeholder="0" />
          </label>
        ))}
      </div>
      <label className="block">
        <span className="block text-xs font-semibold text-slate-600 mb-1">Totaaldoel (alle thema's)</span>
        <input type="number" min="0" step="1" className={inputCls} value={t.totaal ?? ''} onChange={set('totaal')} placeholder="0" />
      </label>
      <div className="flex justify-end gap-2 pt-1">
        <button onClick={onCancel} className="px-4 py-2 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">Annuleren</button>
        <button onClick={() => onSave(t)} className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-branddark">Opslaan</button>
      </div>
    </div>
  );
}

function UrenTab({ uren, setUren, targets, setTargets, contacten, externalOrg, clearExternalOrg, onOpenPersoon }) {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [targetsOpen, setTargetsOpen] = useState(false);
  const [cleanupOpen, setCleanupOpen] = useState(false);
  const [zoek, setZoek] = useState('');
  const [fOrg, setFOrg] = useState('');     // genormaliseerde sleutel
  const [fThema, setFThema] = useState('');
  const [fType, setFType] = useState('');
  const [fCollega, setFCollega] = useState('');
  const [dVan, setDVan] = useState('');
  const [dTot, setDTot] = useState('');
  const [sortKey, setSortKey] = useState('organisatie');
  const [sortDir, setSortDir] = useState('asc');
  const [bijdrageOpen, setBijdrageOpen] = useState(false);
  // uitdraai/export-modal
  const [exportOpen, setExportOpen] = useState(false);
  const [expOrg, setExpOrg] = useState('');          // '' = alle partners (genormaliseerde sleutel)
  const [expNiveau, setExpNiveau] = useState('samenvatting'); // samenvatting | regels
  const [expVan, setExpVan] = useState('');
  const [expTot, setExpTot] = useState('');
  const [expBedrag, setExpBedrag] = useState(true);
  const [expBeschrijving, setExpBeschrijving] = useState(true);
  const [expCollega, setExpCollega] = useState(false);
  const [expExclDubbel, setExpExclDubbel] = useState(true);
  const fileRef = React.useRef(null);
  const UURTARIEF = 100; // € per uur dat een partner bijdraagt
  const euro = (n) => '€ ' + Math.round(n).toLocaleString('nl-NL');
  // kolommen voor de sorteerbare lijst (alle kolommen uit de Excel)
  const KOLOMMEN = [
    { key: 'organisatie', label: 'Organisatie', type: 't' },
    { key: 'thema', label: 'Thema', type: 't' },
    { key: 'type', label: 'Type', type: 't' },
    { key: 'ondertekenaar', label: 'Ondertekenaar', type: 't' },
    { key: 'gemeente', label: 'Gemeente', type: 't' },
    { key: 'verbondenPersoon', label: 'Verbonden persoon', type: 't' },
    { key: 'urenLLO', label: 'LLO', type: 'n' },
    { key: 'urenTrajecten', label: 'Trajecten', type: 'n' },
    { key: 'urenChallenge', label: 'Challenge', type: 'n' },
    { key: 'urenInnovatie', label: 'Innovatietafel', type: 'n' },
    { key: 'urenOverig', label: 'Overig', type: 'n' },
    { key: '_totaal', label: 'Totaal', type: 'n' },
    { key: '_bedrag', label: '€ (×100)', type: 'n' },
    { key: 'datum', label: 'Datum', type: 't' },
    { key: 'interneCollega', label: 'Collega intern', type: 't' },
  ];
  const sortVal = (r, key) => {
    if (key === '_totaal') return urenTotaal(r);
    if (key === '_bedrag') return urenTotaal(r) * UURTARIEF;
    return r[key];
  };
  function setSort(key) {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortKey(key); setSortDir('asc'); }
  }

  // externe org-filter (vanuit een contact)
  useEffect(() => {
    if (externalOrg) { setFOrg(normaliseerOrg(externalOrg)); clearExternalOrg && clearExternalOrg(); }
  }, [externalOrg]);

  // organisaties (genormaliseerd → nette weergavenaam)
  const orgGroups = useMemo(() => {
    const map = new Map();
    uren.forEach(r => { const k = normaliseerOrg(r.organisatie); if (k && !map.has(k)) map.set(k, r.organisatie); });
    return [...map.entries()].map(([key, display]) => ({ key, display })).sort((a,b)=>a.display.localeCompare(b.display));
  }, [uren]);
  const collegas = useMemo(() => {
    const s = new Set();
    TEAM_NAMEN.forEach(n => s.add(n));
    uren.forEach(r => { if (r.interneCollega) s.add(r.interneCollega); });
    contacten.forEach(c => { if (c.naam) s.add(c.naam); });
    return [...s].sort();
  }, [uren, contacten]);
  const collegaFilters = useMemo(() => [...new Set(uren.map(r=>r.interneCollega).filter(Boolean))].sort(), [uren]);

  const filtered = useMemo(() => {
    const q = zoek.trim().toLowerCase();
    return uren.filter(r => {
      if (fOrg && normaliseerOrg(r.organisatie) !== fOrg) return false;
      if (fThema && r.thema !== fThema) return false;
      if (fType && r.type !== fType) return false;
      if (fCollega && r.interneCollega !== fCollega) return false;
      if (dVan && (!r.datum || r.datum < dVan)) return false;
      if (dTot && (!r.datum || r.datum > dTot)) return false;
      if (q) {
        const blob = [r.organisatie,r.thema,r.type,r.gemeente,r.verbondenPersoon,r.interneCollega,r.beschrijving].join(' ').toLowerCase();
        if (!blob.includes(q)) return false;
      }
      return true;
    });
  }, [uren, zoek, fOrg, fThema, fType, fCollega, dVan, dTot]);

  // gesorteerde lijst
  const sorted = useMemo(() => {
    const kol = KOLOMMEN.find(k => k.key === sortKey) || { type: 't' };
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      let va = sortVal(a, sortKey), vb = sortVal(b, sortKey);
      if (kol.type === 'n') { va = parseFloat(va) || 0; vb = parseFloat(vb) || 0; return (va - vb) * dir; }
      return String(va || '').localeCompare(String(vb || ''), 'nl') * dir;
    });
  }, [filtered, sortKey, sortDir]);

  // automatisch herkende duplicaten (exacte herhalingen van een eerdere regel)
  const dups = useMemo(() => duplicaatIds(uren), [uren]);
  const autoDubbelCount = dups.size;

  // dashboard-berekeningen (altijd over ALLE meetellende regels — excl. dubbel & duplicaat)
  const dash = useMemo(() => {
    const actief = uren.filter(r => !isUitgesloten(r, dups));
    const totaal = actief.reduce((s,r)=>s+urenTotaal(r),0);
    const perThema = UREN_THEMAS.map(th => actief.filter(r=>r.thema===th).reduce((s,r)=>s+urenTotaal(r),0));
    const perCat = UREN_CATS.map(c => actief.reduce((s,r)=>s+(parseFloat(r[c.key])||0),0));
    const partners = new Set(actief.filter(r=>urenTotaal(r)>0).map(r=>normaliseerOrg(r.organisatie)).filter(Boolean)).size;
    const maandMap = {};
    actief.forEach(r => { if (/^\d{4}-\d{2}/.test(r.datum)) { const m=r.datum.slice(0,7); maandMap[m]=(maandMap[m]||0)+urenTotaal(r); } });
    const maanden = Object.keys(maandMap).sort();
    const uitgesloten = uren.filter(r => isUitgesloten(r, dups)).length;
    return { totaal, perThema, perCat, partners, maanden, maandData: maanden.map(m=>maandMap[m]), uitgesloten };
  }, [uren, dups]);

  const totaalTarget = parseFloat(targets.totaal) || 0;
  const targetSet = totaalTarget > 0;
  const pct = targetSet ? Math.round((dash.totaal / totaalTarget) * 100) : 0;

  // bijdrage per partner (uren × uurtarief), excl. dubbel/duplicaat
  const perPartner = useMemo(() => {
    const map = new Map();
    uren.filter(r => !isUitgesloten(r, dups)).forEach(r => {
      const k = normaliseerOrg(r.organisatie); if (!k) return;
      if (!map.has(k)) map.set(k, { naam: r.organisatie, uren: 0, cats: {}, entries: [] });
      const p = map.get(k);
      p.uren += urenTotaal(r);
      UREN_CATS.forEach(c => { p.cats[c.key] = (p.cats[c.key] || 0) + (parseFloat(r[c.key]) || 0); });
      if (urenTotaal(r) > 0) p.entries.push({ datum: r.datum, thema: r.thema, type: r.type, uren: urenTotaal(r), beschrijving: r.beschrijving, collega: r.interneCollega });
    });
    return [...map.values()].filter(p => p.uren > 0)
      .map(p => ({ ...p, bedrag: p.uren * UURTARIEF }))
      .sort((a, b) => b.uren - a.uren);
  }, [uren, dups]);
  const totaalBedrag = dash.totaal * UURTARIEF;

  // --- Uitdraai/export op basis van de gekozen opties ---
  function exportSelectie() {
    return uren.filter(r => {
      if (expExclDubbel && isUitgesloten(r, dups)) return false;
      if (expOrg && normaliseerOrg(r.organisatie) !== expOrg) return false;
      if (expVan && (!r.datum || r.datum < expVan)) return false;
      if (expTot && (!r.datum || r.datum > expTot)) return false;
      return true;
    });
  }
  function exportAggregeer(rows) {
    const map = new Map();
    rows.forEach(r => {
      const k = normaliseerOrg(r.organisatie); if (!k) return;
      if (!map.has(k)) map.set(k, { naam: r.organisatie, uren: 0, cats: {}, entries: [] });
      const p = map.get(k);
      p.uren += urenTotaal(r);
      UREN_CATS.forEach(c => { p.cats[c.key] = (p.cats[c.key] || 0) + (parseFloat(r[c.key]) || 0); });
      p.entries.push(r);
    });
    return [...map.values()].sort((a, b) => b.uren - a.uren);
  }
  const exportBestandsnaam = (parts) => (expOrg && parts[0] ? parts[0].naam : 'alle-partners').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  function exportCSVopties() {
    const rows = exportSelectie();
    if (!rows.length) { alert('Geen urenregels in deze selectie.'); return; }
    const parts = exportAggregeer(rows);
    const bedragH = `Bijdrage (€${UURTARIEF}/uur)`;
    let csv;
    if (expNiveau === 'samenvatting') {
      const head = ['Partner', ...UREN_CATS.map(c => 'Uren ' + c.label), 'Totaal uren', ...(expBedrag ? [bedragH] : [])];
      csv = [head, ...parts.map(p => ['' + p.naam, ...UREN_CATS.map(c => p.cats[c.key] || 0), p.uren, ...(expBedrag ? [p.uren * UURTARIEF] : [])])];
      const totU = parts.reduce((s, p) => s + p.uren, 0);
      csv.push(['Totaal', ...UREN_CATS.map(c => parts.reduce((s, p) => s + (p.cats[c.key] || 0), 0)), totU, ...(expBedrag ? [totU * UURTARIEF] : [])]);
    } else {
      const head = ['Organisatie', 'Datum', 'Thema', 'Type', 'Gemeente', 'Verbonden persoon',
        ...UREN_CATS.map(c => c.label), 'Totaal uren',
        ...(expBeschrijving ? ['Beschrijving'] : []), ...(expCollega ? ['Collega intern'] : []), ...(expBedrag ? [bedragH] : [])];
      const data = [...rows].sort((a, b) => (a.organisatie || '').localeCompare(b.organisatie || '') || String(a.datum).localeCompare(String(b.datum)));
      csv = [head, ...data.map(r => [r.organisatie, r.datum, r.thema, r.type, r.gemeente, r.verbondenPersoon,
        ...UREN_CATS.map(c => parseFloat(r[c.key]) || 0), urenTotaal(r),
        ...(expBeschrijving ? [r.beschrijving] : []), ...(expCollega ? [r.interneCollega] : []), ...(expBedrag ? [urenTotaal(r) * UURTARIEF] : [])])];
    }
    downloadCSV(csv, `urenbriefje-${exportBestandsnaam(parts)}.csv`);
    setExportOpen(false);
  }
  // Printbaar urenbriefje (verantwoording), respecteert de gekozen opties
  function urenbriefjeOpties() {
    const rows = exportSelectie();
    const parts = exportAggregeer(rows);
    if (!parts.length) { alert('Geen urenregels in deze selectie.'); return; }
    const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const datum = new Date().toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' });
    const totU = parts.reduce((s, p) => s + p.uren, 0);
    const periode = (expVan || expTot) ? ` · periode ${expVan || '…'} t/m ${expTot || '…'}` : '';
    const secties = parts.map(p => {
      const catRijen = UREN_CATS.filter(c => (p.cats[c.key] || 0) > 0).map(c => `<tr><td>${esc(c.label)}</td><td class="r">${p.cats[c.key]}</td></tr>`).join('');
      const entryRijen = [...p.entries].sort((a, b) => String(a.datum).localeCompare(String(b.datum))).map(e =>
        `<tr><td>${esc(e.datum)}</td><td>${esc(e.thema)}${e.type ? ' · ' + esc(e.type) : ''}</td>${expBeschrijving ? `<td>${esc(e.beschrijving)}</td>` : ''}${expCollega ? `<td>${esc(e.interneCollega)}</td>` : ''}<td class="r">${urenTotaal(e)}</td></tr>`).join('');
      const cols = 2 + (expBeschrijving ? 1 : 0) + (expCollega ? 1 : 0);
      return `<div class="partner">
        <div class="ph"><h2>${esc(p.naam)}</h2><div class="tot">${p.uren} uur${expBedrag ? ' · <strong>' + euro(p.uren * UURTARIEF) + '</strong>' : ''}</div></div>
        <table class="cat"><thead><tr><th>Categorie</th><th class="r">Uren</th></tr></thead><tbody>${catRijen || '<tr><td colspan="2">—</td></tr>'}</tbody></table>
        <h3>Bestede tijd</h3>
        <table class="entries"><thead><tr><th>Datum</th><th>Thema/type</th>${expBeschrijving ? '<th>Beschrijving</th>' : ''}${expCollega ? '<th>Collega</th>' : ''}<th class="r">Uren</th></tr></thead><tbody>${entryRijen || `<tr><td colspan="${cols}">—</td></tr>`}</tbody></table>
      </div>`;
    }).join('');
    const html = `<!DOCTYPE html><html lang="nl"><head><meta charset="utf-8"><title>Urenbriefje — Campus Gouda</title>
      <style>@import url('${new URL('fonts/manrope.css', location.href).href}');
      *{box-sizing:border-box} body{font-family:Manrope,Arial,sans-serif;color:#0E3A5C;margin:0;padding:28px}
      .top{display:flex;align-items:center;gap:12px;border-bottom:3px solid #1A7754;padding-bottom:12px;margin-bottom:16px}
      .logo{height:40px;width:40px;border-radius:8px;background:#CAE5E0;display:flex;align-items:center;justify-content:center;font-weight:700}
      h1{font-size:19px;margin:0} .sub{font-size:12px;color:#306095}
      .partner{border:1px solid #e2e8f0;border-radius:10px;padding:14px 16px;margin-bottom:14px;page-break-inside:avoid}
      .ph{display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px solid #eef2f6;padding-bottom:6px;margin-bottom:8px}
      .ph h2{font-size:16px;margin:0} .tot{font-size:13px;color:#1A7754}
      h3{font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:#1A7754;margin:10px 0 4px}
      table{width:100%;border-collapse:collapse;font-size:12px;margin-bottom:4px}
      th{text-align:left;color:#64748b;font-weight:600;border-bottom:1px solid #e2e8f0;padding:3px 6px}
      td{padding:3px 6px;border-bottom:1px solid #f1f5f9;vertical-align:top} .r{text-align:right}
      .cat{max-width:280px}
      .printbtn{position:fixed;top:14px;right:14px;background:#1A7754;color:#fff;border:0;border-radius:8px;padding:8px 14px;font:inherit;font-size:13px;cursor:pointer}
      @media print{.printbtn{display:none}body{padding:0}}</style></head><body>
      <button class="printbtn" onclick="window.print()">Afdrukken / opslaan als PDF</button>
      <div class="top"><div class="logo">CG</div><div><h1>Campus Gouda · Urenbriefje${expOrg && parts[0] ? ' — ' + esc(parts[0].naam) : ' partners'}</h1>
      <div class="sub">Verantwoording bestede uren · ~${euro(UURTARIEF)}/uur${periode} · ${datum} · totaal ${totU} uur${expBedrag ? ' (' + euro(totU * UURTARIEF) + ')' : ''}</div></div></div>
      ${secties}</body></html>`;
    const w = window.open('', '_blank');
    if (!w) { alert('Pop-up geblokkeerd — sta pop-ups toe.'); return; }
    w.document.open(); w.document.write(html); w.document.close();
    setExportOpen(false);
  }

  function saveUur(r) {
    setUren(prev => prev.some(x=>x.id===r.id) ? prev.map(x=>x.id===r.id?voegFormulierSamen(editing, r, x):x) : [...prev, r]);
    setFormOpen(false); setEditing(null);
  }
  function delUur(id) { if (confirm('Deze urenregel verwijderen?')) setUren(prev => prev.filter(r => r.id !== id)); }
  function resetFilters() { setZoek(''); setFOrg(''); setFThema(''); setFType(''); setFCollega(''); setDVan(''); setDTot(''); }

  function handleImportExcel(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (!window.XLSX) { alert('Excel-bibliotheek nog niet geladen, probeer het zo nog eens.'); return; }
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const wb = window.XLSX.read(ev.target.result, { type: 'binary' });
        let sheetName = wb.SheetNames.find(n => n.toLowerCase().includes('overzicht 2026'))
          || wb.SheetNames.find(n => n.toLowerCase().includes('overzicht')) || wb.SheetNames[0];
        const ws = wb.Sheets[sheetName];
        const rows = window.XLSX.utils.sheet_to_json(ws, { defval: '', raw: true });
        if (!rows.length) { alert('Geen rijen in tabblad "' + sheetName + '".'); return; }
        const keys = Object.keys(rows[0]);
        const find = (...pats) => keys.find(k => { const lk = String(k).toLowerCase(); return pats.some(p => lk.includes(p)); });
        const kOrg=find('organisat'), kThema=find('thema'), kType=find('type'), kOnder=find('onderteken'),
              kGem=find('gemeente'), kPers=find('verbonden','persoon'),
              kLLO=find('llo'), kTraj=find('traject'), kChal=find('challenge'),
              kInno=find('innovatie'), kOver=find('overig'),
              kDatum=find('datum'), kColl=find('interne','collega'), kBesch=find('beschrijving','betrokkenheid'),
              kDub=find('dubbel');
        const num = (row,k) => (k && row[k] !== '' && row[k] != null) ? (parseFloat(String(row[k]).replace(',','.')) || 0) : '';
        const matchOpt = (v, opts, fallback) => { const s=String(v||'').trim(); return opts.find(o=>o.toLowerCase()===s.toLowerCase()) || fallback; };
        const mapped = rows.map(row => ({
          id: uid(),
          organisatie: String(row[kOrg]||'').trim(),
          thema: matchOpt(row[kThema], UREN_THEMAS, 'Overig'),
          type: matchOpt(row[kType], UREN_TYPES, 'Werkveld'),
          ondertekenaar: /\b(ja|x|ja\b|true|1)\b/i.test(String(row[kOnder]||'')) ? 'ja' : 'nee',
          gemeente: String(row[kGem]||'').trim(),
          verbondenPersoon: String(row[kPers]||'').trim(),
          urenLLO: num(row,kLLO), urenTrajecten: num(row,kTraj), urenChallenge: num(row,kChal),
          urenInnovatie: num(row,kInno), urenOverig: num(row,kOver),
          datum: parseExcelDatum(row[kDatum]),
          interneCollega: String(row[kColl]||'').trim(),
          beschrijving: String(row[kBesch]||'').trim(),
          dubbel: /dubbel/i.test(String(row[kDub]||'')) ? 'DUBBEL' : 'OK',
        })).filter(r => r.organisatie || urenTotaal(r) > 0);
        if (!mapped.length) { alert('Geen bruikbare urenregels gevonden in "' + sheetName + '".'); return; }
        let next;
        if (uren.length > 0) {
          const vervang = confirm(`Er zijn al ${uren.length} urenregels.\n\nOK = VERVANGEN door de ${mapped.length} geïmporteerde regels.\nAnnuleren = AANVULLEN (toevoegen).`);
          next = vervang ? mapped : [...uren, ...mapped];
        } else { next = mapped; }
        setUren(next);
        alert(`${mapped.length} urenregels geïmporteerd uit "${sheetName}".`);
      } catch (err) { alert('Kon het Excel-bestand niet inlezen: ' + err.message); }
    };
    reader.readAsBinaryString(file);
  }

  // opschoning: organisaties gegroepeerd op genormaliseerde sleutel
  const cleanupGroups = useMemo(() => {
    const map = new Map();
    uren.forEach(r => {
      const k = normaliseerOrg(r.organisatie); if (!k) return;
      if (!map.has(k)) map.set(k, new Map());
      const inner = map.get(k); inner.set(r.organisatie, (inner.get(r.organisatie)||0)+1);
    });
    return [...map.entries()]
      .map(([key, inner]) => ({ key, variants: [...inner.entries()].map(([naam,n])=>({naam,n})) }))
      .sort((a,b) => (b.variants.length - a.variants.length) || a.key.localeCompare(b.key));
  }, [uren]);
  const dubbeleSchrijfwijzen = cleanupGroups.filter(g => g.variants.length > 1).length;

  // grafiek-data
  const themaBar = {
    labels: UREN_THEMAS,
    datasets: [
      { label: 'Besteed', data: dash.perThema, backgroundColor: UREN_THEMAS.map(t=>THEMA_HEX[t]) },
      { label: 'Doel', data: UREN_THEMAS.map(t => parseFloat(targets[t]) || 0), backgroundColor: '#CBD5E1' },
    ],
  };
  const catDonut = {
    labels: UREN_CATS.map(c=>c.label),
    datasets: [{ data: dash.perCat, backgroundColor: UREN_CATS.map(c=>c.hex), borderWidth: 1, borderColor: '#fff' }],
  };
  const tijdLine = {
    labels: dash.maanden,
    datasets: [{ label: 'Uren per maand', data: dash.maandData, borderColor: '#1A7754', backgroundColor: 'rgba(26,119,84,0.12)', fill: true, tension: 0.3 }],
  };
  const baseOpts = { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { boxWidth: 12 } } } };

  return (
    <div>
      {/* Stat-kaarten */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <StatCard label="Totaal uren (excl. dubbel)" value={dash.totaal} sub={dash.uitgesloten > 0 ? `${dash.uitgesloten} regel(s) uitgesloten` : null} />
        <StatCard label="Actieve partners" value={dash.partners} sub="organisaties met >0 uur" />
        <StatCard label={`Bijdrage partners (~${euro(UURTARIEF)}/uur)`} value={euro(totaalBedrag)} sub="indicatieve waarde bestede uren" accent="text-branddark" />
        <StatCard label="Voortgang t.o.v. doel"
          value={targetSet ? `${dash.totaal} / ${totaalTarget}` : '—'}
          sub={targetSet ? `${pct}% van het totaaldoel` : 'doel nog niet ingesteld'}
          accent={targetSet ? (pct>=100?'text-brand':'text-ink') : 'text-slate-400'} />
      </div>

      {/* Grafieken */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mb-5">
        <div className="bg-white rounded-xl border border-slate-200 p-4 lg:col-span-2">
          <h3 className="font-semibold text-ink text-sm mb-2">Uren per thema vs. doel</h3>
          <div style={{height: '240px'}}><ChartCanvas type="bar" data={themaBar} options={baseOpts} /></div>
          {!targetSet && <p className="text-xs text-slate-400 mt-2">Doel nog niet ingesteld — open <strong>Doelen</strong> om targets per thema in te vullen.</p>}
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <h3 className="font-semibold text-ink text-sm mb-2">Uren per categorie</h3>
          <div style={{height: '240px'}}><ChartCanvas type="doughnut" data={catDonut} options={baseOpts} /></div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 lg:col-span-3">
          <h3 className="font-semibold text-ink text-sm mb-2">Uren over tijd (per maand)</h3>
          <div style={{height: '220px'}}>
            {dash.maanden.length ? <ChartCanvas type="line" data={tijdLine} options={baseOpts} /> : <p className="text-sm text-slate-400">Nog geen regels met een geldige datum.</p>}
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <input value={zoek} onChange={e=>setZoek(e.target.value)} placeholder="Zoek in urenregels…"
          className="flex-1 min-w-[160px] border border-slate-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40" />
        <button onClick={() => setTargetsOpen(true)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">Doelen</button>
        <button onClick={() => setBijdrageOpen(o=>!o)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">Bijdrage per partner</button>
        <button onClick={() => setCleanupOpen(o=>!o)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">
          Organisaties opschonen{dubbeleSchrijfwijzen>0 && <span className="ml-1 text-amber-600">({dubbeleSchrijfwijzen})</span>}
        </button>
        <button onClick={() => fileRef.current && fileRef.current.click()} className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">Excel-import</button>
        <input ref={fileRef} type="file" accept=".xlsx,.xls" onChange={handleImportExcel} className="hidden" />
        <button onClick={() => setExportOpen(true)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm hover:bg-slate-50" title="Uitdraai/urenbriefje maken met keuzeopties">Uitdraai / export</button>
        <span className="text-xs text-slate-500" title="Vul bij een gesprek in Contacten de duur in; die uren verschijnen hier met het label 'uit gesprek'.">Gesprekken met een duur komen hier vanzelf in.</span>
        <button onClick={() => { setEditing(leegUur()); setFormOpen(true); }} className="px-3 py-1.5 rounded-lg bg-brand text-white text-sm font-medium hover:bg-branddark">+ Nieuwe urenregel</button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 mb-3 items-center">
        <select value={fOrg} onChange={e=>setFOrg(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm max-w-[220px]">
          <option value="">Alle organisaties</option>{orgGroups.map(o=><option key={o.key} value={o.key}>{o.display}</option>)}
        </select>
        <select value={fThema} onChange={e=>setFThema(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm">
          <option value="">Alle thema's</option>{UREN_THEMAS.map(x=><option key={x}>{x}</option>)}
        </select>
        <select value={fType} onChange={e=>setFType(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm">
          <option value="">Alle types</option>{UREN_TYPES.map(x=><option key={x}>{x}</option>)}
        </select>
        <select value={fCollega} onChange={e=>setFCollega(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm">
          <option value="">Alle collega's</option>{collegaFilters.map(x=><option key={x}>{x}</option>)}
        </select>
        <label className="text-xs text-slate-500 flex items-center gap-1">van <input type="date" value={dVan} onChange={e=>setDVan(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1 text-sm" /></label>
        <label className="text-xs text-slate-500 flex items-center gap-1">tot <input type="date" value={dTot} onChange={e=>setDTot(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1 text-sm" /></label>
        <button onClick={resetFilters} className="text-sm text-slate-500 hover:text-slate-700 underline">Wissen</button>
        <span className="text-sm text-slate-400 ml-auto">{filtered.length} van {uren.length}</span>
      </div>

      {/* Opschoonpaneel */}
      {cleanupOpen && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 mb-4">
          <h3 className="font-semibold text-ink text-sm mb-2">Organisaties (gegroepeerd op genormaliseerde naam)</h3>
          <p className="text-xs text-slate-400 mb-3">Groepen met meerdere schrijfwijzen zijn gemarkeerd — pas regels handmatig aan om ze gelijk te trekken.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {cleanupGroups.map(g => (
              <div key={g.key} className={`rounded-lg border p-2 text-sm ${g.variants.length>1 ? 'border-amber-300 bg-amber-50' : 'border-slate-200'}`}>
                <div className="font-mono text-xs text-slate-400">{g.key}</div>
                {g.variants.map((v,i) => (
                  <div key={i} className="flex justify-between"><span className="text-ink">{v.naam}</span><span className="text-slate-400">{v.n}×</span></div>
                ))}
              </div>
            ))}
            {cleanupGroups.length === 0 && <p className="text-sm text-slate-400">Nog geen organisaties.</p>}
          </div>
        </div>
      )}

      {/* Bijdrage per partner */}
      {bijdrageOpen && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 mb-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <h3 className="font-semibold text-ink text-sm">Financiële bijdrage per partner (~{euro(UURTARIEF)}/uur)</h3>
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-branddark">totaal {euro(totaalBedrag)} · {dash.totaal} uur</span>
              <button onClick={() => setExportOpen(true)} className="px-3 py-1 rounded-lg bg-brand text-white text-xs font-medium hover:bg-branddark">Uitdraai / export…</button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm whitespace-nowrap">
              <thead className="bg-slate-50 text-slate-500 text-left"><tr>
                <th className="px-3 py-2 font-semibold">Partner</th>
                {UREN_CATS.map(c => <th key={c.key} className="px-3 py-2 font-semibold text-right">{c.label}</th>)}
                <th className="px-3 py-2 font-semibold text-right">Totaal</th>
                <th className="px-3 py-2 font-semibold text-right">Bijdrage (×{UURTARIEF})</th>
              </tr></thead>
              <tbody>
                {perPartner.map((p,i) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="px-3 py-2 text-ink">{p.naam}</td>
                    {UREN_CATS.map(c => <td key={c.key} className="px-3 py-2 text-right text-slate-600">{p.cats[c.key] || 0}</td>)}
                    <td className="px-3 py-2 text-right font-medium text-ink">{p.uren}</td>
                    <td className="px-3 py-2 text-right font-medium text-branddark">{euro(p.bedrag)}</td>
                  </tr>
                ))}
                {perPartner.length === 0 && <tr><td colSpan={UREN_CATS.length+3} className="px-3 py-4 text-center text-slate-400">Nog geen uren.</td></tr>}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-400 mt-2">Indicatieve waarde op basis van bestede uren × {euro(UURTARIEF)}. Dubbele/duplicaat-regels tellen niet mee. Het urenbriefje toont per partner ook de losse activiteiten (datum + beschrijving) voor verantwoording.</p>
        </div>
      )}

      {/* Lijst */}
      {autoDubbelCount > 0 && (
        <div className="mb-2 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          {autoDubbelCount} regel(s) automatisch herkend als exacte herhaling en uitgesloten van totalen/grafieken (badge "DUBBEL (auto)").
        </div>
      )}
      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="text-sm whitespace-nowrap">
          <thead className="bg-slate-50 text-slate-500 text-left">
            <tr>
              {KOLOMMEN.map(k => (
                <th key={k.key} onClick={() => setSort(k.key)} title="Klik om te sorteren"
                  className={`px-3 py-2 font-semibold cursor-pointer select-none hover:text-ink ${k.type==='n'?'text-right':''}`}>
                  {k.label}{sortKey===k.key ? (sortDir==='asc'?' ▲':' ▼') : ''}
                </th>
              ))}
              <th className="px-3 py-2 font-semibold"></th>
            </tr>
          </thead>
          <tbody>
            {sorted.map(r => {
              const auto = dups.has(r.id);
              const uit = isUitgesloten(r, dups);
              return (
                <tr key={r.id} className={`border-t border-slate-100 ${uit ? 'opacity-50 bg-slate-50' : 'hover:bg-brandlight/40'}`}>
                  <td className="px-3 py-2 font-medium text-ink">
                    <span className="flex items-center gap-1">{r.organisatie || '—'}
                      {r.bron === 'gesprek' && <Badge className="bg-sky-50 text-regio border-sky-200">uit gesprek</Badge>}
                      {isDubbel(r) && <Badge className="bg-rose-100 text-rose-700 border-rose-200">DUBBEL</Badge>}
                      {auto && !isDubbel(r) && <Badge className="bg-amber-100 text-amber-800 border-amber-200" >DUBBEL (auto)</Badge>}
                    </span>
                  </td>
                  <td className="px-3 py-2">{r.thema ? <Badge className={THEMA_KLEUR[r.thema]||THEMA_KLEUR['Overig']}>{r.thema}</Badge> : '—'}</td>
                  <td className="px-3 py-2 text-slate-600">{r.type || '—'}</td>
                  <td className="px-3 py-2 text-slate-600">{r.ondertekenaar || '—'}</td>
                  <td className="px-3 py-2 text-slate-600">{r.gemeente || '—'}</td>
                  <td className="px-3 py-2 text-slate-600">
                    {r.verbondenPersoon
                      ? (onOpenPersoon ? <button onClick={() => onOpenPersoon(r.verbondenPersoon, r.organisatie)} className="text-brand hover:underline">{r.verbondenPersoon}</button> : r.verbondenPersoon)
                      : '—'}
                  </td>
                  <td className="px-3 py-2 text-right text-slate-600">{parseFloat(r.urenLLO)||0}</td>
                  <td className="px-3 py-2 text-right text-slate-600">{parseFloat(r.urenTrajecten)||0}</td>
                  <td className="px-3 py-2 text-right text-slate-600">{parseFloat(r.urenChallenge)||0}</td>
                  <td className="px-3 py-2 text-right text-slate-600">{parseFloat(r.urenInnovatie)||0}</td>
                  <td className="px-3 py-2 text-right text-slate-600">{parseFloat(r.urenOverig)||0}</td>
                  <td className="px-3 py-2 text-right font-medium text-ink">{urenTotaal(r)}{uit && <span className="text-xs text-slate-400"> (excl.)</span>}</td>
                  <td className="px-3 py-2 text-right text-branddark">{uit ? '—' : euro(urenTotaal(r)*UURTARIEF)}</td>
                  <td className="px-3 py-2 text-slate-600">{r.datum || <span className="text-slate-300">—</span>}</td>
                  <td className="px-3 py-2 text-slate-600">{r.interneCollega || '—'}</td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    {r.bron === 'gesprek'
                      ? <button onClick={() => onOpenPersoon && onOpenPersoon(r.verbondenPersoon, r.organisatie)} className="text-xs text-brand hover:underline" title="Deze uren komen uit een gesprek; pas ze daar aan">naar gesprek</button>
                      : <>
                          <button onClick={() => { setEditing(r); setFormOpen(true); }} className="text-xs text-slate-400 hover:text-brand mr-2">bewerken</button>
                          <button onClick={() => delUur(r.id)} className="text-xs text-slate-400 hover:text-rose-600">verwijderen</button>
                        </>}
                  </td>
                </tr>
              );
            })}
            {sorted.length === 0 && <tr><td colSpan={KOLOMMEN.length+1} className="px-3 py-8 text-center text-slate-400">Geen urenregels. Voeg er een toe of importeer het Excel-bestand.</td></tr>}
          </tbody>
        </table>
      </div>

      <Modal open={formOpen} onClose={() => { setFormOpen(false); setEditing(null); }} title={editing && uren.some(r=>r.id===editing.id) ? 'Urenregel bewerken' : 'Nieuwe urenregel'} wide>
        <AndereWijziging origineel={editing} huidig={editing && uren.find(x => x.id === editing.id)} wat="deze urenregel" />
        <UurForm initial={editing || leegUur()} contacten={contacten} collegas={collegas} onSave={saveUur} onCancel={() => { setFormOpen(false); setEditing(null); }} />
      </Modal>
      <Modal open={targetsOpen} onClose={() => setTargetsOpen(false)} title="Doelstellingen (uren) instellen">
        <TargetsModal targets={targets} onSave={(t) => { setTargets(t); setTargetsOpen(false); }} onCancel={() => setTargetsOpen(false)} />
      </Modal>

      <Modal open={exportOpen} onClose={() => setExportOpen(false)} title="Uitdraai / urenbriefje maken">
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Organisatie">
              <select className={inputCls} value={expOrg} onChange={e => setExpOrg(e.target.value)}>
                <option value="">Alle partners</option>
                {orgGroups.map(o => <option key={o.key} value={o.key}>{o.display}</option>)}
              </select>
            </Field>
            <Field label="Detailniveau (voor CSV)">
              <select className={inputCls} value={expNiveau} onChange={e => setExpNiveau(e.target.value)}>
                <option value="samenvatting">Samenvatting per categorie (1 rij per partner)</option>
                <option value="regels">Alle losse urenregels</option>
              </select>
            </Field>
            <Field label="Periode van"><input type="date" className={inputCls} value={expVan} onChange={e => setExpVan(e.target.value)} /></Field>
            <Field label="Periode tot"><input type="date" className={inputCls} value={expTot} onChange={e => setExpTot(e.target.value)} /></Field>
          </div>
          <div>
            <span className="block text-xs font-semibold text-slate-600 mb-1">Opnemen</span>
            <div className="flex flex-wrap gap-x-5 gap-y-1 border border-slate-200 rounded-lg p-2 text-sm">
              <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={expBedrag} onChange={e => setExpBedrag(e.target.checked)} className="accent-brand" /> Bijdrage (€{UURTARIEF}/uur)</label>
              <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={expBeschrijving} onChange={e => setExpBeschrijving(e.target.checked)} className="accent-brand" /> Beschrijving / activiteiten</label>
              <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={expCollega} onChange={e => setExpCollega(e.target.checked)} className="accent-brand" /> Interne collega</label>
              <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={expExclDubbel} onChange={e => setExpExclDubbel(e.target.checked)} className="accent-brand" /> Dubbele/duplicaat uitsluiten</label>
            </div>
          </div>
          <p className="text-xs text-slate-400">{exportSelectie().length} urenregel(s) in deze selectie.</p>
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <button onClick={() => setExportOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">Annuleren</button>
            <button onClick={exportCSVopties} className="px-4 py-2 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">CSV downloaden</button>
            <button onClick={urenbriefjeOpties} className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-branddark">Urenbriefje (afdrukken/PDF)</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

/* ============================================================
   CHECKLIST PER TRAJECT (accordion, alleen in traject-detail)
   ============================================================ */
function TrajectChecklist({ state, onToggle }) {
  const [open, setOpen] = useState(false);
  const [openFases, setOpenFases] = useState({});
  const st = state || {};
  const { done, total } = checklistVoortgang(st);
  const pct = total ? Math.round((done / total) * 100) : 0;

  return (
    <div className="bg-white rounded-xl border border-slate-200">
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center justify-between px-4 py-3 text-left">
        <span className="font-semibold text-ink text-sm">Checklist begeleiding <span className="text-slate-400 font-normal">({done}/{total})</span></span>
        <span className="text-slate-400 text-sm">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div className="px-4 pb-4">
          {/* totale voortgangsbalk */}
          <div className="mb-3">
            <div className="flex justify-between text-xs text-slate-500 mb-1"><span>Totale voortgang</span><span>{pct}%</span></div>
            <div className="h-2 rounded-full bg-slate-100 overflow-hidden"><div className="h-full bg-brand" style={{width: pct + '%'}} /></div>
          </div>
          <div className="space-y-2">
            {CHECKLIST.map((f, fi) => {
              const dn = f.items.filter((_, ii) => st[checklistKey(fi, ii)]).length;
              const faseOpen = openFases[fi];
              const compleet = dn === f.items.length;
              return (
                <div key={fi} className="border border-slate-200 rounded-lg">
                  <button onClick={() => setOpenFases(p => ({ ...p, [fi]: !p[fi] }))} className="w-full flex items-center justify-between px-3 py-2 text-left">
                    <span className="text-sm font-medium text-ink">{f.fase}</span>
                    <span className={`text-xs ${compleet ? 'text-brand font-semibold' : 'text-slate-400'}`}>{dn}/{f.items.length}{compleet && ' ✓'} <span className="ml-1">{faseOpen ? '▾' : '▸'}</span></span>
                  </button>
                  {faseOpen && (
                    <div className="px-3 pb-2 space-y-1">
                      {f.items.map((item, ii) => {
                        const k = checklistKey(fi, ii);
                        return (
                          <label key={ii} className="flex items-start gap-2 text-sm py-0.5 cursor-pointer">
                            <input type="checkbox" checked={!!st[k]} onChange={() => onToggle(k)} className="accent-brand mt-0.5" />
                            <span className={st[k] ? 'line-through text-slate-400' : 'text-slate-700'}>{item}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================
   TAKEN, PLANNING EN OPVOLGING (nieuw in deze versie)
   ============================================================ */
const LS_MIJNNAAM = 'cgt_mijnnaam';
const LS_ALLEENMIJN = 'cgt_alleenmijn';
const NIVEAU_PILL = {
  urgent: 'bg-rose-50 text-rose-700 border-rose-200',
  binnenkort: 'bg-amber-50 text-amber-800 border-amber-200',
  dezeweek: 'bg-sky-50 text-regio border-sky-200',
  afronden: 'bg-brandlight text-branddark border-brand/30',
  checklist: 'bg-slate-100 text-slate-700 border-slate-200',
  gegevens: 'bg-slate-50 text-slate-500 border-slate-200',
};
const NIVEAU_NAAM = Object.fromEntries(CGT.NIVEAUS.map(n => [n.id, n.naam]));
const HOOFDNIVEAUS = ['urgent', 'binnenkort', 'dezeweek', 'afronden'];
const knopKlein = 'px-2.5 py-1 rounded-lg border border-slate-300 text-xs text-slate-700 hover:bg-slate-50 whitespace-nowrap';
const knopKleinPrimair = 'px-2.5 py-1 rounded-lg bg-brand text-white text-xs font-medium hover:bg-branddark whitespace-nowrap';

function NiveauPill({ niveau }) {
  return <span className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-md border whitespace-nowrap ${NIVEAU_PILL[niveau] || ''}`}>{NIVEAU_NAAM[niveau] || niveau}</span>;
}
function Keuze({ opties, waarde, onChange, leeg = '' }) {
  return (
    <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shrink-0">
      {opties.map(([v, label, actief]) => (
        <button key={v} type="button" onClick={() => onChange(waarde === v ? leeg : v)}
          className={`px-2 py-1 text-xs rounded-md transition whitespace-nowrap ${waarde === v ? (actief || 'bg-brand text-white') : 'text-slate-500 hover:text-ink hover:bg-slate-50'}`}>{label}</button>
      ))}
    </div>
  );
}
function groepNaam(g) { return [g.groepsnummer, g.titel].filter(Boolean).join(' · '); }
function bewaarBestand(naam, inhoud, type) {
  const url = URL.createObjectURL(new Blob([inhoud], { type }));
  const a = document.createElement('a'); a.href = url; a.download = naam;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function mijnNaam() { return loadLS(LS_MIJNNAAM, '') || ''; }

/* ---------- opvolging toevoegen (bijv. na het mailen van de groep) ---------- */
function OpvolgModal({ start, groepen, onSave, onClose }) {
  const [f, setF] = useState(() => ({
    groepId: start.groepId || '', tekst: start.tekst || '', moment: start.moment || '',
    herinnerOp: CGT.werkdag(CGT.addDays(CGT.vandaagISO(), start.dagen || 3)), notitie: '', outlook: false,
    voor: teamNaamVoor(mijnNaam(), TEAM_NAMEN) || mijnNaam(),
  }));
  const set = (k, v) => setF(p => ({ ...p, [k]: v }));
  const g = groepen.find(x => x.id === f.groepId);
  const snel = [['Reactie op mail over de kick-off?', 'kickoff'], ['Reactie op mail over de tussenpresentatie?', 'tussen'],
    ['Reactie op mail over de eindpresentatie?', 'eind'], ['Eindproducten ontvangen?', ''], ['Reactie van de docent?', '']];
  const dagen = [[1, 'morgen'], [2, '2 dagen'], [3, '3 dagen'], [5, '5 dagen'], [7, '1 week'], [14, '2 weken']];
  const opslaan = () => {
    if (!f.groepId || !f.tekst.trim()) return;
    const taak = CGT.nieuweTaak({ tekst: f.tekst.trim(), moment: f.moment, herinnerOp: f.herinnerOp, notitie: f.notitie.trim(), door: teamNaamVoor(mijnNaam(), TEAM_NAMEN) || mijnNaam(), voor: String(f.voor || '').trim() });
    onSave(f.groepId, taak);
    if (f.outlook && g) bewaarBestand(`herinnering-${(g.groepsnummer || 'groep').replace(/\s+/g, '-')}.ics`, CGT.icsHerinnering(g, taak), 'text/calendar;charset=utf-8');
  };
  return (
    <div className="space-y-4">
      {!start.groepId && (
        <Field label="Groep">
          <select className={inputCls} value={f.groepId} onChange={e => set('groepId', e.target.value)}>
            <option value="">Kies een groep</option>
            {groepen.filter(x => !x.gearchiveerd).map(x => <option key={x.id} value={x.id}>{groepNaam(x)}</option>)}
          </select>
        </Field>
      )}
      {start.groepId && g && <div className="text-sm text-slate-600"><span className="font-semibold text-ink">{g.groepsnummer}</span> {g.titel}</div>}
      <Field label="Wat wil je opvolgen?">
        <input className={inputCls} value={f.tekst} onChange={e => set('tekst', e.target.value)} placeholder="Bijvoorbeeld: reactie op mail over de eindpresentatie?" autoFocus />
        <div className="flex flex-wrap gap-1.5 mt-2">
          {snel.map(([t, mo]) => <button key={t} type="button" onClick={() => setF(p => ({ ...p, tekst: t, moment: mo }))} className="text-xs px-2 py-1 rounded-full border border-slate-200 text-slate-600 hover:border-brand hover:text-branddark">{t}</button>)}
        </div>
      </Field>
      <Field label="Voor wie?">
        {TEAM_NAMEN.length ? (
          <div className="flex flex-wrap gap-1.5">
            {TEAM_NAMEN.map(n => (
              <button key={n} type="button" onClick={() => set('voor', n)}
                className={'text-sm px-3 py-1 rounded-full border ' + (isZelfde(f.voor, n) ? 'bg-brand text-white border-brand' : 'border-slate-300 text-slate-600 hover:border-brand')}>{n}</button>
            ))}
          </div>
        ) : <input className={inputCls} value={f.voor} onChange={e => set('voor', e.target.value)} placeholder="naam" />}
        {f.voor && !isZelfde(f.voor, mijnNaam()) && <span className="block text-xs text-slate-500 mt-1">{f.voor} krijgt dit te zien bij Taken, onder "Voor jou".</span>}
      </Field>
      <Field label="Herinner mij">
        <div className="flex flex-wrap items-center gap-1.5">
          {dagen.map(([n, label]) => {
            const d = CGT.werkdag(CGT.addDays(CGT.vandaagISO(), n));
            return <button key={n} type="button" onClick={() => set('herinnerOp', d)} className={`text-xs px-2.5 py-1 rounded-lg border ${f.herinnerOp === d ? 'bg-brand text-white border-brand' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}>{label}</button>;
          })}
          <input type="date" className="border border-slate-300 rounded-lg px-2 py-1 text-xs" value={f.herinnerOp} onChange={e => e.target.value && set('herinnerOp', e.target.value)} />
        </div>
        <span className="block text-xs text-slate-500 mt-1">Op {CGT.datumLang(f.herinnerOp)} staat dit bovenaan bij Taken.</span>
      </Field>
      <Field label="Hoort bij">
        <select className={inputCls} value={f.moment} onChange={e => set('moment', e.target.value)}>
          <option value="">Geen moment</option>
          {CGT.MOMENTEN.map(m => <option key={m.id} value={m.id}>{m.naam}</option>)}
        </select>
        {f.moment && <span className="block text-xs text-slate-500 mt-1">Deze opvolging vinkt zichzelf af zodra de {CGT.MOMENTEN.find(m => m.id === f.moment).naam.toLowerCase()} een vaste datum heeft.</span>}
      </Field>
      <Field label="Notitie (optioneel)"><input className={inputCls} value={f.notitie} onChange={e => set('notitie', e.target.value)} /></Field>
      <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" className="accent-brand" checked={f.outlook} onChange={e => set('outlook', e.target.checked)} />Ook een herinnering in mijn Outlook-agenda zetten (downloadt een .ics-bestand)</label>
      <div className="flex justify-end gap-2 pt-1">
        <button onClick={onClose} className="px-4 py-2 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">Annuleren</button>
        <button onClick={opslaan} disabled={!f.groepId || !f.tekst.trim()} className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-branddark disabled:opacity-40">Herinnering zetten</button>
      </div>
    </div>
  );
}

/* ---------- mailknop: opent Outlook en vraagt daarna om een herinnering ---------- */
const LS_MAILPROGRAMMA = 'cgt_mailprogramma';
function mailProgramma() { return loadLS(LS_MAILPROGRAMMA, 'outlook') || 'outlook'; }
function openMail(url) {
  if (url.startsWith('mailto:')) window.location.href = url;
  else window.open(url, '_blank', 'noopener');
}
// losse knop: alle mailadressen van de studenten op het klembord, om in Outlook te plakken
function KopieerAdressenKnop({ groep, klein }) {
  const [klaar, setKlaar] = useState(false);
  const adressen = CGT.mailAdressen(groep);
  if (!adressen.length) return null;
  const kopieer = async () => {
    const tekst = adressen.join('; ');
    try { await navigator.clipboard.writeText(tekst); } catch (e) { window.prompt('Kopieer de adressen:', tekst); }
    setKlaar(true); setTimeout(() => setKlaar(false), 2500);
  };
  return <button onClick={kopieer} title={`Zet ${adressen.length} mailadressen op het klembord, gescheiden door een puntkomma, om in Outlook te plakken`}
    className={klein ? knopKlein : 'px-3 py-1.5 rounded-lg border border-slate-300 text-sm hover:bg-slate-50'}>{klaar ? `✓ ${adressen.length} adressen gekopieerd` : '📋 Kopieer mailadressen'}</button>;
}
function MailGroepKnop({ groep, voorkeur, onGemaild, klein }) {
  const [open, setOpen] = useState(false);
  const [programma, setProgramma] = useState(mailProgramma);
  const [gekopieerd, setGekopieerd] = useState(false);
  const kiesProgramma = v => { setProgramma(v); saveLS(LS_MAILPROGRAMMA, v); };
  const kopieer = async () => {
    const tekst = CGT.mailAdressen(groep).join('; ');
    try { await navigator.clipboard.writeText(tekst); } catch (e) { window.prompt('Kopieer de adressen:', tekst); }
    setGekopieerd(true); setTimeout(() => setGekopieerd(false), 2000);
  };
  const adressen = CGT.mailAdressen(groep);
  const sjablonen = voorkeur ? [CGT.MAILSJABLONEN.find(s => s.moment === voorkeur), ...CGT.MAILSJABLONEN.filter(s => s.moment !== voorkeur)].filter(Boolean) : CGT.MAILSJABLONEN;
  const mail = (sj) => {
    setOpen(false);
    openMail(CGT.mailLink(groep, sj, true, programma));
    onGemaild && onGemaild(sj);
  };
  if (!adressen.length) return <span className="text-xs text-slate-400" title="Er staan nog geen mailadressen bij de studenten van deze groep">geen mailadressen</span>;
  return (
    <span className="relative inline-block">
      <button onClick={() => setOpen(o => !o)} className={klein ? knopKlein : 'px-3 py-1.5 rounded-lg border border-slate-300 text-sm hover:bg-slate-50'}>✉ Mail groep ▾</button>
      {open && (<>
        <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
        <div className="absolute right-0 mt-1 w-72 bg-white border border-slate-200 rounded-xl shadow-lg z-20 p-2 text-sm">
          <div className="text-xs text-slate-500 px-2 py-1">Opent {programma === 'computer' ? 'je mailprogramma' : 'Outlook'} met {adressen.length} studenten{groep.docentMail ? ' en de docent in cc' : ''}. Daarna zet je een herinnering.</div>
          {sjablonen.map(sj => <button key={sj.id} onClick={() => mail(sj)} className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-brandlight/40">{sj.label}</button>)}
          <div className="border-t border-slate-100 mt-1 pt-1">
            <button onClick={kopieer} className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-brandlight/40">{gekopieerd ? '✓ Adressen gekopieerd' : 'Alleen de adressen kopiëren'}</button>
            <div className="flex items-center justify-between gap-2 px-2 pt-1 text-xs text-slate-500">
              <span>Openen in</span>
              <Keuze waarde={programma} onChange={v => v && kiesProgramma(v)} opties={[['outlook', 'Outlook', 'bg-brand text-white'], ['computer', 'Mailprogramma', 'bg-slate-200 text-slate-700']]} />
            </div>
          </div>
        </div>
      </>)}
    </span>
  );
}

/* ---------- één regel opvolging ---------- */
function OpvolgRegel({ item, metGroep, onKlaar, onUitstel, onWeg, onOpenGroep, onMail }) {
  const { groep: g, taak: t, dagen, klaar, waarom } = item;
  const sj = t.moment ? CGT.MAILSJABLONEN.find(s => s.moment === t.moment) : null;
  return (
    <div className={themaStreep(g) + ' flex flex-wrap sm:flex-nowrap items-start gap-x-3 gap-y-2 px-4 py-3'}>
      <div className="min-w-0 flex-1">
        {metGroep && <button onClick={() => onOpenGroep(g.id)} className="text-left text-xs text-slate-500 hover:underline"><span className="font-semibold text-ink">{g.groepsnummer}</span> {g.titel}</button>}
        <div className={`text-sm ${klaar ? 'line-through text-slate-400' : 'text-slate-800 font-medium'}`}>{t.tekst}</div>
        <div className="text-xs text-slate-500">
          {klaar ? waarom : t.herinnerOp ? (dagen < 0 ? <span className="text-rose-700">herinnering was {CGT.datumKort(t.herinnerOp)} ({CGT.over(dagen)})</span> : dagen === 0 ? <span className="text-amber-700">vandaag opvolgen</span> : `herinnering ${CGT.datumKort(t.herinnerOp)} (${CGT.over(dagen)})`) : ''}
          {t.voor && !isZelfde(t.voor, t.door) ? <span className={isZelfde(t.voor, mijnNaam()) ? 'text-branddark font-semibold' : ''}>{` · voor ${isZelfde(t.voor, mijnNaam()) ? 'jou' : t.voor}`}</span> : null}{t.door ? ` · gezet door ${t.door}` : ''}{t.notitie ? ` · ${t.notitie}` : ''}
        </div>
      </div>
      {!klaar && (
        <div className="flex flex-wrap gap-1.5 shrink-0">
          <button onClick={() => onKlaar(g.id, t.id)} className={knopKleinPrimair} title="Afvinken">✓ Reactie ontvangen</button>
          <button onClick={() => onUitstel(g.id, t.id, 2)} className={knopKlein}>Nog niet: +2 dagen</button>
          <button onClick={() => onUitstel(g.id, t.id, 7)} className={knopKlein}>+1 week</button>
          {onMail && CGT.mailAdressen(g).length > 0 && <button onClick={() => openMail(CGT.mailLink(g, sj, true, mailProgramma()))} className={knopKlein}>✉ Opnieuw mailen</button>}
          {onWeg && <button onClick={() => onWeg(g.id, t.id)} className="text-xs text-slate-400 hover:text-rose-600 px-1" title="Verwijderen">✕</button>}
        </div>
      )}
      {klaar && onWeg && <button onClick={() => onWeg(g.id, t.id)} className="text-xs text-slate-400 hover:text-rose-600 px-1" title="Verwijderen">✕</button>}
    </div>
  );
}

/* ---------- één regel signaal ---------- */
function SignaalRegel({ s, metGroep, onOpenGroep, onLater, onGemaild, onActie, compact }) {
  const g = s.groep;
  return (
    <div className={themaStreep(g) + ' ' + (compact ? 'flex flex-col gap-1 px-3 py-2.5' : 'flex flex-wrap sm:flex-nowrap gap-x-3 gap-y-1 px-4 py-3')}>
      <div className={compact ? '' : 'pt-0.5 w-full sm:w-[124px] shrink-0'}><NiveauPill niveau={s.niveau} /></div>
      <div className="min-w-0 flex-1">
        {metGroep && <button onClick={() => onOpenGroep(g.id)} className="text-left text-xs text-slate-500 hover:underline"><span className="font-semibold text-ink">{g.groepsnummer}</span> {g.titel}{g.contactCG ? ' · ' + g.contactCG : ''}</button>}
        <div className="text-sm font-medium text-slate-800">{s.titel}{s.looptAl && <span className="ml-2 text-[11px] font-semibold px-1.5 py-0.5 rounded bg-sky-50 text-regio border border-sky-200">opvolging loopt</span>}</div>
        <p className="text-sm text-slate-600 leading-relaxed">{s.tekst}</p>
      </div>
      <div className={compact ? 'flex flex-wrap items-center gap-1.5' : 'flex flex-wrap sm:flex-col items-start sm:items-end gap-1.5 shrink-0'}>
        {s.actie && onActie && <button onClick={() => { if (!s.actie.bevestig || confirm(s.actie.bevestig)) onActie(g.id, s.actie); }} className={knopKleinPrimair}>{s.actie.label}</button>}
        {s.moment && !s.looptAl && <MailGroepKnop groep={g} voorkeur={s.moment} klein onGemaild={sj => onGemaild(g.id, sj)} />}
        {metGroep && <button onClick={() => onOpenGroep(g.id)} className="text-xs text-brand font-medium hover:underline">Open groep</button>}
        <button onClick={() => onLater(g.id, s.regel)} className="text-xs text-slate-500 hover:text-ink" title="Een week niet tonen">Later</button>
      </div>
    </div>
  );
}

function useGroepActies(setGroepen) {
  const vandaag = CGT.vandaagISO();
  const upd = (gid, fn) => setGroepen(prev => prev.map(g => g.id === gid ? fn(g) : g));
  const zetTaak = (gid, tid, velden) => upd(gid, g => ({ ...g, taken: CGT.takenVan(g).map(t => t.id === tid ? { ...t, ...velden } : t) }));
  return {
    upd,
    voegTaakToe: (gid, taak) => upd(gid, g => ({ ...g, taken: [...CGT.takenVan(g), taak] })),
    klaar: (gid, tid) => zetTaak(gid, tid, { status: 'klaar', klaarOp: vandaag }),
    uitstel: (gid, tid, n) => zetTaak(gid, tid, { herinnerOp: CGT.werkdag(CGT.addDays(vandaag, n)) }),
    weg: (gid, tid) => { if (confirm('Deze opvolging verwijderen?')) upd(gid, g => ({ ...g, taken: CGT.takenVan(g).filter(t => t.id !== tid) })); },
    actie: (gid, a) => upd(gid, g => CGT.voerActieUit(g, a)),
    later: (gid, regel) => upd(gid, g => ({ ...g, verborgen: { ...(g.verborgen || {}), [regel]: CGT.addDays(vandaag, 7) } })),
  };
}

function Lijst({ children }) { return <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">{children}</div>; }
function Kop({ titel, sub, rechts }) {
  return (
    <div className="flex items-end justify-between gap-3 mt-6 mb-2">
      <div><h2 className="text-lg font-semibold text-ink">{titel}</h2>{sub && <p className="text-xs text-slate-500">{sub}</p>}</div>{rechts}
    </div>
  );
}

/* ============================================================
   TABBLAD TAKEN: wat moet er gebeuren?
   ============================================================ */
function TakenTab({ groepen, alleGroepen = null, alleenMijn = false, zetAlleenMijn = () => {}, setGroepen, checklist, onOpenGroep, contacten = [], setContacten, onOpenContact, welkomFoto = '' }) {
  const verlopenContacten = useMemo(() => (contacten || []).filter(c => bewaarVerlopen(c)).sort((a, b) => bewaarDatum(a).localeCompare(bewaarDatum(b))), [contacten]);
  const behoudContact = (id) => setContacten && setContacten(prev => prev.map(x => x.id === id ? { ...x, bewaarCheck: CGT.vandaagISO() } : x));
  const verwijderContact = (c) => {
    if (!setContacten) return;
    if (!confirm(`${c.naam || 'Dit contact'} (${c.organisatie || 'geen organisatie'}) verwijderen?\n\nDe uren uit gesprekken met deze persoon blijven in de urenverantwoording staan, maar zonder naam. Dit kan niet ongedaan worden gemaakt.`)) return;
    setContacten(prev => prev.filter(x => x.id !== c.id));
  };
  const [naam, setNaam] = useState(() => mijnNaam());
  const ikNaam = teamNaamVoor(naam || mijnNaam(), TEAM_NAMEN) || String(naam || mijnNaam() || '').trim();
  // berichten en toewijzingen voor jou nooit wegfilteren, ook niet uit een andere periode
  const voorJou = useMemo(() => voorJouVan(alleGroepen || groepen, ikNaam), [alleGroepen, groepen, ikNaam]);
  const markeerGezien = (x) => setGroepen(prev => prev.map(g => {
    if (g.id !== x.g.id) return g;
    if (x.soort === 'bericht') return { ...g, berichten: (g.berichten || []).map(b => b.id === x.b.id ? { ...b, gezien: { ...(b.gezien || {}), [ikNaam]: new Date().toISOString() } } : b) };
    return { ...g, taken: CGT.takenVan(g).map(t => t.id === x.t.id ? { ...t, gezienDoorVoor: true } : t) };
  }));
  const [toonOverig, setToonOverig] = useState(false);
  const [toonKlaar, setToonKlaar] = useState(false);
  const [modal, setModal] = useState(null);
  useEffect(() => saveLS(LS_MIJNNAAM, naam), [naam]);
  const acties = useGroepActies(setGroepen);
  const vandaag = CGT.vandaagISO();
  const mijn = g => !alleenMijn || !ikNaam || groepVanMij(g, ikNaam);
  const o = useMemo(() => CGT.takenOverzicht(groepen.filter(mijn), checklist, vandaag), [groepen, checklist, alleenMijn, naam]);
  const zichtbaar = o.signalen.filter(s => !s.verborgen);
  const hoofd = zichtbaar.filter(s => HOOFDNIVEAUS.includes(s.niveau));
  const overig = zichtbaar.filter(s => !HOOFDNIVEAUS.includes(s.niveau));
  const tel = id => zichtbaar.filter(s => s.niveau === id).length;
  const gemaild = (gid, sj) => setModal(startNaMail(gid, sj));
  const tegels = [
    ['Opvolgen', o.opvolgen.length, o.opvolgen.some(x => x.dagen < 0) ? 'text-rose-700' : 'text-ink'],
    ['Urgent', tel('urgent'), 'text-rose-700'], ['Binnenkort plannen', tel('binnenkort'), 'text-amber-700'],
    ['Deze week', tel('dezeweek'), 'text-regio'], ['Afronden', tel('afronden'), 'text-branddark'], ['Later gepland', o.gepland.length, 'text-slate-600'],
  ];

  return (
    <div>
      {(() => {
        const uur = new Date().getHours();
        const groet = uur < 12 ? 'Goedemorgen' : uur < 18 ? 'Goedemiddag' : 'Goedenavond';
        const voornaam = String(naam || mijnNaam() || '').trim().split(/\s+/)[0];
        const urgent = tel('urgent'), week = tel('dezeweek');
        const samen = [urgent ? urgent + ' urgent' : 'niets urgents', week ? week + ' deze week' : '', o.opvolgen.length ? o.opvolgen.length + ' op te volgen' : ''].filter(Boolean).join(' · ');
        return (
          <div className={'relative overflow-hidden rounded-2xl mb-3 ' + (welkomFoto ? 'bg-ink' : 'bg-brandlight')}>
            {welkomFoto && <img src={welkomFoto} alt="" className="absolute inset-0 w-full h-full object-cover opacity-60" />}
            <div className="relative px-5 py-6 min-h-[132px] flex flex-col justify-end">
              <h1 className={'text-2xl font-semibold ' + (welkomFoto ? 'text-white' : 'text-ink')}>{groet}{voornaam ? ', ' + voornaam : ''}</h1>
              <p className={'text-sm ' + (welkomFoto ? 'text-white' : 'text-branddark')}>{CGT.datumLang(vandaag).replace(/^./, c => c.toUpperCase())} · {samen}</p>
            </div>
          </div>
        );
      })()}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="text-sm text-slate-500">Taken: alles wat er voor de studentengroepen moet gebeuren</div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <input value={naam} onChange={e => setNaam(e.target.value)} list="cg-team" placeholder="Jouw naam (zoals bij Contact CG)" className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm w-56" />
          <label className="flex items-center gap-1.5 text-sm text-slate-600"><input type="checkbox" className="accent-brand" checked={alleenMijn} onChange={e => zetAlleenMijn(e.target.checked)} />Alleen mijn groepen</label>
          <button onClick={() => setModal({})} className="px-3 py-1.5 rounded-lg bg-brand text-white text-sm font-medium hover:bg-branddark">+ Opvolging</button>
        </div>
      </div>

      <div className="grid grid-cols-3 lg:grid-cols-6 gap-2">
        {tegels.map(([label, n, kleur]) => (
          <div key={label} className="bg-white rounded-xl border border-slate-200 px-3 py-2.5">
            <div className="text-[11px] text-slate-500 leading-tight">{label}</div>
            <div className={`text-2xl font-semibold ${n ? kleur : 'text-slate-300'}`}>{n}</div>
          </div>
        ))}
      </div>

      {voorJou.length > 0 && (<>
        <Kop titel={'Voor jou (' + voorJou.length + ')'} sub="Berichten waarin je bent getagd en opvolgingen die een collega aan jou gaf." />
        <Lijst>{voorJou.map(x => (
          <div key={(x.b || x.t).id} className={themaStreep(x.g) + ' flex flex-wrap items-start gap-x-3 gap-y-1 px-4 py-3'}>
            <div className="min-w-0 flex-1">
              <button onClick={() => onOpenGroep(x.g.id)} className="text-left text-xs text-slate-500 hover:underline"><span className="font-semibold text-ink">{x.g.groepsnummer}</span> {x.g.titel}</button>
              {x.soort === 'bericht'
                ? <div className="text-sm text-slate-800"><span className="font-medium">{x.b.door}</span> taggde je <span className="text-xs text-slate-500">({berichtTijd(x.b.tijd)})</span>: <span className="text-slate-600">{x.b.tekst}</span></div>
                : <div className="text-sm text-slate-800"><span className="font-medium">{x.t.door || 'Een collega'}</span> gaf je een opvolging: <span className="text-slate-600">{x.t.tekst}</span>{x.t.herinnerOp ? <span className="text-xs text-slate-500"> · herinnering {CGT.datumKort(x.t.herinnerOp)}</span> : null}</div>}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button onClick={() => onOpenGroep(x.g.id)} className="text-xs text-brand font-medium hover:underline">Open groep</button>
              <button onClick={() => markeerGezien(x)} className={knopKleinPrimair}>Gezien</button>
            </div>
          </div>
        ))}</Lijst>
      </>)}

      <Kop titel="Opvolgen" sub="Herinneringen die je zelf hebt gezet, bijvoorbeeld na het mailen van een groep." />
      {o.opvolgen.length === 0
        ? <div className="bg-brandlight/30 rounded-xl border border-dashed border-brandlight px-4 py-4 text-sm text-branddark">Niets op te volgen vandaag. Mail je een groep, dan zet je hier met één klik een herinnering.</div>
        : <Lijst>{o.opvolgen.map(it => <OpvolgRegel key={it.taak.id} item={it} metGroep onKlaar={acties.klaar} onUitstel={acties.uitstel} onWeg={acties.weg} onOpenGroep={onOpenGroep} onMail />)}</Lijst>}

      <Kop titel="Wat moet er gebeuren" sub="Berekend uit de planning van elke groep: presentaties die nog niet vastliggen, momenten deze week en afronding." />
      {hoofd.length === 0
        ? <div className="bg-brandlight/30 rounded-xl border border-dashed border-brandlight px-4 py-4 text-sm text-branddark">Er hoeven nu geen kick-offs of presentaties ingepland te worden.</div>
        : <Lijst>{hoofd.map(s => <SignaalRegel key={s.id} s={s} metGroep onOpenGroep={onOpenGroep} onLater={acties.later} onGemaild={gemaild} onActie={acties.actie} />)}</Lijst>}

      {overig.length > 0 && (<>
        <button onClick={() => setToonOverig(v => !v)} className="mt-4 w-full text-left rounded-xl border border-dashed border-slate-300 bg-white px-4 py-3 text-sm text-slate-600 hover:border-slate-400">
          {toonOverig ? 'Checklist en gegevens weer inklappen' : <>Daarnaast: <span className="font-medium text-ink">{tel('checklist')}× checklist loopt achter</span> en <span className="font-medium text-ink">{tel('gegevens')}× gegevens ontbreken</span>. Toon ze</>}
        </button>
        {toonOverig && <div className="mt-2"><Lijst>{overig.map(s => <SignaalRegel key={s.id} s={s} metGroep onOpenGroep={onOpenGroep} onLater={acties.later} onGemaild={gemaild} onActie={acties.actie} />)}</Lijst></div>}
      </>)}

      {verlopenContacten.length > 0 && (<>
        <Kop titel="Bewaartermijnen" sub="Contacten waarvan de bewaartermijn voorbij is (AVG). Kies per contact: behouden of verwijderen. De app verwijdert niets vanzelf." />
        <Lijst>{verlopenContacten.map(c => (
          <div key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
            <div className="min-w-0 flex-1">
              <button onClick={() => onOpenContact && onOpenContact(c.id)} className="text-sm font-medium text-ink hover:underline text-left">{c.naam || '—'}</button>
              {c.organisatie && <span className="text-xs text-slate-500"> · {c.organisatie}</span>}
              <p className="text-xs text-slate-500">{bewaarSoort(c).check ? 'Netwerkcontact: tijd voor de tweejaarlijkse check' : 'Tijdelijk contact: termijn voorbij'} · laatste contact {laatsteInteractie(c) ? datumMetJaar(laatsteInteractie(c)) : 'onbekend'}</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button onClick={() => behoudContact(c.id)} className={knopKleinPrimair} title={'Bewaren; de termijn begint opnieuw (' + (bewaarSoort(c).check ? 'over 2 jaar weer een check' : 'verwijderen over ' + (bewaarSoort(c).dagen > 200 ? '1 jaar' : 'een half jaar')) + ')'}>Behouden</button>
              <button onClick={() => verwijderContact(c)} className="px-2.5 py-1 rounded-lg border border-rose-300 text-rose-600 text-xs hover:bg-rose-50">Verwijderen</button>
            </div>
          </div>
        ))}</Lijst>
      </>)}

      {o.gepland.length > 0 && (<>
        <Kop titel="Later gepland" sub="Opvolgingen met een herinnering in de toekomst." />
        <Lijst>{o.gepland.map(it => <OpvolgRegel key={it.taak.id} item={it} metGroep onKlaar={acties.klaar} onUitstel={acties.uitstel} onWeg={acties.weg} onOpenGroep={onOpenGroep} />)}</Lijst>
      </>)}

      {o.klaar.length > 0 && (
        <div className="mt-6">
          <button onClick={() => setToonKlaar(v => !v)} className="text-sm text-slate-500 hover:text-ink">{toonKlaar ? '▾' : '▸'} Onlangs afgerond ({o.klaar.length})</button>
          {toonKlaar && <div className="mt-2"><Lijst>{o.klaar.map(it => <OpvolgRegel key={it.taak.id} item={it} metGroep onOpenGroep={onOpenGroep} onWeg={acties.weg} />)}</Lijst></div>}
        </div>
      )}

      <Modal open={!!modal} onClose={() => setModal(null)} title="Opvolging toevoegen">
        {modal && <OpvolgModal start={modal} groepen={groepen} onClose={() => setModal(null)} onSave={(gid, t) => { acties.voegTaakToe(gid, t); setModal(null); }} />}
      </Modal>
    </div>
  );
}

/* ============================================================
   GROEPSPAGINA: planning, opvolging, gegevens en checklist
   ============================================================ */
function GroepTijdlijn({ p, g }) {
  const vandaag = CGT.vandaagISO();
  if (!p.start || !p.eindDatum) return <p className="text-sm text-slate-500">Vul de kick-off (of een startdatum) en de duur in. Dan zie je hier de tijdlijn.</p>;
  const punten = [{ label: 'Start', datum: p.start, soort: 'gepland' }];
  CGT.MOMENTEN.forEach(mo => {
    const x = p.m[mo.id];
    if (x.status === 'nvt') return;
    if (x.datum && (x.status === 'gepland' || x.status === 'indicatie')) punten.push({ label: mo.naam, datum: x.datum, soort: x.status });
    else if (mo.id === 'tussen' && p.duur >= 6 && p.midden) punten.push({ label: 'Tussenpresentatie', datum: p.midden, soort: 'berekend' });
    else if (mo.id === 'eind' && p.eindBerekend) punten.push({ label: 'Eindpresentatie', datum: p.eindBerekend, soort: 'berekend' });
  });
  if (g) {
    const bz = CGT.bijzonderhedenVan(g);
    CGT.SCHOOLPRES.forEach(sp => { const x = bz[sp.id]; if (x.heeft === 'ja' && x.datum) punten.push({ label: sp.naam, datum: x.datum, soort: 'school' }); });
  }
  const datums = punten.map(x => x.datum).concat([vandaag]).sort();
  const min = datums[0], span = Math.max(1, CGT.diffDays(datums[datums.length - 1], min));
  const pos = d => Math.max(0, Math.min(100, CGT.diffDays(d, min) / span * 100));
  const stijl = { gepland: 'bg-brand border-brand', indicatie: 'bg-white border-amber-500 border-dashed', berekend: 'bg-white border-rose-400 border-dashed', school: 'bg-regio border-regio' };
  return (
    <div>
      <div className="relative h-8 mx-2">
        <div className="absolute left-0 right-0 top-3.5 h-1.5 rounded-full bg-slate-200" />
        <div className="absolute left-0 top-3.5 h-1.5 rounded-full bg-midgroen" style={{ width: pos(vandaag) + '%' }} />
        {punten.map((x, i) => <div key={i} title={`${x.label} · ${CGT.datumKort(x.datum)}`} className={`absolute top-2 w-4 h-4 -ml-2 rounded-full border-2 ${stijl[x.soort]}`} style={{ left: pos(x.datum) + '%' }} />)}
        <div className="absolute top-0 h-8 w-0.5 bg-ink" style={{ left: pos(vandaag) + '%' }} title="Vandaag" />
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs">
        {punten.map((x, i) => <span key={i} className={x.soort === 'berekend' ? 'text-rose-600' : x.soort === 'indicatie' ? 'text-amber-700' : x.soort === 'school' ? 'text-regio' : 'text-slate-600'}>
          <span className="font-medium">{x.label}</span> {CGT.datumKort(x.datum)}{x.soort === 'berekend' && ' (berekend, niet gepland)'}{x.soort === 'indicatie' && ' (indicatie)'}</span>)}
      </div>
    </div>
  );
}

function GroepPlanning({ g, p, onUpdate }) {
  const setMoment = (id, deel) => onUpdate(x => {
    const m = CGT.momentenVan(x);
    const nw = { ...m[id], ...deel };
    if ('datum' in deel && deel.datum && m[id].status === 'open') nw.status = 'gepland';
    const mo = CGT.MOMENTEN.find(y => y.id === id);
    return { ...x, momenten: { ...m, [id]: nw }, ...(mo.oudVeld ? { [mo.oudVeld]: CGT.momentTekst(nw) } : {}) };
  });
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4">
      <h3 className="font-semibold text-ink text-sm mb-3">Planning</h3>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
        <Field label="Startdatum">
          <input type="date" className={inputCls} value={g.start || ''} onChange={e => onUpdate(x => ({ ...x, start: e.target.value }))} />
          {p.startAfgeleid && <span className="block text-xs text-slate-400 mt-1">nu: {CGT.datumKort(p.start)}</span>}
        </Field>
        <Field label="Duur (weken)">
          <input type="number" min="1" max="60" className={inputCls} value={g.duurWeken ?? (CGT.duurVan(g) || '')} placeholder="bijv. 10"
            onChange={e => onUpdate(x => ({ ...x, duurWeken: e.target.value === '' ? null : Math.max(1, Math.min(60, Math.round(+e.target.value))) }))} />
        </Field>
        <Field label="Halverwege"><div className="text-sm py-2 text-slate-700">{p.midden ? CGT.datumKort(p.midden) : '—'}</div></Field>
        <Field label="Berekend einde"><div className="text-sm py-2 text-slate-700">{p.eindBerekend ? CGT.datumKort(p.eindBerekend) : '—'}</div></Field>
      </div>
      <GroepTijdlijn p={p} g={g} />
      <div className="mt-4 space-y-2">
        {CGT.MOMENTEN.map(mo => {
          const x = p.m[mo.id];
          return (
            <div key={mo.id} className="rounded-lg border border-slate-200 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-sm text-ink">{mo.naam}</span>
                {(() => {
                  const sp = mo.id === 'tussen' ? 'schoolTussen' : mo.id === 'eind' ? 'schoolEind' : '';
                  const x2 = sp ? CGT.bijzonderhedenVan(g)[sp] : null;
                  return x2 && x2.heeft === 'ja'
                    ? <span className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded px-1.5 py-0.5" title="Bij Bijzonderheden opleiding staat dat deze presentatie ook op school is">❗ ook op school vereist{x2.datum ? ' · ' + CGT.datumDM(x2.datum) : ' · datum nog onbekend'}</span>
                    : null;
                })()}
                <Keuze waarde={x.status} leeg="open" onChange={v => setMoment(mo.id, { status: v })}
                  opties={[['open', 'Open', 'bg-slate-200 text-slate-700'], ['indicatie', 'Indicatie', 'bg-amber-100 text-amber-800'], ['gepland', 'Gepland', 'bg-brand text-white'], ['nvt', 'n.v.t.', 'bg-slate-200 text-slate-700']]} />
              </div>
              {x.status !== 'nvt' && (
                <div className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] gap-2 mt-2">
                  <input type="date" className={inputCls} value={x.datum} onChange={e => setMoment(mo.id, { datum: e.target.value })} aria-label={mo.naam + ' datum'} />
                  <input className={inputCls} value={x.tijd} onChange={e => setMoment(mo.id, { tijd: e.target.value })} placeholder="tijd, bijv. 10:30–12:00" aria-label={mo.naam + ' tijd'} />
                </div>
              )}
              <input value={x.notitie} onChange={e => setMoment(mo.id, { notitie: e.target.value })} placeholder="Locatie of notitie"
                className="mt-2 w-full text-sm text-slate-600 bg-transparent border-0 border-b border-transparent hover:border-slate-200 focus:border-brand focus:outline-none px-0 py-1" />
              {x.status === 'gepland' && !x.datum && <div className="text-xs text-amber-700 mt-1">Vul een datum in, anders telt dit moment nog niet als gepland.</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function GroepChecklist({ g, p, state, onZet }) {
  const vandaag = CGT.vandaagISO();
  const st = state || {};
  const [open, setOpen] = useState(() => {
    const o = {};
    CHECKLIST.forEach((f, fi) => { const a = CGT.faseAnker(g, p, fi); o[fi] = CGT.faseVoortgang(st, fi).open > 0 && (!a || CGT.diffDays(a, vandaag) <= 21); });
    return o;
  });
  const totaal = CHECKLIST.reduce((n, f, fi) => n + CGT.faseVoortgang(st, fi).klaar, 0);
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold text-ink text-sm">Checklist begeleiding</h3>
        <span className="text-xs text-slate-500">{totaal} van {CHECKLIST_TOTAAL} klaar</span>
      </div>
      <div className="space-y-2">
        {CHECKLIST.map((f, fi) => {
          const v = CGT.faseVoortgang(st, fi), a = CGT.faseAnker(g, p, fi);
          const achter = a && v.open > 0 && CGT.diffDays(vandaag, a) > 3;
          return (
            <div key={fi} className={`rounded-lg border ${achter ? 'border-amber-300' : 'border-slate-200'}`}>
              <button onClick={() => setOpen(o => ({ ...o, [fi]: !o[fi] }))} className="w-full flex items-center gap-3 px-3 py-2 text-left">
                <span className="text-slate-400 text-xs w-3">{open[fi] ? '▾' : '▸'}</span>
                <span className="font-medium text-sm text-ink flex-1">{f.fase}</span>
                {a && <span className="text-xs text-slate-500 hidden sm:inline">{CGT.ANKERS[fi].na ? 'uiterlijk ' : ''}{CGT.datumKort(a)}</span>}
                {achter && <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">achter</span>}
                {v.open === 0 && <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-brandlight text-branddark">klaar</span>}
                {v.open > 0 && <span role="button" tabIndex={0} title="Alle open punten in deze fase afvinken"
                  onClick={e => { e.stopPropagation(); f.items.forEach((_, ii) => { if (!CGT.itemStatus(st, fi, ii)) onZet(CGT.ckey(fi, ii), true); }); }}
                  className="text-[11px] px-1.5 py-0.5 rounded border border-slate-300 text-slate-600 hover:bg-brandlight/40 hover:text-branddark">alles afvinken</span>}
                <span className="text-xs text-slate-500 w-10 text-right">{v.klaar}/{v.totaal}</span>
              </button>
              {open[fi] && (
                <ul className="px-3 pb-2">
                  {f.items.map((item, ii) => {
                    const k = CGT.ckey(fi, ii), s = CGT.itemStatus(st, fi, ii);
                    return (
                      <li key={ii} className="flex items-start gap-2.5 py-1.5 border-t border-slate-100">
                        <input type="checkbox" className="mt-0.5 w-4 h-4 accent-brand shrink-0" checked={s === 'ja'} onChange={e => onZet(k, e.target.checked ? true : undefined)} />
                        <span className={`flex-1 text-sm ${s ? 'text-slate-400' : 'text-slate-700'} ${s === 'nvt' ? 'line-through' : ''}`}>{item}</span>
                        <button onClick={() => onZet(k, s === 'nvt' ? undefined : 'nvt')} className={`text-[11px] px-1.5 py-0.5 rounded ${s === 'nvt' ? 'bg-slate-200 text-slate-700' : 'text-slate-400 hover:text-slate-700'}`}>n.v.t.</button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function GroepOpvolging({ g, setGroepen, onNieuw }) {
  const [toonKlaar, setToonKlaar] = useState(false);
  const acties = useGroepActies(setGroepen);
  const vandaag = CGT.vandaagISO();
  const m = CGT.momentenVan(g, vandaag);
  const items = CGT.takenVan(g).map(t => { const k = CGT.taakKlaar(g, t, m); return { groep: g, taak: t, klaar: k.klaar, waarom: k.waarom, dagen: CGT.diffDays(t.herinnerOp || vandaag, vandaag) }; });
  const open = items.filter(x => !x.klaar).sort((a, b) => a.dagen - b.dagen), klaar = items.filter(x => x.klaar);
  return (
    <div className="bg-white rounded-xl border border-slate-200">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 pb-2">
        <h3 className="font-semibold text-ink text-sm">Opvolging</h3>
        <div className="flex gap-2">
          <button onClick={() => onNieuw({ groepId: g.id })} className={knopKleinPrimair}>+ Opvolging</button>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-2 text-xs text-slate-500">
        <span>Laatste contact: {g.contact && g.contact.laatste ? CGT.datumKort(g.contact.laatste) : 'niet vastgelegd'}</span>
        <button onClick={() => acties.upd(g.id, x => CGT.voerActieUit(x, { soort: 'contactVandaag' }))} className={knopKlein}>✓ Contact gehad vandaag</button>
      </div>
      {open.length === 0 && <p className="px-4 pb-4 text-sm text-slate-400">Geen open opvolgingen.</p>}
      <div className="divide-y divide-slate-100">{open.map(it => <OpvolgRegel key={it.taak.id} item={it} onKlaar={acties.klaar} onUitstel={acties.uitstel} onWeg={acties.weg} onMail />)}</div>
      {klaar.length > 0 && (
        <div className="px-4 py-2 border-t border-slate-100">
          <button onClick={() => setToonKlaar(v => !v)} className="text-xs text-slate-500 hover:text-ink">{toonKlaar ? '▾' : '▸'} Afgerond ({klaar.length})</button>
          {toonKlaar && <div className="divide-y divide-slate-100 -mx-4">{klaar.map(it => <OpvolgRegel key={it.taak.id} item={it} onWeg={acties.weg} />)}</div>}
        </div>
      )}
    </div>
  );
}

// na het mailen: vraag meteen om een herinnering
function startNaMail(gid, sj) {
  return { groepId: gid, moment: sj.moment, dagen: sj.herinner,
    tekst: sj.moment ? `Reactie op mail over de ${CGT.MOMENTEN.find(m => m.id === sj.moment).naam.toLowerCase()}?` : (sj.id === 'vrij' ? '' : `Reactie op mail: ${sj.label.toLowerCase()}?`) };
}

const EIS_VOORBEELDEN = ['Beoordelingsformulier invullen door de opdrachtgever', 'Feedback geven op het conceptverslag', 'Uren of aanwezigheid aftekenen',
  'Tussentijdse beoordeling door de begeleider', 'Eindproduct goedkeuren door de opdrachtgever'];
const EIS_VOOR = ['Campus Gouda', 'Opdrachtgever', 'Studenten', 'Docent'];

function GroepBijzonderheden({ g, onUpdate }) {
  const bz = CGT.bijzonderhedenVan(g);
  const [nieuweEis, setNieuweEis] = useState('');
  const zet = (fn) => onUpdate(x => ({ ...x, bijzonderheden: fn(CGT.bijzonderhedenVan(x)) }));
  const zetPres = (id, deel) => zet(b => ({ ...b, [id]: { ...b[id], ...deel } }));
  const zetEis = (eid, deel) => zet(b => ({ ...b, eisen: b.eisen.map(e => e.id === eid ? { ...e, ...deel } : e) }));
  const voegEisToe = (tekst) => { if (!tekst.trim()) return; zet(b => ({ ...b, eisen: [...b.eisen, { id: CGT.nieuwId(), tekst: tekst.trim(), voor: '', deadline: '', klaar: false }] })); setNieuweEis(''); };
  const jaNee = [['ja', 'Ja', 'bg-brand text-white'], ['nee', 'Nee', 'bg-slate-200 text-slate-700']];
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4">
      <h3 className="font-semibold text-ink text-sm mb-3">Bijzonderheden opleiding</h3>
      <div className="space-y-3">
        {CGT.SCHOOLPRES.map(sp => {
          const x = bz[sp.id];
          return (
            <div key={sp.id} className="rounded-lg border border-slate-200 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium text-ink">{sp.naam}?</span>
                <Keuze waarde={x.heeft} onChange={v => zetPres(sp.id, { heeft: v })} opties={jaNee} />
              </div>
              {x.heeft === 'ja' && (
                <div className="mt-2 space-y-2">
                  <div className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] gap-2">
                    <input type="date" className={inputCls} value={x.datum} onChange={e => zetPres(sp.id, { datum: e.target.value })} aria-label={sp.naam + ' datum'} />
                    <input className={inputCls} value={x.tijd} onChange={e => zetPres(sp.id, { tijd: e.target.value })} placeholder="tijd, bijv. 13:00–15:00" />
                  </div>
                  <input className={inputCls} value={x.locatie} onChange={e => zetPres(sp.id, { locatie: e.target.value })} placeholder="Locatie, bijv. HU Heidelberglaan, lokaal 2.14" />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="text-slate-600">Campus Gouda aanwezig gewenst?</span>
                    <Keuze waarde={x.cg} onChange={v => zetPres(sp.id, { cg: v })} opties={jaNee} />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="text-slate-600">Opdrachtgever aanwezig gewenst?</span>
                    <Keuze waarde={x.og} onChange={v => zetPres(sp.id, { og: v })} opties={jaNee} />
                  </div>
                  {x.og === 'ja' && (
                    <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" className="accent-brand" checked={!!x.ogUitgenodigd} onChange={e => zetPres(sp.id, { ogUitgenodigd: e.target.checked })} />Opdrachtgever is uitgenodigd</label>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-4">
        <div className="text-sm font-medium text-ink mb-1">Eisen vanuit de opleiding</div>
        {bz.eisen.length === 0 && <p className="text-xs text-slate-400 mb-2">Nog geen eisen. Bijvoorbeeld een beoordelingsformulier dat de opdrachtgever moet invullen.</p>}
        <div className="space-y-2">
          {bz.eisen.map(e => (
            <div key={e.id} className={`rounded-lg border p-2 ${e.klaar ? 'border-slate-100 bg-slate-50' : 'border-slate-200'}`}>
              <div className="flex items-start gap-2">
                <input type="checkbox" className="mt-1.5 w-4 h-4 accent-brand shrink-0" checked={!!e.klaar} onChange={ev => zetEis(e.id, { klaar: ev.target.checked })} title="Afgerond" />
                <input className={`flex-1 border-0 bg-transparent text-sm px-1 py-1 focus:outline-none focus:ring-1 focus:ring-brand/40 rounded ${e.klaar ? 'line-through text-slate-400' : 'text-slate-800'}`} value={e.tekst} onChange={ev => zetEis(e.id, { tekst: ev.target.value })} />
                <button onClick={() => { if (confirm('Deze eis verwijderen?')) zet(b => ({ ...b, eisen: b.eisen.filter(x => x.id !== e.id) })); }} className="text-xs text-slate-400 hover:text-rose-600 px-1 pt-1.5" title="Verwijderen">✕</button>
              </div>
              {!e.klaar && (
                <div className="flex flex-wrap items-center gap-2 mt-1 ml-6">
                  <select className="border border-slate-300 rounded-lg px-2 py-1 text-xs" value={e.voor} onChange={ev => zetEis(e.id, { voor: ev.target.value })}>
                    <option value="">Voor wie?</option>{EIS_VOOR.map(v => <option key={v}>{v}</option>)}
                  </select>
                  <span className="text-xs text-slate-500">deadline</span>
                  <input type="date" className="border border-slate-300 rounded-lg px-2 py-1 text-xs" value={e.deadline} onChange={ev => zetEis(e.id, { deadline: ev.target.value })} />
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="flex gap-2 mt-2">
          <input className={inputCls} value={nieuweEis} onChange={e => setNieuweEis(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') voegEisToe(nieuweEis); }} placeholder="Nieuwe eis, bijv. opdrachtgever vult beoordelingsformulier in" />
          <button onClick={() => voegEisToe(nieuweEis)} className={knopKleinPrimair}>Toevoegen</button>
        </div>
        <div className="flex flex-wrap gap-1.5 mt-2">
          {EIS_VOORBEELDEN.filter(t => !bz.eisen.some(e => e.tekst === t)).map(t => (
            <button key={t} onClick={() => voegEisToe(t)} className="text-xs px-2 py-1 rounded-full border border-slate-200 text-slate-600 hover:border-brand hover:text-branddark">+ {t}</button>
          ))}
        </div>
      </div>

      <div className="mt-4">
        <div className="text-sm font-medium text-ink mb-1">Overige bijzonderheden</div>
        <textarea className={inputCls + ' resize-y'} rows="3" value={bz.notities} onChange={e => zet(b => ({ ...b, notities: e.target.value }))}
          placeholder="Bijvoorbeeld: minor met verplichte reflectieverslagen, docent wil maandelijks een update" />
      </div>
    </div>
  );
}

function GroepEvaluatie({ g, p, onUpdate }) {
  const vandaag = CGT.vandaagISO();
  const ev = g.evaluatie || {};
  const nogNiet = !(p.eind && vandaag > p.eind) && !ev.tevredenheid;
  const zet = deel => onUpdate(x => ({ ...x, evaluatie: { ...(x.evaluatie || {}), ...deel, ingevuldOp: vandaag } }));
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4">
      <h3 className="font-semibold text-ink text-sm mb-1">Afronding: evaluatie met de opdrachtgever</h3>
      <p className="text-xs text-slate-500 mb-3">{nogNiet
        ? <>Dit is aan de orde na de eindpresentatie{p.eind ? <> ({CGT.datumDM(p.eind)})</> : null}. Vraag dan kort aan de opdrachtgever hoe tevreden die is. Heeft de opdrachtgever al iets laten weten? Dan kun je het nu al invullen.</>
        : 'Kort na de eindpresentatie vragen. Zo zie je later welke opdrachtgevers tevreden zijn en terug willen komen.'}</p>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm mb-2">
        <span className="text-slate-600">Tevredenheid opdrachtgever</span>
        <Keuze waarde={ev.tevredenheid ? String(ev.tevredenheid) : ''} onChange={v => zet({ tevredenheid: v ? Number(v) : null })}
          opties={[1, 2, 3, 4, 5].map(n => [String(n), String(n), n >= 4 ? 'bg-brand text-white' : n === 3 ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-700'])} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm mb-2">
        <span className="text-slate-600">Wil opnieuw een opdracht?</span>
        <Keuze waarde={ev.opnieuw || ''} onChange={v => zet({ opnieuw: v })} opties={[['ja', 'Ja', 'bg-brand text-white'], ['misschien', 'Misschien', 'bg-amber-100 text-amber-800'], ['nee', 'Nee', 'bg-slate-200 text-slate-700']]} />
      </div>
      <input className={inputCls} value={ev.citaat || ''} onChange={e => zet({ citaat: e.target.value })} placeholder="Citaat of opmerking van de opdrachtgever (optioneel)" />
    </div>
  );
}

function GroepGegevens({ g }) {
  const kleur = { ja: 'bg-brandlight text-branddark', deels: 'bg-amber-50 text-amber-800', nee: 'bg-rose-50 text-rose-700' };
  const label = { ja: 'compleet', deels: 'deels', nee: 'ontbreekt' };
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4">
      <h3 className="font-semibold text-ink text-sm mb-2">Welke gegevens heb ik?</h3>
      <div className="divide-y divide-slate-100">
        {CGT.gegevens(g).map(x => (
          <div key={x.id} className="flex items-center justify-between gap-3 py-1.5 text-sm">
            <span className="text-slate-700">{x.naam}{x.uitleg && <span className="text-xs text-slate-400"> · {x.uitleg}</span>}</span>
            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded ${kleur[x.status]}`}>{label[x.status]}</span>
          </div>
        ))}
      </div>
      <p className="text-xs text-slate-400 mt-2">Berekend uit de studenten en de docent bij deze groep. Aanvullen doe je via Bewerken.</p>
    </div>
  );
}

/* ============================================================
   STUDENTENGROEPEN-TAB
   ============================================================ */
// ---------- semester van een studentengroep ----------
// Elk semester begin je met een nieuwe set groepen. Een groep hoort bij het semester dat erbij is gezet
// (bij de import of in het formulier); zonder dat volgt het uit de start of kick-off.
const semNaam = x => x ? 'Semester ' + x.s + ' ' + x.j + '/' + (x.j + 1) : '';
function groepSemester(g) {
  if (g && g.semester) return g.semester;
  const p = CGT.planning(g, CGT.vandaagISO());
  return semNaam(semesterVan(p.start || p.kickoff || ''));
}
const huidigSemesterNaam = () => semNaam(semesterVan(CGT.vandaagISO()));
const volgendSemesterNaam = () => semNaam(semVolgende(semesterVan(CGT.vandaagISO())));
const semesterVolgorde = n => { const m = String(n || '').match(/Semester\s*(\d)\s*(\d{4})/); return m ? +m[2] * 10 + +m[1] : 0; };
// Werkperiode: één keuze voor de hele app, per persoon. Bij het openen van de app start je in het huidige semester.
// '*' = alle periodes. Iets zonder semester telt als het huidige semester, zodat het niet verdwijnt maar ook niet overal staat.
const SS_PERIODE = 'cgt_werkperiode';
function beginPeriode() { try { return sessionStorage.getItem(SS_PERIODE) || huidigSemesterNaam(); } catch (e) { return huidigSemesterNaam(); } }
const allePeriodes = p => !p || p === '*';
const inWerkperiode = (sem, p) => allePeriodes(p) || (sem ? sem === p : p === huidigSemesterNaam());
const trajectInPeriode = (t, p) => allePeriodes(p) || ((t.semesters || []).length ? t.semesters.includes(p) : p === huidigSemesterNaam());
// ---------- uitzetten en vergeven van trajecten ----------
// Plekken = hoeveel groepen een traject kunnen oppakken. Niet ingevuld: 1, of zoveel groepen als er al gekoppeld zijn.
// Toewijzingen = aan wie het traject is beloofd: als optie (misschien) of definitief.
// Gekoppelde studentengroepen tellen als definitief. Staat er al een definitieve toewijzing, dan tellen ze niet dubbel.
const VERGEEF_STANDEN = [
  { id: 'niet',  label: 'Nog niet uitgezet',  uitleg: 'nog niet aangeboden aan het onderwijs', stijl: 'bg-slate-100 text-slate-600 border-slate-200' },
  { id: 'vrij',  label: 'Uitgezet, nog vrij', uitleg: 'aangeboden, nog niemand heeft het',      stijl: 'bg-sky-50 text-sky-800 border-sky-200' },
  { id: 'optie', label: 'Misschien vergeven', uitleg: 'iemand heeft een optie, nog niet zeker',  stijl: 'bg-amber-50 text-amber-800 border-amber-200' },
  { id: 'deels', label: 'Deels vergeven',     uitleg: 'een deel van de plekken is definitief',   stijl: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  { id: 'vol',   label: 'Definitief vergeven', uitleg: 'alle plekken zijn definitief',           stijl: 'bg-brandlight text-branddark border-brand/30' },
  { id: 'over',  label: 'Overboekt',          uitleg: 'meer groepen beloofd dan er plekken zijn', stijl: 'bg-rose-50 text-rose-700 border-rose-300' },
];
const VERGEEF_STAND = Object.fromEntries(VERGEEF_STANDEN.map(x => [x.id, x]));
const OPTIE_OUD_DAGEN = 14;
// Streefgetal: hoeveel trajecten we per semester willen matchen. Staat in de gedeelde gegevens (targets.matchStreef).
const MATCH_STREEF_STANDAARD = 36;
const matchStreefVan = (targets, p) => { if (allePeriodes(p)) return 0; const v = parseInt(((targets || {}).matchStreef || {})[p], 10); return v > 0 ? v : MATCH_STREEF_STANDAARD; };
// gematcht = er is minstens één groep aan beloofd (optie, definitief of gekoppelde groep)
function matchTelling(trajecten, standen, p, targets) {
  const inP = trajecten.filter(t => trajectInPeriode(t, p) && standen.get(t.id));
  const definitief = inP.filter(t => standen.get(t.id).definitief > 0).length;
  const gematcht = inP.filter(t => standen.get(t.id).beloofd > 0).length;
  return { streef: matchStreefVan(targets, p), definitief, optie: gematcht - definitief, gematcht };
}
// vraag bij een nieuwe match boven het streefgetal; geeft true als het mag
function streefVraag(m, wat) {
  if (!m || !m.streef || m.gematcht + 1 <= m.streef) return true;
  return confirm(`Streefgetal bereikt.\n\nHet streefgetal is ${m.streef} gematchte trajecten in deze periode. Er zijn er al ${m.gematcht}; ${wat} worden het er ${m.gematcht + 1}.\n\nGa je hier bewust overheen? Kies OK om door te gaan, of Annuleren.`);
}
const plekkenIngesteld = t => parseInt(t && t.plekken, 10) > 0;
const plekkenVan = (t, gekoppeld) => plekkenIngesteld(t) ? parseInt(t.plekken, 10) : Math.max(1, gekoppeld || 0);
const groepenVanToewijzing = x => { const n = parseInt(x && x.groepen, 10); return n > 0 ? n : 1; };
const toewijzingInPeriode = (x, p) => allePeriodes(p) || !x.semester || x.semester === p;
// hoeveel studentengroepen per traject in deze periode
function gekoppeldPerTrajectVan(groepen, p) {
  const m = new Map();
  (groepen || []).forEach(g => { if (g.trajectId && inWerkperiode(groepSemester(g), p)) m.set(g.trajectId, (m.get(g.trajectId) || 0) + 1); });
  return m;
}
function vergeefStand(t, gekoppeld, p) {
  const plekken = plekkenVan(t, gekoppeld);
  const tw = (t.toewijzingen || []).filter(x => toewijzingInPeriode(x, p));
  const defToegewezen = tw.filter(x => x.status === 'definitief').reduce((n, x) => n + groepenVanToewijzing(x), 0);
  const optie = tw.filter(x => x.status !== 'definitief').reduce((n, x) => n + groepenVanToewijzing(x), 0);
  const definitief = Math.max(defToegewezen, gekoppeld || 0);
  const beloofd = definitief + optie;
  const stand = beloofd > plekken ? 'over' : definitief >= plekken ? 'vol' : optie > 0 ? 'optie' : definitief > 0 ? 'deels' : t.uitgezetOp ? 'vrij' : 'niet';
  const vandaag = CGT.vandaagISO();
  const oudeOpties = tw.filter(x => x.status !== 'definitief' && x.datum && CGT.diffDays(vandaag, x.datum) > OPTIE_OUD_DAGEN);
  return { plekken, plekkenIngesteld: plekkenIngesteld(t), definitief, defToegewezen, optie, gekoppeld: gekoppeld || 0, beloofd, vrij: Math.max(0, plekken - beloofd), teveel: Math.max(0, beloofd - plekken), stand, toewijzingen: tw, oudeOpties,
    elders: (t.toewijzingen || []).length - tw.length };
}
function VergeefBadge({ s, klein }) {
  if (!s) return null;
  const st = VERGEEF_STAND[s.stand];
  const tal = s.stand === 'niet' ? '' : ` · ${s.definitief}${s.optie ? '+' + s.optie : ''}/${s.plekken}`;
  return <span title={st.uitleg + ` (definitief ${s.definitief}, optie ${s.optie}, plekken ${s.plekken})`}
    className={'inline-block whitespace-nowrap rounded-full border px-2 py-0.5 ' + (klein ? 'text-[11px] ' : 'text-xs ') + st.stijl}>{s.stand === 'over' ? '⚠ ' : ''}{st.label}{tal}</span>;
}

// Zijpaneel bij Trajecten: hoeveel is uitgezet, vergeven en nog vrij. Klik op een regel = filter.
function StreefBlok({ m, onWijzigStreef }) {
  if (!m.streef) return <p className="text-xs text-slate-400">Kies bovenaan een semester om het streefgetal voor gematchte trajecten te zien.</p>;
  const pct = n => Math.min(100, n / Math.max(m.streef, m.gematcht) * 100) + '%';
  const boven = m.gematcht - m.streef;
  return (
    <div className={'rounded-lg border p-3 ' + (boven > 0 ? 'border-violet-300 bg-violet-50' : boven === 0 ? 'border-brand/40 bg-brandlight' : 'border-slate-200')}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Streefgetal</span>
        <button type="button" onClick={onWijzigStreef} className="text-[11px] text-slate-400 underline" title="Streefgetal voor deze periode aanpassen">aanpassen</button>
      </div>
      <div className="text-2xl font-light text-ink tabular-nums">{m.gematcht}<span className="text-sm text-slate-400"> van {m.streef} gematcht</span></div>
      <div className="relative flex h-2.5 rounded-full overflow-hidden bg-slate-100 border border-slate-200 mt-1" role="img" aria-label={`${m.definitief} definitief en ${m.optie} in optie gematcht, streefgetal ${m.streef}`}>
        <div className="bg-brand" style={{ width: pct(m.definitief) }} />
        <div className="bg-amber-400" style={{ width: pct(m.optie) }} />
        {boven > 0 && <div className="absolute top-0 bottom-0 w-0.5 bg-violet-700" style={{ left: (m.streef / m.gematcht * 100) + '%' }} />}
      </div>
      <div className="text-[11px] text-slate-500 mt-1">{m.definitief} definitief · {m.optie} in optie · hele periode</div>
      {boven < 0 && <div className="text-xs text-slate-600 mt-1">Nog {-boven} te gaan</div>}
      {boven === 0 && <div className="text-xs font-medium text-branddark mt-1">✓ Streefgetal gehaald. Een nieuwe match vraagt eerst om bevestiging.</div>}
      {boven > 0 && <div className="text-xs font-medium text-violet-800 mt-1">{boven} boven het streefgetal (bewust)</div>}
    </div>
  );
}

function UitzetOverzicht({ lijst, standen, periode, filter, zetFilter, onOpen, onMarkeerUitgezet, match, onWijzigStreef }) {
  const tel = id => lijst.filter(t => standen.get(t.id).stand === id).length;
  const som = k => lijst.reduce((n, t) => n + standen.get(t.id)[k], 0);
  const plekken = som('plekken'), def = lijst.reduce((n, t) => n + Math.min(standen.get(t.id).definitief, standen.get(t.id).plekken), 0);
  const optie = lijst.reduce((n, t) => { const s = standen.get(t.id); return n + Math.max(0, Math.min(s.optie, s.plekken - s.definitief)); }, 0);
  const vrij = som('vrij'), teveel = som('teveel');
  const uitgezet = lijst.length - tel('niet');
  const over = lijst.filter(t => standen.get(t.id).stand === 'over');
  const oud = lijst.filter(t => standen.get(t.id).oudeOpties.length);
  const nietUitgezet = lijst.filter(t => standen.get(t.id).stand === 'niet');
  const pct = n => plekken ? (n / plekken * 100) + '%' : '0%';
  const Regel = ({ id, label, n, sterk }) => (
    <button type="button" onClick={() => zetFilter(filter === id ? '' : id)}
      className={'w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-sm text-left ' + (filter === id ? 'bg-brandlight ring-1 ring-brand/40' : 'hover:bg-slate-50')}>
      <span className="flex items-center gap-2"><span className={'w-2.5 h-2.5 rounded-full border ' + (VERGEEF_STAND[id] ? VERGEEF_STAND[id].stijl : 'bg-white border-slate-300')} />{label}</span>
      <span className={'tabular-nums ' + (sterk ? 'font-semibold text-rose-700' : 'font-medium text-slate-700')}>{n}</span>
    </button>
  );
  return (
    <aside className="bg-white rounded-xl border border-slate-200 p-4 xl:sticky xl:top-4 space-y-4" aria-label="Overzicht uitzetten en vergeven">
      <div>
        <h3 className="font-semibold text-ink text-sm">Uitzetten en vergeven</h3>
        <p className="text-xs text-slate-400">{allePeriodes(periode) ? 'Alle periodes' : periode}</p>
      </div>
      {match && <StreefBlok m={match} onWijzigStreef={onWijzigStreef} />}
      <p className="text-[11px] text-slate-400 -mb-2">Hieronder: volgt je filters</p>
      <div className="grid grid-cols-2 gap-2 text-center">
        <div className="rounded-lg bg-slate-50 py-2"><div className="text-2xl font-light text-ink tabular-nums">{uitgezet}<span className="text-sm text-slate-400">/{lijst.length}</span></div><div className="text-[11px] text-slate-500">trajecten uitgezet</div></div>
        <div className={'rounded-lg py-2 ' + (vrij ? 'bg-sky-50' : 'bg-slate-50')}><div className="text-2xl font-light text-ink tabular-nums">{vrij}</div><div className="text-[11px] text-slate-500">plekken nog vrij</div></div>
      </div>
      <div>
        <div className="flex h-3 rounded-full overflow-hidden bg-slate-100 border border-slate-200" role="img" aria-label={`${def} definitief, ${optie} optie, ${vrij} vrij van ${plekken} plekken`}>
          <div className="bg-brand" style={{ width: pct(def) }} />
          <div className="bg-amber-400" style={{ width: pct(optie) }} />
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1.5 text-[11px] text-slate-500">
          <span><span className="inline-block w-2 h-2 rounded-full bg-brand mr-1" />definitief {def}</span>
          <span><span className="inline-block w-2 h-2 rounded-full bg-amber-400 mr-1" />optie {optie}</span>
          <span><span className="inline-block w-2 h-2 rounded-full bg-slate-200 mr-1" />vrij {vrij}</span>
          <span>van {plekken} plekken</span>
        </div>
        {teveel > 0 && <p className="mt-1.5 text-xs font-medium text-rose-700">⚠ {teveel} groep(en) te veel beloofd</p>}
      </div>
      <div className="space-y-0.5">
        <Regel id="niet" label="Nog niet uitgezet" n={tel('niet')} />
        <Regel id="vrij" label="Uitgezet, nog vrij" n={tel('vrij')} />
        <Regel id="optie" label="Misschien vergeven" n={tel('optie')} />
        <Regel id="deels" label="Deels vergeven" n={tel('deels')} />
        <Regel id="vol" label="Definitief vergeven" n={tel('vol')} />
        <Regel id="over" label="Overboekt" n={tel('over')} sterk={tel('over') > 0} />
        {filter && <button type="button" onClick={() => zetFilter('')} className="text-xs text-slate-500 underline px-2 pt-1">Toon alle standen</button>}
      </div>
      {(over.length > 0 || oud.length > 0) && (
        <div className="border-t border-slate-100 pt-3 space-y-2">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Let op</div>
          {over.map(t => { const s = standen.get(t.id); return (
            <button key={t.id} type="button" onClick={() => onOpen(t.id)} className="block w-full text-left text-sm rounded-lg border border-rose-200 bg-rose-50 px-2 py-1.5 hover:bg-rose-100">
              <span className="text-rose-800 font-medium">{t.titel}</span>
              <span className="block text-xs text-rose-700">{s.beloofd} beloofd, {s.plekken} plek(ken)</span>
            </button>); })}
          {oud.map(t => { const s = standen.get(t.id); return (
            <button key={'o' + t.id} type="button" onClick={() => onOpen(t.id)} className="block w-full text-left text-sm rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5 hover:bg-amber-100">
              <span className="text-amber-900 font-medium">{t.titel}</span>
              <span className="block text-xs text-amber-800">optie {s.oudeOpties.map(x => x.aan).join(', ')} staat langer dan {OPTIE_OUD_DAGEN} dagen open</span>
            </button>); })}
        </div>
      )}
      {nietUitgezet.length > 0 && (
        <button type="button" onClick={() => onMarkeerUitgezet(nietUitgezet.map(t => t.id))}
          className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm text-slate-600 hover:bg-slate-50" title="Zet de trajecten die je nu ziet en nog niet zijn uitgezet op 'uitgezet' met de datum van vandaag">
          {nietUitgezet.length} zichtbare trajecten op uitgezet zetten
        </button>
      )}
      <p className="text-[11px] text-slate-400 leading-snug">Een plek is één studentengroep. Gekoppelde studentengroepen tellen als definitief. Zijn de plekken niet ingesteld, dan telt 1 plek (of zoveel als er al groepen gekoppeld zijn). Plekken en toewijzingen stel je in op de pagina van een traject.</p>
    </aside>
  );
}

// Blok op de trajectpagina: plekken, uitgezet, en aan wie het traject is beloofd
function UitzetBlok({ t, s, periode, contacten, onWijzig, match }) {
  const [aan, setAan] = useState('');
  const [aantal, setAantal] = useState('1');
  const [soort, setSoort] = useState('optie');
  const [notitie, setNotitie] = useState('');
  const [plekkenTekst, setPlekkenTekst] = useState(String(s.plekken));
  useEffect(() => setPlekkenTekst(String(s.plekken)), [s.plekken]);
  const sem = allePeriodes(periode) ? ((t.semesters || []).length === 1 ? t.semesters[0] : '') : periode;
  const keuzes = useMemo(() => [...new Set([
    ...tagList(t.opleidingen),
    ...(contacten || []).filter(c => c.naam && /docent|lector|begeleid|co[öo]rdinator|teacher/i.test(c.functie || '')).map(c => c.naam),
  ])].sort((a, b) => a.localeCompare(b, 'nl')), [t.opleidingen, contacten]);
  const vandaag = CGT.vandaagISO();
  const naNieuw = (lijst) => vergeefStand({ ...t, uitgezetOp: t.uitgezetOp || vandaag, toewijzingen: lijst }, s.gekoppeld, periode);
  function overboekVraag(na, wat) {
    return confirm(`Let op: overboeken.\n\nDit traject heeft ${na.plekken} plek(ken). ${wat} zijn er ${na.beloofd} groepen beloofd: ${na.teveel} te veel.\n\nKies Annuleren om het niet te doen, of OK om toch te overboeken.`);
  }
  function voegToe() {
    const naam = aan.trim();
    if (!naam) { alert('Vul in aan wie het traject wordt vergeven (opleiding of docent).'); return; }
    const nieuw = { id: uid(), aan: naam, groepen: Math.max(1, parseInt(aantal, 10) || 1), status: soort, semester: sem, datum: vandaag, door: ikVoorFilter(), notitie: notitie.trim() };
    const na = naNieuw([...(t.toewijzingen || []), nieuw]);
    if (na.teveel > s.teveel && !overboekVraag(na, 'Met deze toewijzing')) return;
    if (s.beloofd === 0 && !streefVraag(match, 'met dit traject')) return;
    onWijzig(x => ({ ...x, uitgezetOp: x.uitgezetOp || vandaag, toewijzingen: [...(x.toewijzingen || []), nieuw] }));
    setAan(''); setAantal('1'); setSoort('optie'); setNotitie('');
  }
  function zetStatus(id, status) {
    const lijst = (t.toewijzingen || []).map(x => x.id === id ? { ...x, status, datum: vandaag } : x);
    const na = naNieuw(lijst);
    if (na.teveel > s.teveel && !overboekVraag(na, 'Daarmee')) return;
    onWijzig(x => ({ ...x, toewijzingen: (x.toewijzingen || []).map(y => y.id === id ? { ...y, status, datum: vandaag } : y) }));
  }
  function haalWeg(x) {
    if (!confirm(`De ${x.status === 'definitief' ? 'definitieve toewijzing' : 'optie'} voor "${x.aan}" weghalen? De plek komt dan weer vrij.`)) return;
    onWijzig(y => ({ ...y, toewijzingen: (y.toewijzingen || []).filter(z => z.id !== x.id) }));
  }
  function bewaarPlekken() {
    const n = parseInt(plekkenTekst, 10);
    if (!(n > 0)) { setPlekkenTekst(String(s.plekken)); return; }
    if (n === s.plekken && s.plekkenIngesteld) return;
    if (n < s.beloofd && !confirm(`Er zijn al ${s.beloofd} groepen beloofd. Met ${n} plek(ken) is dit traject overboekt. Toch aanpassen?`)) { setPlekkenTekst(String(s.plekken)); return; }
    onWijzig(x => ({ ...x, plekken: String(n) }));
  }
  const st = VERGEEF_STAND[s.stand];
  const vol = s.vrij === 0;
  return (
    <div className={'bg-white rounded-xl border p-4 mb-6 ' + (s.stand === 'over' ? 'border-rose-300' : 'border-slate-200')}>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <h3 className="font-semibold text-ink text-sm">Uitzetten en vergeven{sem ? <span className="font-normal text-slate-400"> · {sem}</span> : null}</h3>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
            <VergeefBadge s={s} />
            <span className="text-slate-600">{s.definitief} definitief · {s.optie} in optie · {s.vrij} vrij van {s.plekken} plek(ken)</span>
          </div>
          {s.stand === 'over' && <p className="mt-1 text-sm text-rose-700">⚠ Er zijn {s.teveel} groep(en) meer beloofd dan er plekken zijn. Haal een optie weg of verhoog het aantal plekken.</p>}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <label className="flex items-center gap-2 text-slate-600">Plekken (groepen)
            <input type="number" min="1" value={plekkenTekst} onChange={e => setPlekkenTekst(e.target.value)} onBlur={bewaarPlekken} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
              className="w-16 border border-slate-300 rounded-lg px-2 py-1 text-sm" />
            {!s.plekkenIngesteld && <span className="text-xs text-slate-400">nog niet ingesteld</span>}
          </label>
          {t.uitgezetOp
            ? <span className="text-slate-500">Uitgezet op {datumMetJaar(t.uitgezetOp)}{!(t.toewijzingen || []).length && <button type="button" onClick={() => onWijzig(x => ({ ...x, uitgezetOp: '' }))} className="ml-2 text-xs underline">ongedaan maken</button>}</span>
            : <button type="button" onClick={() => onWijzig(x => ({ ...x, uitgezetOp: vandaag }))} className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50">Markeer als uitgezet</button>}
        </div>
      </div>
      {(s.toewijzingen.length > 0 || s.gekoppeld > 0) && (
        <div className="divide-y divide-slate-100 border-y border-slate-100 mb-3">
          {s.toewijzingen.map(x => {
            const dagen = x.datum ? CGT.diffDays(vandaag, x.datum) : 0;
            return (
              <div key={x.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <span className={'text-xs rounded-full border px-2 py-0.5 ' + (x.status === 'definitief' ? VERGEEF_STAND.vol.stijl : VERGEEF_STAND.optie.stijl)}>{x.status === 'definitief' ? 'Definitief' : 'Optie'}</span>
                <span className="font-medium text-slate-800">{x.aan}</span>
                <span className="text-slate-500">{groepenVanToewijzing(x)} groep{groepenVanToewijzing(x) === 1 ? '' : 'en'}</span>
                <span className="text-xs text-slate-400">{x.datum ? 'sinds ' + datumMetJaar(x.datum) : ''}{x.door ? ' · ' + x.door : ''}{x.semester && allePeriodes(periode) ? ' · ' + x.semester : ''}</span>
                {x.status !== 'definitief' && dagen > OPTIE_OUD_DAGEN && <span className="text-xs text-amber-800">al {dagen} dagen in optie: navragen</span>}
                {x.notitie && <span className="text-xs text-slate-500 italic">{x.notitie}</span>}
                <span className="ml-auto flex gap-2">
                  {x.status === 'definitief'
                    ? <button type="button" onClick={() => zetStatus(x.id, 'optie')} className="text-xs text-slate-500 underline">terug naar optie</button>
                    : <button type="button" onClick={() => zetStatus(x.id, 'definitief')} className="text-xs px-2 py-1 rounded-lg bg-brand text-white hover:bg-branddark">Maak definitief</button>}
                  <button type="button" onClick={() => haalWeg(x)} className="text-xs text-rose-600 underline" aria-label={'Weghalen: ' + x.aan}>weghalen</button>
                </span>
              </div>
            );
          })}
          {s.gekoppeld > 0 && <div className="py-2 text-xs text-slate-500">{s.gekoppeld} studentengroep{s.gekoppeld === 1 ? '' : 'en'} gekoppeld in deze periode: telt als definitief{s.defToegewezen ? ' (niet dubbel met de definitieve toewijzingen)' : ''}.</div>}
        </div>
      )}
      {s.elders > 0 && <p className="text-xs text-slate-400 mb-2">{s.elders} toewijzing(en) in een ander semester; kies bovenaan de periode om die te zien.</p>}
      <div className="flex flex-wrap items-end gap-2 text-sm">
        <label className="flex-1 min-w-[12rem]"><span className="block text-xs text-slate-500 mb-1">Vergeven aan (opleiding of docent)</span>
          <input list={'vergeef-' + t.id} value={aan} onChange={e => setAan(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') voegToe(); }} placeholder="bijv. ICT of naam docent" className="w-full border border-slate-300 rounded-lg px-2 py-1.5" />
          <datalist id={'vergeef-' + t.id}>{keuzes.map(k => <option key={k} value={k} />)}</datalist>
        </label>
        <label><span className="block text-xs text-slate-500 mb-1">Groepen</span>
          <input type="number" min="1" value={aantal} onChange={e => setAantal(e.target.value)} className="w-16 border border-slate-300 rounded-lg px-2 py-1.5" /></label>
        <label><span className="block text-xs text-slate-500 mb-1">Hoe zeker</span>
          <select value={soort} onChange={e => setSoort(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5" data-gewoon>
            <option value="optie">Optie (misschien)</option><option value="definitief">Definitief</option>
          </select></label>
        <label className="flex-1 min-w-[10rem]"><span className="block text-xs text-slate-500 mb-1">Notitie (optioneel)</span>
          <input value={notitie} onChange={e => setNotitie(e.target.value)} className="w-full border border-slate-300 rounded-lg px-2 py-1.5" /></label>
        <button type="button" onClick={voegToe} className={'px-3 py-1.5 rounded-lg text-sm font-medium ' + (vol ? 'border border-rose-300 text-rose-700 hover:bg-rose-50' : 'bg-brand text-white hover:bg-branddark')}
          title={vol ? 'Alle plekken zijn al beloofd: toevoegen betekent overboeken' : ''}>{vol ? 'Toevoegen (overboeken)' : '+ Vergeven'}</button>
      </div>
      {vol && s.stand !== 'over' && <p className="text-xs text-slate-500 mt-2">Alle plekken zijn beloofd. Komt er een groep bij? Verhoog dan eerst het aantal plekken.</p>}
    </div>
  );
}
function periodeKeuzesVan(groepen, trajecten) {
  const h = semesterVolgorde(huidigSemesterNaam());
  const tel = new Map();
  const plus = (naam, veld) => { if (!naam) return; const v = semesterVolgorde(naam); if (!v || v < h - 100 || v > h + 21) return; const x = tel.get(naam) || { groepen: 0, trajecten: 0 }; if (veld) x[veld]++; tel.set(naam, x); };
  [huidigSemesterNaam(), volgendSemesterNaam()].forEach(n => plus(n));
  groepen.forEach(g => plus(groepSemester(g) || huidigSemesterNaam(), 'groepen'));
  trajecten.forEach(t => ((t.semesters || []).length ? t.semesters : [huidigSemesterNaam()]).forEach(n => plus(n, 'trajecten')));
  return [...tel].map(([naam, x]) => ({ naam, ...x })).sort((a, b) => semesterVolgorde(b.naam) - semesterVolgorde(a.naam));
}
// "Alleen van mij": wie ben ik, en hoort iets bij mij? (ook bij een kleine schrijfverschil in de naam)
const ikVoorFilter = () => teamNaamVoor(mijnNaam(), TEAM_NAMEN) || String(mijnNaam() || '').trim();
const isIk = (n, ik) => !!ik && !!n && (isZelfde(n, ik) || isZelfde(teamNaamVoor(n, TEAM_NAMEN), ik));
const bevatIk = (tekst, ik) => naamLijst(tekst).some(n => isIk(n, ik));
const contactVanMij = (c, ik) => bevatIk(c.eigenaar, ik);
const trajectVanMij = (t, ik) => bevatIk(t.senior, ik) || bevatIk(t.junior, ik);
const groepVanMij = (g, ik) => { const r = cgRollenVan(g); return isIk(r.senior, ik) || isIk(r.junior, ik) || bevatIk(g.contactCG, ik); };

// ---------- wekelijkse takenmail ----------
const TAKENMAIL = 'crm-takenmail.json';
const APP_ADRES = 'https://campusgouda-crm.github.io/CRM/';
const escHtml = v => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// per collega met een mailadres: wat staat er open? (alleen collega's met minstens één open punt krijgen een mail)
function maakTakenmail(team, groepen, checklist, vandaag) {
  const actief = (groepen || []).filter(g => !g.gearchiveerd && inWerkperiode(groepSemester(g), huidigSemesterNaam()));
  const alles = CGT.takenOverzicht(actief, checklist, vandaag);
  const label = g => escHtml([g.groepsnummer, g.titel].filter(Boolean).join(' · '));
  const kort = t => { const x = String(t || '').replace(/\s+/g, ' ').trim(); return x.length > 160 ? x.slice(0, 157) + '…' : x; };
  const mails = [];
  (team || []).forEach(p => {
    const naam = String(p.naam || '').trim(), email = String(p.email || '').trim();
    if (!naam || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return;
    const berichten = voorJouVan(groepen || [], naam).filter(x => x.soort === 'bericht');
    // opvolgingen: die voor jou zijn, of zonder "voor wie" bij een groep van jou
    const opvolgen = alles.opvolgen.filter(x => x.taak.voor ? isIk(x.taak.voor, naam) : groepVanMij(x.groep, naam));
    // dezelfde punten als bovenaan Taken: dringend, binnenkort, deze week en afronden
    const sigs = alles.signalen.filter(x => !x.verborgen && !x.looptAl && HOOFDNIVEAUS.includes(x.niveau) && groepVanMij(x.groep, naam));
    const aantal = berichten.length + opvolgen.length + sigs.length;
    if (!aantal) return;
    const blok = (titel, regels) => regels.length
      ? '<h3 style="font-size:15px;color:#1A7754;margin:18px 0 6px">' + titel + ' (' + regels.length + ')</h3><ul style="margin:0;padding-left:20px">' + regels.map(r => '<li style="margin:3px 0">' + r + '</li>').join('') + '</ul>' : '';
    const html = '<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#1f2937;max-width:640px">'
      + '<p>Hoi ' + escHtml(naam) + ',</p><p>Dit staat er voor je open in het Campus Gouda CRM.</p>'
      + blok('Berichten voor jou', berichten.map(x => '<b>' + label(x.g) + '</b>: ' + escHtml(x.b.door || '') + ' schreef: ' + escHtml(kort(x.b.tekst))))
      + blok('Opvolgen', opvolgen.map(x => '<b>' + label(x.groep) + '</b>: ' + escHtml(kort(x.taak.tekst)) + (x.taak.door && !isIk(x.taak.door, naam) ? ' <span style="color:#6b7280">(van ' + escHtml(x.taak.door) + ')</span>' : '')))
      + [['urgent', 'Dringend'], ['binnenkort', 'Binnenkort regelen'], ['dezeweek', 'Deze week'], ['afronden', 'Afronden']].map(([nv, kop]) => blok(kop, sigs.filter(x => x.niveau === nv).map(x => '<b>' + label(x.groep) + '</b>: ' + escHtml(x.titel) + (x.tekst ? '<br><span style="color:#6b7280;font-size:13px">' + escHtml(kort(x.tekst)) + '</span>' : '')))).join('')
      + '<p style="margin-top:20px"><a href="' + APP_ADRES + '" style="color:#1A7754">Open het CRM</a></p>'
      + '<p style="color:#6b7280;font-size:12px">Stand van ' + escHtml(CGT.datumDM ? CGT.datumDM(vandaag) : vandaag) + '. Je krijgt deze mail elke vrijdag, alleen als er iets openstaat. Je mailadres staat bij Team en rollen in het CRM.</p></div>';
    mails.push({ naam, email, aantal, onderwerp: 'Je open taken in het Campus Gouda CRM (' + aantal + ')', html });
  });
  return mails;
}

// ============================================================
// EVALUATIES EN VERBETERREGISTER
// ============================================================
const EVAL_SOORTEN = ['Innovatietraject', 'LLO', 'Challenge'];
const EVAL_WIE = ['Opdrachtgever', 'Studenten', 'Onderwijs'];
const VERBETER_STATUS = ['Open', 'Bezig', 'Doorgevoerd', 'Niet doen'];
const VERBETER_VOOR = ['Alles', 'Innovatietrajecten', 'LLO', 'Challenges'];
const VOOR_VAN_SOORT = { Innovatietraject: 'Innovatietrajecten', LLO: 'LLO', Challenge: 'Challenges' };
const STATUS_STIJL = { Open: 'bg-amber-50 text-amber-800 border-amber-200', Bezig: 'bg-sky-50 text-sky-800 border-sky-200', Doorgevoerd: 'bg-brandlight text-branddark border-brand/30', 'Niet doen': 'bg-slate-100 text-slate-500 border-slate-200' };
const nieuweEvaluatie = start => window.dispatchEvent(new CustomEvent('cg-nieuwe-evaluatie', { detail: start || {} }));
const getalNL = x => (Math.round(x * 10) / 10).toLocaleString('nl-NL');
// eigen evaluaties plus de cijfers van opdrachtgevers die bij "Afronding" van een groep staan
function alleEvaluaties(evaluaties, groepen) {
  const uitGroep = (groepen || []).filter(g => g.evaluatie && g.evaluatie.tevredenheid).map(g => {
    const p = CGT.planning(g, CGT.vandaagISO());
    return { id: 'groep:' + g.id, bron: 'groep', soort: 'Innovatietraject', perspectief: 'Opdrachtgever', cijfer: Number(g.evaluatie.tevredenheid), datum: g.evaluatie.ingevuldOp || p.eindDatum || '', groepId: g.id, trajectId: g.trajectId || '', goed: g.evaluatie.citaat || '', beter: '', door: '' };
  });
  return [...(evaluaties || []), ...uitGroep].sort((a, b) => String(b.datum || '').localeCompare(String(a.datum || '')));
}
function evaluatieOnderwerp(e, { trajecten = [], groepen = [], contacten = [] }) {
  const g = e.groepId && groepen.find(x => x.id === e.groepId);
  const t = e.trajectId && trajecten.find(x => x.id === e.trajectId);
  const c = e.contactId && contacten.find(x => x.id === e.contactId);
  const wat = g ? [g.groepsnummer, g.titel].filter(Boolean).join(' · ') : t ? t.titel : (e.activiteit || '');
  const wie = c ? c.naam + (c.organisatie ? ' (' + c.organisatie + ')' : '') : (e.organisatie || '');
  return [wat, wie].filter(Boolean).join(' — ') || '—';
}
// gemiddelde per wie (opdrachtgever, studenten, onderwijs) en per soort
function TevredenTabel({ lijst }) {
  const cel = (wie, soort) => { const r = lijst.filter(e => e.cijfer && (!wie || e.perspectief === wie) && (!soort || e.soort === soort)); return r.length ? { gem: r.reduce((n, e) => n + Number(e.cijfer), 0) / r.length, n: r.length } : null; };
  const toon = x => x ? <><span className="font-semibold text-ink">{getalNL(x.gem)}</span><span className="text-xs text-slate-400"> /5 · {x.n}</span></> : <span className="text-slate-300">—</span>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="text-left text-slate-500"><th className="py-1.5 pr-3 font-medium">Tevredenheid van</th>{EVAL_SOORTEN.map(x => <th key={x} className="py-1.5 px-2 font-medium">{x === 'Innovatietraject' ? 'Innovatietrajecten' : x === 'Challenge' ? 'Challenges' : x}</th>)}<th className="py-1.5 px-2 font-medium">Alles</th></tr></thead>
        <tbody className="divide-y divide-slate-100">
          {EVAL_WIE.map(w => <tr key={w}><td className="py-1.5 pr-3 text-slate-700">{w === 'Onderwijs' ? 'Onderwijs (docenten)' : w === 'Opdrachtgever' ? 'Opdrachtgevers' : w}</td>{EVAL_SOORTEN.map(x => <td key={x} className="py-1.5 px-2">{toon(cel(w, x))}</td>)}<td className="py-1.5 px-2">{toon(cel(w, ''))}</td></tr>)}
          <tr className="border-t border-slate-200"><td className="py-1.5 pr-3 font-medium text-ink">Alles</td>{EVAL_SOORTEN.map(x => <td key={x} className="py-1.5 px-2">{toon(cel('', x))}</td>)}<td className="py-1.5 px-2">{toon(cel('', ''))}</td></tr>
        </tbody>
      </table>
      <p className="text-xs text-slate-400 mt-1">Gemiddeld cijfer (1–5) · aantal evaluaties.</p>
    </div>
  );
}
function EvaluatieForm({ initial, trajecten, groepen, contacten, onSave, onCancel }) {
  const [f, setF] = useState(() => ({ soort: 'Innovatietraject', perspectief: 'Opdrachtgever', datum: CGT.vandaagISO(), cijfer: '', aantal: '', trajectId: '', groepId: '', activiteit: '', contactId: '', organisatie: '', goed: '', beter: '', door: ikVoorFilter(), ...initial, id: initial.id || uid() }));
  const set = k => e => setF(p => ({ ...p, [k]: e.target.value }));
  const isTraject = f.soort === 'Innovatietraject';
  const trajectKeuzes = useMemo(() => [...trajecten].filter(t => t.titel).sort((a, b) => a.titel.localeCompare(b.titel, 'nl')), [trajecten]);
  const groepKeuzes = useMemo(() => groepen.filter(g => !f.trajectId || g.trajectId === f.trajectId).sort((a, b) => String(a.groepsnummer).localeCompare(String(b.groepsnummer), 'nl', { numeric: true })), [groepen, f.trajectId]);
  const contactKeuzes = useMemo(() => [...contacten].filter(c => c.naam).sort((a, b) => a.naam.localeCompare(b.naam, 'nl')), [contacten]);
  const cijferOk = f.cijfer === '' || (Number(String(f.cijfer).replace(',', '.')) >= 1 && Number(String(f.cijfer).replace(',', '.')) <= 5);
  const genoeg = (f.cijfer !== '' || f.goed.trim() || f.beter.trim()) && cijferOk;
  const opslaan = () => {
    const c = contacten.find(x => x.id === f.contactId);
    const g = groepen.find(x => x.id === f.groepId);
    onSave({ ...f, cijfer: f.cijfer === '' ? null : Math.round(Number(String(f.cijfer).replace(',', '.')) * 10) / 10, aantal: f.aantal === '' ? null : Number(f.aantal),
      trajectId: isTraject ? (f.trajectId || (g && g.trajectId) || '') : '', groepId: isTraject ? f.groepId : '', activiteit: isTraject ? '' : f.activiteit.trim(),
      organisatie: (c && c.organisatie) || f.organisatie.trim(), goed: f.goed.trim(), beter: f.beter.trim(), aangemaakt: f.aangemaakt || new Date().toISOString() });
  };
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <Field label="Soort"><select className={inputCls} value={f.soort} onChange={set('soort')}>{EVAL_SOORTEN.map(x => <option key={x}>{x}</option>)}</select></Field>
      <Field label="Tevredenheid van"><select className={inputCls} value={f.perspectief} onChange={set('perspectief')}>{EVAL_WIE.map(x => <option key={x} value={x}>{x === 'Onderwijs' ? 'Onderwijs (docenten)' : x}</option>)}</select></Field>
      {isTraject ? <>
        <Field label="Traject"><select className={inputCls} value={f.trajectId} onChange={e => setF(p => ({ ...p, trajectId: e.target.value, groepId: '' }))}><option value="">— kies —</option>{trajectKeuzes.map(t => <option key={t.id} value={t.id}>{t.titel}</option>)}</select></Field>
        <Field label="Studentengroep (optioneel)"><select className={inputCls} value={f.groepId} onChange={set('groepId')}><option value="">— geen —</option>{groepKeuzes.map(g => <option key={g.id} value={g.id}>{[g.groepsnummer, g.titel].filter(Boolean).join(' · ')}</option>)}</select></Field>
      </> : <Field label={f.soort === 'LLO' ? 'Naam van de LLO-activiteit' : 'Naam van de challenge'} full><input className={inputCls} value={f.activiteit} onChange={set('activiteit')} placeholder={f.soort === 'LLO' ? 'bijv. leergang data-analyse' : 'bijv. challenge bodemdaling'} /></Field>}
      <Field label="Partner / contact (optioneel)"><select className={inputCls} value={f.contactId} onChange={set('contactId')}><option value="">— geen —</option>{contactKeuzes.map(c => <option key={c.id} value={c.id}>{c.naam}{c.organisatie ? ' · ' + c.organisatie : ''}</option>)}</select></Field>
      <Field label="Datum"><input type="date" className={inputCls} value={f.datum} onChange={set('datum')} /></Field>
      <Field label="Cijfer (1–5)"><input className={inputCls + (cijferOk ? '' : ' border-rose-400')} inputMode="decimal" value={f.cijfer ?? ''} onChange={set('cijfer')} placeholder="bijv. 4 of 4,2" /></Field>
      <Field label="Aantal deelnemers (bij een enquête)"><input className={inputCls} type="number" min="1" value={f.aantal ?? ''} onChange={set('aantal')} placeholder="optioneel" /></Field>
      <Field label="Wat ging goed?" full><textarea className={inputCls + ' h-20'} value={f.goed} onChange={set('goed')} /></Field>
      <Field label="Wat kan beter?" full><textarea className={inputCls + ' h-20'} value={f.beter} onChange={set('beter')} placeholder="Hier maak je later met één klik een verbeterpunt van" /></Field>
      <Field label="Ingevuld door"><select className={inputCls} value={f.door} onChange={set('door')}><option value="">—</option>{[...new Set([...TEAM_NAMEN, f.door].filter(Boolean))].map(n => <option key={n}>{n}</option>)}</select></Field>
      <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-slate-100">
        <button type="button" onClick={onCancel} className="px-4 py-2 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">Annuleren</button>
        <button type="button" onClick={opslaan} disabled={!genoeg} className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-branddark disabled:opacity-40">Opslaan</button>
      </div>
    </div>
  );
}
function VerbeterForm({ initial, onSave, onCancel }) {
  const [f, setF] = useState(() => ({ titel: '', toelichting: '', geldtVoor: 'Alles', actie: '', eigenaar: ikVoorFilter(), status: 'Open', datum: CGT.vandaagISO(), evaluatieId: '', ...initial, id: initial.id || uid() }));
  const set = k => e => setF(p => ({ ...p, [k]: e.target.value }));
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <Field label="Les of verbeterpunt" full><input className={inputCls} value={f.titel} onChange={set('titel')} placeholder="bijv. Tussenpresentatie eerder vastleggen met de opdrachtgever" /></Field>
      <Field label="Toelichting" full><textarea className={inputCls + ' h-20'} value={f.toelichting} onChange={set('toelichting')} /></Field>
      <Field label="Geldt voor"><select className={inputCls} value={f.geldtVoor} onChange={set('geldtVoor')}>{VERBETER_VOOR.map(x => <option key={x}>{x}</option>)}</select></Field>
      <Field label="Status"><select className={inputCls} value={f.status} onChange={set('status')}>{VERBETER_STATUS.map(x => <option key={x}>{x}</option>)}</select></Field>
      <Field label="Actie (wat gaan we doen?)" full><input className={inputCls} value={f.actie} onChange={set('actie')} /></Field>
      <Field label="Eigenaar"><select className={inputCls} value={f.eigenaar} onChange={set('eigenaar')}><option value="">—</option>{[...new Set([...TEAM_NAMEN, f.eigenaar].filter(Boolean))].map(n => <option key={n}>{n}</option>)}</select></Field>
      <Field label="Datum"><input type="date" className={inputCls} value={f.datum} onChange={set('datum')} /></Field>
      <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-slate-100">
        <button type="button" onClick={onCancel} className="px-4 py-2 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">Annuleren</button>
        <button type="button" onClick={() => onSave({ ...f, titel: f.titel.trim(), toelichting: f.toelichting.trim(), actie: f.actie.trim(), aangemaakt: f.aangemaakt || new Date().toISOString() })} disabled={!f.titel.trim()} className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-branddark disabled:opacity-40">Opslaan</button>
      </div>
    </div>
  );
}
function EvaluatiesTab({ evaluaties, setEvaluaties, verbeterpunten, setVerbeterpunten, groepen, trajecten, contacten, periode = '*', mijn = '' }) {
  const [deel, setDeelState] = useState(() => loadLS('cgt_evaluaties_deel', 'evaluaties') || 'evaluaties');
  const setDeel = d => { setDeelState(d); saveLS('cgt_evaluaties_deel', d); };
  const [fSoort, setFSoort] = useState(''), [fWie, setFWie] = useState('');
  const [fStatus, setFStatus] = useState('nietklaar'), [fVoor, setFVoor] = useState('');
  const [verbeter, setVerbeter] = useState(null);
  const lookups = { trajecten, groepen, contacten };
  const alle = useMemo(() => alleEvaluaties(evaluaties, groepen), [evaluaties, groepen]);
  const inPeriodeE = e => inWerkperiode(e.datum ? semNaam(semesterVan(e.datum)) : '', periode);
  const zichtbaar = alle.filter(e => inPeriodeE(e) && (!fSoort || e.soort === fSoort) && (!fWie || e.perspectief === fWie));
  const punten = verbeterpunten.filter(v => (fStatus === 'nietklaar' ? !['Doorgevoerd', 'Niet doen'].includes(v.status) : !fStatus || v.status === fStatus) && (!fVoor || v.geldtVoor === fVoor || v.geldtVoor === 'Alles') && (!mijn || isIk(v.eigenaar, mijn)))
    .sort((a, b) => VERBETER_STATUS.indexOf(a.status) - VERBETER_STATUS.indexOf(b.status) || String(b.datum).localeCompare(String(a.datum)));
  const bewaarPunt = v => { setVerbeterpunten(prev => prev.some(x => x.id === v.id) ? prev.map(x => x.id === v.id ? v : x) : [...prev, v]); setVerbeter(null); };
  const kort = t => { const x = String(t || '').replace(/\s+/g, ' ').trim(); return x.length > 90 ? x.slice(0, 87) + '…' : x; };
  const telStatus = st => verbeterpunten.filter(v => v.status === st).length;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div>
          <h1 className="text-2xl font-light text-ink">Evaluaties</h1>
          <p className="text-sm text-slate-500">Hoe tevreden zijn opdrachtgevers, studenten en het onderwijs, en wat leren we ervan? Voor innovatietrajecten, LLO en challenges.</p>
        </div>
        <div className="ml-auto flex gap-1 rounded-lg border border-slate-200 bg-white p-1">
          {[['evaluaties', '⭐ Evaluaties'], ['verbeter', '🛠 Verbeterregister']].map(([w, l]) => (
            <button key={w} type="button" onClick={() => setDeel(w)} aria-pressed={deel === w} className={'px-3 py-1.5 rounded-md text-sm ' + (deel === w ? 'bg-brand text-white' : 'text-slate-600 hover:bg-slate-50')}>{l}</button>
          ))}
        </div>
      </div>

      {deel === 'evaluaties' ? <>
        <div className="bg-white rounded-xl border border-slate-200 p-4"><TevredenTabel lijst={zichtbaar} /></div>
        <div className="flex flex-wrap gap-2 items-center">
          <select value={fSoort} onChange={e => setFSoort(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm"><option value="">Alle soorten</option>{EVAL_SOORTEN.map(x => <option key={x}>{x}</option>)}</select>
          <select value={fWie} onChange={e => setFWie(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm"><option value="">Tevredenheid van iedereen</option>{EVAL_WIE.map(x => <option key={x}>{x}</option>)}</select>
          <span className="text-sm text-slate-400">{zichtbaar.length} van {alle.length}</span>
          <button type="button" onClick={() => nieuweEvaluatie({})} className="ml-auto px-3 py-1.5 rounded-lg bg-brand text-white text-sm font-medium hover:bg-branddark">+ Evaluatie</button>
        </div>
        {zichtbaar.length === 0
          ? <p className="text-sm text-slate-400 bg-white rounded-xl border border-slate-200 p-6 text-center">Nog geen evaluaties in deze periode. Klik op <strong>+ Evaluatie</strong>, of gebruik de knop bij een traject, groep of contact.</p>
          : <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
            {zichtbaar.map(e => (
              <div key={e.id} className="p-3 flex flex-wrap gap-x-4 gap-y-1 items-start">
                <div className="w-24 shrink-0 text-sm text-slate-500">{e.datum ? CGT.datumDM(e.datum) + ' ' + e.datum.slice(0, 4) : '—'}</div>
                <div className="flex-1 min-w-[220px]">
                  <div className="text-sm"><Badge className="bg-slate-100 text-slate-700 border-slate-200">{e.soort}</Badge> <span className="text-slate-500">{e.perspectief}</span> · <span className="text-ink">{evaluatieOnderwerp(e, lookups)}</span></div>
                  {e.goed && <div className="text-sm text-slate-600 mt-1">👍 {kort(e.goed)}</div>}
                  {e.beter && <div className="text-sm text-slate-600 mt-0.5">🔧 {kort(e.beter)}</div>}
                  {e.bron === 'groep' && <div className="text-xs text-slate-400 mt-0.5">Uit "Afronding" van de groep; aanpassen doe je daar.</div>}
                </div>
                <div className="text-right shrink-0">
                  <div className="text-lg font-semibold text-ink">{e.cijfer ? getalNL(e.cijfer) : '—'}<span className="text-xs text-slate-400 font-normal"> /5{e.aantal ? ' · ' + e.aantal + ' pers.' : ''}</span></div>
                  <div className="flex gap-2 justify-end text-xs mt-1">
                    {e.beter && <button type="button" onClick={() => setVerbeter({ titel: kort(e.beter), toelichting: e.beter, geldtVoor: VOOR_VAN_SOORT[e.soort] || 'Alles', evaluatieId: e.id })} className="text-brand hover:underline">→ Verbeterpunt</button>}
                    {e.bron !== 'groep' && <button type="button" onClick={() => nieuweEvaluatie(e)} className="text-slate-500 hover:underline">Bewerken</button>}
                    {e.bron !== 'groep' && <button type="button" onClick={() => { if (confirm('Deze evaluatie verwijderen?')) setEvaluaties(prev => prev.filter(x => x.id !== e.id)); }} className="text-rose-600 hover:underline">Verwijderen</button>}
                  </div>
                </div>
              </div>
            ))}
          </div>}
      </> : <>
        <div className="flex flex-wrap gap-2 items-center">
          {VERBETER_STATUS.map(st => <span key={st} className={'text-xs px-2 py-1 rounded-full border ' + STATUS_STIJL[st]}>{st}: {telStatus(st)}</span>)}
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <select value={fStatus} onChange={e => setFStatus(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm"><option value="nietklaar">Open en bezig</option><option value="">Alle statussen</option>{VERBETER_STATUS.map(x => <option key={x}>{x}</option>)}</select>
          <select value={fVoor} onChange={e => setFVoor(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm"><option value="">Voor alles</option>{VERBETER_VOOR.filter(x => x !== 'Alles').map(x => <option key={x}>{x}</option>)}</select>
          <span className="text-sm text-slate-400">{punten.length} van {verbeterpunten.length}{mijn ? ' · alleen van ' + mijn : ''}</span>
          <button type="button" onClick={() => setVerbeter({})} className="ml-auto px-3 py-1.5 rounded-lg bg-brand text-white text-sm font-medium hover:bg-branddark">+ Verbeterpunt</button>
        </div>
        {punten.length === 0
          ? <p className="text-sm text-slate-400 bg-white rounded-xl border border-slate-200 p-6 text-center">Geen verbeterpunten met deze keuze. Maak er een met <strong>+ Verbeterpunt</strong>, of vanuit een evaluatie met <strong>→ Verbeterpunt</strong>.</p>
          : <div className="space-y-2">
            {punten.map(v => {
              const bron = v.evaluatieId && alle.find(e => e.id === v.evaluatieId);
              return (
                <div key={v.id} className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap gap-3 items-start">
                  <div className="flex-1 min-w-[240px]">
                    <div className="font-medium text-ink">{v.titel}</div>
                    {v.toelichting && v.toelichting !== v.titel && <div className="text-sm text-slate-600 mt-0.5">{v.toelichting}</div>}
                    {v.actie && <div className="text-sm text-slate-700 mt-1">➜ {v.actie}</div>}
                    <div className="text-xs text-slate-400 mt-1">{[v.geldtVoor === 'Alles' ? 'Geldt voor alles' : 'Geldt voor ' + v.geldtVoor, v.eigenaar ? 'eigenaar ' + v.eigenaar : 'nog geen eigenaar', v.datum ? CGT.datumDM(v.datum) + ' ' + v.datum.slice(0, 4) : '', bron ? 'uit evaluatie: ' + evaluatieOnderwerp(bron, lookups) : ''].filter(Boolean).join(' · ')}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <select value={v.status} onChange={e => bewaarPunt({ ...v, status: e.target.value })} aria-label="Status" className={'text-xs rounded-lg border px-2 py-1 ' + STATUS_STIJL[v.status]}>{VERBETER_STATUS.map(x => <option key={x}>{x}</option>)}</select>
                    <button type="button" onClick={() => setVerbeter(v)} className="text-xs text-slate-500 hover:underline">Bewerken</button>
                    <button type="button" onClick={() => { if (confirm('Dit verbeterpunt verwijderen?')) setVerbeterpunten(prev => prev.filter(x => x.id !== v.id)); }} className="text-xs text-rose-600 hover:underline">Verwijderen</button>
                  </div>
                </div>
              );
            })}
          </div>}
      </>}
      <Modal open={!!verbeter} onClose={() => setVerbeter(null)} title={verbeter && verbeter.id ? 'Verbeterpunt bewerken' : 'Nieuw verbeterpunt'}>
        {verbeter && <VerbeterForm initial={verbeter} onSave={bewaarPunt} onCancel={() => setVerbeter(null)} />}
      </Modal>
    </div>
  );
}

function PeriodeBalk({ periode, zetPeriode, groepen, trajecten, alleenMijn = false, zetAlleenMijn = () => {}, ik = '' }) {
  const keuzes = useMemo(() => periodeKeuzesVan(groepen, trajecten), [groepen, trajecten]);
  const nu = huidigSemesterNaam();
  const isNu = periode === nu;
  const tijd = allePeriodes(periode) ? '' : semesterVolgorde(periode) < semesterVolgorde(nu) ? ' (afgelopen)' : semesterVolgorde(periode) > semesterVolgorde(nu) ? ' (komend)' : '';
  return (
    <div className={'border-b ' + (isNu ? 'bg-white border-slate-200' : 'bg-amber-50 border-amber-200')}>
      <div className="max-w-7xl mx-auto px-4 py-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <label htmlFor="werkperiode" className="font-medium text-ink">📅 Periode</label>
        <select id="werkperiode" value={periode} onChange={e => zetPeriode(e.target.value)}
          className={'max-w-full min-w-0 rounded-lg px-2 py-1 text-sm font-semibold text-ink border-2 ' + (isNu ? 'border-brand/60' : 'border-amber-400')}>
          {keuzes.map(x => <option key={x.naam} value={x.naam}>{x.naam}{x.naam === nu ? ' (nu)' : x.naam === volgendSemesterNaam() ? ' (volgend)' : ''} · {x.trajecten} traject{x.trajecten === 1 ? '' : 'en'}, {x.groepen} groep{x.groepen === 1 ? '' : 'en'}</option>)}
          <option value="*">Alle periodes</option>
        </select>
        {!isNu && <span className="text-amber-900">{allePeriodes(periode) ? 'Je ziet alles, ook vorige jaren.' : <>Je bekijkt <strong>{periode}</strong>{tijd}.</>}</span>}
        {!isNu && <button type="button" onClick={() => zetPeriode(nu)} className="px-2 py-0.5 rounded-md border border-amber-300 text-amber-900 text-xs hover:bg-amber-100">Terug naar nu</button>}
        <button type="button" onClick={() => zetAlleenMijn(!alleenMijn)} aria-pressed={alleenMijn} disabled={!ik}
          title={ik ? 'Alleen jouw contacten (eigenaar), trajecten (senior of junior, ook via een groep), groepen (senior of junior) en taken. Blijft aan op deze computer.' : 'Vul eerst je naam in (bij Taken, "Jouw naam")'}
          className={'ml-2 px-2.5 py-1 rounded-lg text-sm font-medium border disabled:opacity-40 ' + (alleenMijn ? 'bg-brand text-white border-brand' : 'border-slate-300 text-slate-600 hover:bg-slate-50')}>
          👤 Alleen van mij{alleenMijn && ik ? ' (' + ik + ')' : ''}
        </button>
        <span className="text-xs text-slate-400 ml-auto">Periode: Taken, Trajecten, Studentengroepen, Cijfers · Contacten tonen altijd alle periodes</span>
      </div>
    </div>
  );
}
// unieke losse namen uit velden als "naam1/naam2" of "naam1, naam2"
function losseNamen(waarden, extra) {
  const m = new Map();
  [...(extra || []), ...waarden.flatMap(naamLijst)].forEach(n => { const k = normNaam(n); if (k && !m.has(k)) m.set(k, n); });
  return [...m.values()].sort((a, b) => a.localeCompare(b, 'nl'));
}

// Contact Campus Gouda bij een groep: een senior en een junior (cgSenior, cgJunior).
// contactCG blijft bestaan als "senior/junior", zodat filters, Taken, Cijfers en export blijven werken.
function cgRollenVan(g) {
  if (g && (g.cgSenior !== undefined || g.cgJunior !== undefined)) return { senior: g.cgSenior || '', junior: g.cgJunior || '', rest: [] };
  const uit = { senior: '', junior: '', rest: [] };
  // ook 'naam naam' zonder scheidingsteken, als elk woord een teamnaam is
  naamLijst((g && g.contactCG) || '').flatMap(n => { const w = n.split(/\s+/); return w.length > 1 && w.every(x => teamNaamVoor(x, TEAM_NAMEN)) ? w : [n]; }).forEach(n => {
    const sen = teamNaamVoor(n, SENIOREN), jun = teamNaamVoor(n, JUNIOREN);
    if (sen && !uit.senior) uit.senior = sen; else if (jun && !uit.junior) uit.junior = jun; else uit.rest.push(n);
  });
  // namen die niet in het team staan: in het eerste lege vak
  uit.rest = uit.rest.filter(n => { if (!uit.senior) { uit.senior = n; return false; } if (!uit.junior) { uit.junior = n; return false; } return true; });
  return uit;
}
const metCgRollen = g => ({ ...g, cgSenior: g.cgSenior || '', cgJunior: g.cgJunior || '', contactCG: [g.cgSenior, g.cgJunior].filter(Boolean).join('/') });
// docenten uit Contacten: eerst van de onderwijsinstelling van de groep, dan wie docent/lector is, dan de rest
function docentKeuzesVan(contacten, instelling) {
  const inst = normaliseerOrg(instelling || '');
  const score = c => {
    const org = normaliseerOrg(c.organisatie || '');
    if (inst && org && (org.includes(inst) || inst.includes(org))) return 0;
    if (/docent|lector|begeleid|co[öo]rdinator|teacher/i.test(c.functie || '')) return 1;
    return 2;
  };
  return contacten.filter(c => c && c.naam).map(c => ({ c, s: score(c) })).sort((a, b) => a.s - b.s || a.c.naam.localeCompare(b.c.naam, 'nl')).map(x => x.c);
}

function GroepForm({ initial, trajecten, contacten, groepen = [], onSave, onCancel }) {
  const isNieuw = !String(initial.groepsnummer || '').trim();
  const [f, setF] = useState(() => {
    const base = { ...initial, studenten: (initial.studenten || []).map(s => ({ ...s })) };
    const rollen = cgRollenVan(initial);
    base.cgSenior = rollen.senior; base.cgJunior = rollen.junior;
    if (isNieuw) base.groepsnummer = nextGroepsnummer(base.thema, groepen, base.id);
    return base;
  });
  const [manualNr, setManualNr] = useState(!isNieuw); // bestaand nummer = handmatig behouden
  // vergeefstand van de trajecten in het semester van deze groep (zonder deze groep zelf mee te tellen)
  const groepSem = f.semester || groepSemester(f) || huidigSemesterNaam();
  const anderen = useMemo(() => gekoppeldPerTrajectVan((groepen || []).filter(g => g.id !== f.id), groepSem), [groepen, f.id, groepSem]);
  const trajectStanden = useMemo(() => new Map(trajecten.map(t => [t.id, vergeefStand(t, anderen.get(t.id) || 0, groepSem)])), [trajecten, anderen, groepSem]);
  const gekozenTraject = trajecten.find(t => t.id === f.trajectId);
  const gekozenStand = gekozenTraject ? vergeefStand(gekozenTraject, (anderen.get(gekozenTraject.id) || 0) + 1, groepSem) : null;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const eerdereCG = useMemo(() => cgRollenVan(initial).rest, []);
  const rolOpties = (lijst, huidig) => { const l = lijst.length ? [...lijst] : [...collegas]; return huidig && !l.includes(huidig) ? [...l, huidig] : l; };
  // docentbegeleider: typen geeft namen uit Contacten; kies je er een, dan komt het mailadres er vanzelf bij
  const docentKeuzes = useMemo(() => docentKeuzesVan(contacten || [], f.onderwijsinstelling), [contacten, f.onderwijsinstelling]);
  const autoMail = React.useRef('');
  const docentContact = (contacten || []).find(c => c.naam && c.naam.trim().toLowerCase() === String(f.docent || '').trim().toLowerCase());
  const kiesDocent = e => {
    const v = e.target.value;
    const c = (contacten || []).find(x => x.naam && x.naam.trim().toLowerCase() === v.trim().toLowerCase());
    setF(p => {
      const n = { ...p, docent: v };
      if (c) {
        n.docentContactId = c.id;
        if (c.email && (!p.docentMail || p.docentMail === autoMail.current)) { n.docentMail = c.email; autoMail.current = c.email; }
      } else if (p.docentContactId) n.docentContactId = '';
      return n;
    });
  };
  const collegas = useMemo(() => TEAM_NAMEN.length ? [...TEAM_NAMEN] : [...new Set(contacten.map(c => c.naam).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'nl')), [contacten]);

  // bij themawijziging het automatische nummer bijwerken (tenzij handmatig aangepast)
  const setThema = (e) => {
    const thema = e.target.value;
    setF(p => ({ ...p, thema, groepsnummer: manualNr ? p.groepsnummer : nextGroepsnummer(thema, groepen, p.id) }));
  };
  const setGroepsnummer = (e) => { setManualNr(true); setF(p => ({ ...p, groepsnummer: e.target.value })); };
  const autoNummer = () => { setManualNr(false); setF(p => ({ ...p, groepsnummer: nextGroepsnummer(p.thema, groepen, p.id) })); };

  function kiesTraject(e) {
    const tid = e.target.value;
    const tr = trajecten.find(t => t.id === tid);
    setF(p => {
      const thema = tr ? tr.thema : p.thema;
      return { ...p, trajectId: tid, thema, titel: tr ? tr.titel : p.titel,
        groepsnummer: manualNr ? p.groepsnummer : nextGroepsnummer(thema, groepen, p.id) };
    });
  }
  const setStudent = (id, k, v) => setF(p => ({ ...p, studenten: p.studenten.map(s => s.id === id ? { ...s, [k]: v } : s) }));
  const addStudent = () => setF(p => ({ ...p, studenten: [...p.studenten, leegStudent()] }));
  const delStudent = (id) => setF(p => ({ ...p, studenten: p.studenten.filter(s => s.id !== id) }));
  // contactpersoon: max één tegelijk
  const setContact = (id) => setF(p => ({ ...p, studenten: p.studenten.map(s => ({ ...s, isContact: s.id === id ? !s.isContact : false })) }));

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <Field label="Groepsnummer">
        <div className="flex gap-2">
          <input className={inputCls} value={f.groepsnummer} onChange={setGroepsnummer} placeholder="bijv. 1.1" />
          <button type="button" onClick={autoNummer} title="Automatisch nummeren op basis van thema" className="px-2 rounded-lg border border-slate-300 text-sm text-slate-500 hover:bg-slate-50 shrink-0">auto</button>
        </div>
        <span className="block text-xs text-slate-400 mt-1">Auto: Zorg 1.x · Logistiek 2.x · Bodem 3.x{!manualNr && ' (volgt thema)'}</span>
      </Field>
      <Field label="Semester">
        <select className={inputCls} value={f.semester || ''} onChange={e => setF(p => ({ ...p, semester: e.target.value }))} data-gewoon>
          <option value="">Automatisch (uit start of kick-off)</option>
          {[...new Set([...SEMESTERS, huidigSemesterNaam(), volgendSemesterNaam(), f.semester].filter(Boolean))].sort((a, b) => semesterVolgorde(b) - semesterVolgorde(a)).map(x => <option key={x} value={x}>{x}</option>)}
        </select>
      </Field>
      <Field label="Gekoppeld traject">
        <select className={inputCls} value={f.trajectId} onChange={kiesTraject}>
          <option value="">— geen —</option>
          {trajecten.map(t => { const s = trajectStanden.get(t.id); const eigen = t.id === f.trajectId;
            const label = s && !eigen && s.plekkenIngesteld && s.vrij === 0 ? (s.stand === 'over' ? ' · ⚠ overboekt' : ' · vol') : '';
            return <option key={t.id} value={t.id}>{t.titel}{t.thema ? ` · ${t.thema}` : ''}{label}</option>; })}
        </select>
        {gekozenStand && gekozenStand.teveel > 0 && <span className="block text-xs text-rose-700 mt-1">⚠ Dit traject heeft {gekozenStand.plekken} plek(ken); met deze groep zijn er {gekozenStand.beloofd} beloofd. Verhoog de plekken bij het traject of kies een ander traject.</span>}
      </Field>
      <Field label="Thema">
        <select className={inputCls} value={f.thema} onChange={setThema}>{THEMAS.map(x => <option key={x}>{x}</option>)}</select>
      </Field>
      <Field label="Titel/onderwerp traject"><input className={inputCls} value={f.titel} onChange={set('titel')} /></Field>
      <Field label="Vorm traject"><input className={inputCls} value={f.vorm} onChange={set('vorm')} placeholder="bijv. 20 weken / 8 weeks" /></Field>
      <Field label="Onderwijsinstelling"><input className={inputCls} value={f.onderwijsinstelling} onChange={set('onderwijsinstelling')} placeholder="HU / HHS / CHE / HR" /></Field>
      <Field label="Opleiding / minor"><input className={inputCls} value={f.opleiding} onChange={set('opleiding')} /></Field>
      <Field label="Senior Campus Gouda">
        <select className={inputCls} value={f.cgSenior || ''} onChange={set('cgSenior')}>
          <option value="">— geen —</option>{rolOpties(SENIOREN, f.cgSenior).map(x => <option key={x}>{x}</option>)}
        </select>
      </Field>
      <Field label="Junior Campus Gouda">
        <select className={inputCls} value={f.cgJunior || ''} onChange={set('cgJunior')}>
          <option value="">— geen —</option>{rolOpties(JUNIOREN, f.cgJunior).map(x => <option key={x}>{x}</option>)}
        </select>
      </Field>
      {eerdereCG.length > 0 && <div className="sm:col-span-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">Eerder stond hier ook: <strong>{eerdereCG.join(', ')}</strong>. Er is plek voor één senior en één junior; kies hierboven wie het is.</div>}
      <Field label="Docentbegeleider">
        <input className={inputCls} list="cg-docenten" value={f.docent} onChange={kiesDocent} placeholder="Typ een naam uit Contacten…" autoComplete="off" />
        <datalist id="cg-docenten">{docentKeuzes.map(c => <option key={c.id} value={c.naam}>{[c.functie, c.organisatie].filter(Boolean).join(' · ')}</option>)}</datalist>
        {docentContact
          ? <span className="block text-xs text-brand mt-1">✓ Uit Contacten{docentContact.organisatie ? ': ' + docentContact.organisatie : ''}{docentContact.email ? '' : ' · daar staat geen mailadres'}</span>
          : f.docent ? <span className="block text-xs text-slate-400 mt-1">Niet gevonden in Contacten; vul het mailadres zelf in.</span> : null}
      </Field>
      <Field label="Mailadres docent"><input className={inputCls} type="email" value={f.docentMail} onChange={set('docentMail')} /></Field>
      <Field label="Wekelijkse afspraak" full><input className={inputCls} value={f.wekelijkseAfspraak} onChange={set('wekelijkseAfspraak')} placeholder="bijv. dinsdag 10:00" /></Field>
      <div className="sm:col-span-2 text-xs text-slate-500 bg-brandlight/40 border border-brand/20 rounded-lg px-3 py-2">
        De datums van kennismaking, kick-off, tussen- en eindpresentatie en de duur zet je op de groepspagina bij <strong>Planning</strong>.
      </div>

      <div className="sm:col-span-2">
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs font-semibold text-slate-600">Studenten ({f.studenten.length})</span>
          <button onClick={addStudent} className="text-sm text-brand hover:underline">+ student</button>
        </div>
        <div className="space-y-2">
          {f.studenten.map(s => (
            <div key={s.id} className="border border-slate-200 rounded-lg p-2 grid grid-cols-2 sm:grid-cols-6 gap-2 items-center">
              <input className="border border-slate-300 rounded px-2 py-1 text-sm sm:col-span-2" value={s.naam} onChange={e=>setStudent(s.id,'naam',e.target.value)} placeholder="naam" />
              <input className="border border-slate-300 rounded px-2 py-1 text-sm" value={s.woonplaats} onChange={e=>setStudent(s.id,'woonplaats',e.target.value)} placeholder="woonplaats" />
              <input className="border border-slate-300 rounded px-2 py-1 text-sm" value={s.mail} onChange={e=>setStudent(s.id,'mail',e.target.value)} placeholder="mail (onderwijs)" />
              <input className="border border-slate-300 rounded px-2 py-1 text-sm" value={s.telefoon} onChange={e=>setStudent(s.id,'telefoon',e.target.value)} placeholder="telefoon" />
              <input className="border border-slate-300 rounded px-2 py-1 text-sm" value={s.priveMail} onChange={e=>setStudent(s.id,'priveMail',e.target.value)} placeholder="privé-mail (optioneel)" />
              <label className="flex items-center gap-1 text-xs text-slate-500 sm:col-span-5"><input type="checkbox" checked={!!s.isContact} onChange={()=>setContact(s.id)} className="accent-brand" /> contactpersoon van de groep</label>
              <button onClick={()=>delStudent(s.id)} className="text-slate-400 hover:text-rose-600 text-sm justify-self-end">verwijderen</button>
            </div>
          ))}
          {f.studenten.length === 0 && <p className="text-sm text-slate-300">Nog geen studenten — voeg er een toe.</p>}
        </div>
      </div>

      <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
        <button onClick={onCancel} className="px-4 py-2 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">Annuleren</button>
        <button onClick={() => onSave(metCgRollen(f))} disabled={!f.groepsnummer.trim()} className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-branddark disabled:opacity-40">Opslaan</button>
      </div>
    </div>
  );
}

// Aantekeningen bij een groep: altijd voor de hele groep, met een vast format per soort bijeenkomst.
// Velden: vink (ja/nee; ref = checklistpunt dat meteen wordt afgevinkt), stoplicht, keuze, tekst, info (berekend).
const AANTEKENING_FORMATS = {
  'Kennismaking': [
    { k: 'frequentie', t: 'vink', label: 'Afgesproken hoe vaak en wanneer we elkaar spreken', ref: ['F1I0'] },
    { k: 'spoed', t: 'vink', label: 'Nummers voor spoedgevallen uitgewisseld', ref: ['F1I1'] },
    { k: 'voorgaand', t: 'vink', label: 'Documentatie van voorgaande groepen besproken', ref: ['F1I2'] },
    { k: 'voorbereiden', t: 'vink', label: 'Opdracht gegeven: info van voorgaande groepen doornemen en voorbereid naar de kick-off komen', ref: ['F1I3', 'F1I4'] },
    { k: 'pages', t: 'vink', label: 'Afgesproken dat ze Pages bijhouden voor de voortgangsgesprekken', ref: ['F1I5'] },
    { k: 'indruk', t: 'tekst', label: 'Eerste indruk van de groep' },
    { k: 'info', t: 'tekst', label: 'Vragen en informatiebehoeften' },
    { k: 'afspraken', t: 'tekst', label: 'Afspraken en vervolgstappen' },
  ],
  'Kick-off': [
    { k: 'presentaties', t: 'info', bron: 'presentaties' },
    { k: 'vastgelegd', t: 'vink', label: 'Tussentijdse en eindpresentatie vastgelegd (datum, tijd en locatie)', ref: ['F2I0'] },
    { k: 'herhaald', t: 'vink', label: 'Studenten hebben de inhoudelijke afspraken herhaald', ref: ['F2I1'] },
    { k: 'contactOG', t: 'vink', label: 'Afgesproken hoe en hoe vaak er contact is met de opdrachtgever', ref: ['F2I2'] },
    { k: 'agenda', t: 'vink', label: 'Check-ins met de groep staan in de agenda\'s', ref: ['F3I1'] },
    { k: 'opdracht', t: 'tekst', label: 'Opdracht en verwachtingen van de opdrachtgever' },
    { k: 'indruk', t: 'tekst', label: 'Indruk van de groep en de samenwerking' },
    { k: 'info', t: 'tekst', label: 'Vragen en informatiebehoeften' },
    { k: 'afspraken', t: 'tekst', label: 'Afspraken en vervolgstappen' },
  ],
  'Voortgangsgesprek': [
    { k: 'checklistStand', t: 'info', bron: 'checklist' },
    { k: 'checklist', t: 'vink', label: 'Checklist helemaal ingevuld en bijgewerkt' },
    { k: 'agenda', t: 'vink', label: 'Alle afspraken staan in de agenda (check-ins, presentaties)', ref: ['F3I1'] },
    { k: 'stand', t: 'stoplicht', label: 'Hoe staan ze ervoor?' },
    { k: 'samenwerking', t: 'tekst', label: 'Hoe gaat de samenwerking in de groep?' },
    { k: 'info', t: 'tekst', label: 'Informatiebehoeften: wat hebben ze nodig van ons, de opdrachtgever of de docent?' },
    { k: 'testTussen', t: 'vink', label: 'Test-tussentijdse presentatie gepland: 1 week vóór de tussentijdse presentatie, tijdens een voortgangsgesprek', ref: ['F3I2'], info: 'testTussen', alleen: 'voorTussen' },
    { k: 'testEind', t: 'vink', label: 'Test-eindpresentatie gepland: 1 week vóór de eindpresentatie', ref: ['F5I1'], info: 'testEind', alleen: 'naTussen' },
    { k: 'kerngroep', t: 'vink', label: 'Betrokkenheid van de kerngroepleden besproken', ref: ['F3I3'] },
    { k: 'afspraken', t: 'tekst', label: 'Afspraken en vervolgstappen' },
  ],
  'Tussenpresentatie': [
    { k: 'go', t: 'keuze', label: 'Go of no-go van het kernteam voor de richting', opties: ['Go', 'No-go', 'Twijfel'], ref: ['F4I0'] },
    { k: 'verwachting', t: 'vink', label: 'Verwachtingen over het eindproduct uitgesproken', ref: ['F4I1'] },
    { k: 'afsprakenLaatste', t: 'vink', label: 'Afspraken vastgelegd, o.a. hoe vaak er contact is in de laatste fase', ref: ['F4I2'] },
    { k: 'testEind', t: 'vink', label: 'Moment om de eindpresentatie te oefenen (met feedback) bepaald', ref: ['F5I1'], info: 'testEind' },
    { k: 'feedback', t: 'tekst', label: 'Feedback van de opdrachtgever en de docent' },
    { k: 'indruk', t: 'tekst', label: 'Hoe ging de presentatie? Indruk van de groep' },
    { k: 'afspraken', t: 'tekst', label: 'Afspraken en vervolgstappen' },
  ],
  'Eindpresentatie': [
    { k: 'overdracht', t: 'vink', label: 'Vorm van overdracht van rapportage en prototype afgesproken', ref: ['F6I0'] },
    { k: 'gebruik', t: 'vink', label: 'Afgesproken wat Campus Gouda met de eindproducten mag doen', ref: ['F6I1'] },
    { k: 'alumni', t: 'vink', label: 'Alumninetwerk van Campus Gouda geïntroduceerd', ref: ['F6I2'] },
    { k: 'bedankje', t: 'vink', label: 'Bedankje gegeven namens Campus Gouda', ref: ['F6I3'] },
    { k: 'compleet', t: 'vink', label: 'Alle producten compleet opgeleverd', ref: ['F7I2'] },
    { k: 'reactie', t: 'tekst', label: 'Reactie van de opdrachtgever op het eindresultaat' },
    { k: 'kansen', t: 'tekst', label: 'Vervolgkansen (nieuw traject, challenge, stage, …)' },
    { k: 'lessen', t: 'tekst', label: 'Lessen voor volgende groepen' },
    { k: 'afspraken', t: 'tekst', label: 'Afspraken en vervolgstappen' },
  ],
  'Overig': [
    { k: 'tekst', t: 'tekst', label: 'Aantekening' },
  ],
};
const AANTEKENING_SOORTEN = Object.keys(AANTEKENING_FORMATS);
const AANTEKENING_KLEUR = {
  'Kennismaking': 'bg-slate-100 text-slate-700 border-slate-200',
  'Kick-off': 'bg-sky-50 text-sky-700 border-sky-200', 'Voortgangsgesprek': 'bg-brandlight text-branddark border-brand/30',
  'Tussenpresentatie': 'bg-amber-50 text-amber-700 border-amber-200', 'Eindpresentatie': 'bg-violet-50 text-violet-700 border-violet-200',
  'Overig': 'bg-slate-100 text-slate-600 border-slate-200',
};
const STOPLICHT = [
  { w: 'goed', label: 'Op koers', kleur: 'bg-emerald-50 text-emerald-700 border-emerald-300' },
  { w: 'aandacht', label: 'Aandacht nodig', kleur: 'bg-amber-50 text-amber-700 border-amber-300' },
  { w: 'zorgen', label: 'Zorgen', kleur: 'bg-rose-50 text-rose-700 border-rose-300' },
];
// is een veld van het format nu van toepassing? (test-tussen vóór de tussenpresentatie, test-eind daarna)
function veldVanToepassing(v, p, vandaag) {
  if (v.alleen === 'voorTussen') return !(p.tussen && p.tussen < vandaag);
  if (v.alleen === 'naTussen') return !!(p.tussen && p.tussen < vandaag);
  return true;
}
function veldIngevuld(v, w) { return v.t === 'tekst' ? !!String(w || '').trim() : !!w; }

function AantekeningInfo({ bron, g, p, checklistState }) {
  const kader = 'text-xs rounded-lg px-3 py-2 bg-white border border-slate-200 text-slate-600';
  if (bron === 'checklist') {
    const v = checklistVoortgang(checklistState);
    const open = CHECKLIST.map((f, fi) => ({ fase: f.fase, open: f.items.filter((_, ii) => !CGT.itemStatus(checklistState, fi, ii)).length })).filter(x => x.open);
    return <div className={kader}>Checklist: <strong>{v.done} van {v.total}</strong> klaar.{open.length ? ' Nog open: ' + open.slice(0, 3).map(x => x.fase + ' (' + x.open + ')').join(', ') + (open.length > 3 ? ', …' : '') : ' Alles afgevinkt.'}</div>;
  }
  if (bron === 'presentaties') {
    return <div className={kader}>Tussentijdse presentatie: <strong>{p.tussen ? CGT.datumDM(p.tussen) : 'nog niet vastgelegd'}</strong> · Eindpresentatie: <strong>{p.eind ? CGT.datumDM(p.eind) : 'nog niet vastgelegd'}</strong></div>;
  }
  if (bron === 'testTussen') {
    return <div className="text-xs text-slate-500 mt-1">{p.tussen ? <>Tussentijdse presentatie {CGT.datumDM(p.tussen)} → test-presentatie in de week van <strong>{CGT.datumDM(CGT.addDays(p.tussen, -7))}</strong>.</> : 'Leg eerst de datum van de tussentijdse presentatie vast (Planning).'}</div>;
  }
  if (bron === 'testEind') {
    return <div className="text-xs text-slate-500 mt-1">{p.eind ? <>Eindpresentatie {CGT.datumDM(p.eind)} → oefenen in de week van <strong>{CGT.datumDM(CGT.addDays(p.eind, -7))}</strong>.</> : 'Leg eerst de datum van de eindpresentatie vast (Planning).'}</div>;
  }
  return null;
}

function GroepAantekeningen({ g, p, checklistState, onZetChecklist, onUpdate }) {
  const vandaag = CGT.vandaagISO();
  const alle = (g.aantekeningen || []).slice().sort((x, y) => String(y.datum).localeCompare(String(x.datum)) || String(y.gemaakt || '').localeCompare(String(x.gemaakt || '')));
  const [form, setForm] = useState(null); // { soort, datum, door, velden }
  const [bewerkId, setBewerkId] = useState(null);
  const [filter, setFilter] = useState('');
  const start = (soort) => { setBewerkId(null); setForm({ soort, datum: vandaag, door: teamNaamVoor(mijnNaam(), TEAM_NAMEN) || mijnNaam(), velden: {} }); };
  const bewerk = (a) => { setBewerkId(a.id); setForm({ soort: a.soort, datum: a.datum, door: a.door || '', velden: { ...(a.velden || {}), ...(a.tekst && !(a.velden || {}).tekst ? { tekst: a.tekst } : {}) } }); };
  const zetVeld = (k, w) => setForm(f => ({ ...f, velden: { ...f.velden, [k]: w } }));
  const format = form ? (AANTEKENING_FORMATS[form.soort] || AANTEKENING_FORMATS['Overig']) : [];
  const iets = form && format.some(v => veldIngevuld(v, form.velden[v.k]) || (v.t === 'stoplicht' && String(form.velden[v.k + 'Toelichting'] || '').trim()));
  const opslaan = () => {
    if (!iets) return;
    const velden = {};
    format.forEach(v => {
      const w = form.velden[v.k];
      if (v.t !== 'info' && veldIngevuld(v, w)) velden[v.k] = v.t === 'tekst' ? String(w).trim() : w;
      if (v.t === 'stoplicht') { const tl = String(form.velden[v.k + 'Toelichting'] || '').trim(); if (tl) velden[v.k + 'Toelichting'] = tl; }
    });
    const basis = { soort: form.soort, datum: form.datum, door: String(form.door || '').trim(), velden };
    if (bewerkId) onUpdate(x => ({ ...x, aantekeningen: (x.aantekeningen || []).map(a => a.id === bewerkId ? { ...a, ...basis, tekst: '', studentIds: [], gewijzigd: new Date().toISOString() } : a) }));
    else onUpdate(x => ({ ...x, aantekeningen: [...(x.aantekeningen || []), { id: uid(), ...basis, gemaakt: new Date().toISOString() }] }));
    // wat hier met "ja" is afgevinkt en ook in de checklist staat, meteen afvinken
    if (onZetChecklist) format.forEach(v => { if ((v.t === 'vink' && velden[v.k] === 'ja') || (v.t === 'keuze' && velden[v.k])) (v.ref || []).forEach(r => { if (!(checklistState || {})[r]) onZetChecklist(r, true); }); });
    setForm(null); setBewerkId(null);
  };
  const weg = (id) => { if (confirm('Deze aantekening verwijderen?')) onUpdate(x => ({ ...x, aantekeningen: (x.aantekeningen || []).filter(a => a.id !== id) })); };
  const zichtbaar = filter ? alle.filter(a => a.soort === filter) : alle;
  const telSoort = sr => alle.filter(a => a.soort === sr).length;
  const knopCls = (aan, kleur) => 'px-2.5 py-0.5 rounded-full border text-xs ' + (aan ? (kleur || 'bg-brand text-white border-brand') : 'bg-white border-slate-300 text-slate-600 hover:border-brand');
  const alAfgevinkt = v => (v.ref || []).length && (v.ref || []).every(r => (checklistState || {})[r]);

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <h3 className="font-semibold text-ink text-sm">Aantekeningen ({alle.length})</h3>
        {alle.length > 0 && (
          <select value={filter} onChange={e => setFilter(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1 text-xs text-slate-600" aria-label="Aantekeningen filteren">
            <option value="">Alle aantekeningen</option>
            {AANTEKENING_SOORTEN.filter(telSoort).map(sr => <option key={sr} value={sr}>{sr} ({telSoort(sr)})</option>)}
          </select>
        )}
      </div>
      {!form && (
        <div className="flex flex-wrap gap-1.5 mb-3">
          {AANTEKENING_SOORTEN.map(sr => (
            <button key={sr} type="button" onClick={() => start(sr)} className="px-2.5 py-1 rounded-full border border-slate-300 text-xs text-slate-600 hover:border-brand hover:text-brand">+ {sr}</button>
          ))}
        </div>
      )}
      {form && (
        <div className="border border-brand/30 bg-brandlight/30 rounded-lg p-3 mb-3 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className={AANTEKENING_KLEUR[form.soort] || AANTEKENING_KLEUR['Overig']}>{form.soort}</Badge>
            <span className="text-xs text-slate-500">voor de hele groep</span>
            <input type="date" value={form.datum} onChange={e => setForm(f => ({ ...f, datum: e.target.value }))} className="ml-auto border border-slate-300 rounded-lg px-2 py-1 text-sm bg-white" aria-label="Datum" />
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-slate-500 mr-1">Gemaakt door:</span>
            {TEAM_NAMEN.map(n => <button key={n} type="button" onClick={() => setForm(f => ({ ...f, door: n }))} className={knopCls(form.door === n)}>{n}</button>)}
            {!TEAM_NAMEN.length && <input value={form.door} onChange={e => setForm(f => ({ ...f, door: e.target.value }))} className="border border-slate-300 rounded-lg px-2 py-1 text-sm bg-white" placeholder="naam" aria-label="Gemaakt door" />}
          </div>
          {format.filter(v => veldVanToepassing(v, p, vandaag)).map(v => {
            const w = form.velden[v.k];
            if (v.t === 'info') return <AantekeningInfo key={v.k} bron={v.bron} g={g} p={p} checklistState={checklistState} />;
            if (v.t === 'vink' || v.t === 'keuze') return (
              <div key={v.k} className="text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex-1 min-w-[200px] text-slate-700">{v.label}</span>
                  {(v.t === 'vink' ? [['ja', 'Ja'], ['nee', 'Nee']] : v.opties.map(o => [o, o])).map(([waarde, tekst]) => (
                    <button key={waarde} type="button" onClick={() => zetVeld(v.k, w === waarde ? '' : waarde)}
                      className={knopCls(w === waarde, waarde === 'nee' || waarde === 'No-go' ? 'bg-rose-500 text-white border-rose-500' : waarde === 'Twijfel' ? 'bg-amber-500 text-white border-amber-500' : '')}>{tekst}</button>
                  ))}
                </div>
                {v.info && <AantekeningInfo bron={v.info} g={g} p={p} checklistState={checklistState} />}
                {(v.ref || []).length > 0 && <div className="text-[11px] text-slate-400 mt-0.5">{alAfgevinkt(v) ? '✓ staat al afgevinkt in de checklist' : 'Bij "' + (v.t === 'keuze' ? 'een keuze' : 'Ja') + '" wordt dit ook afgevinkt in de checklist'}</div>}
              </div>
            );
            if (v.t === 'stoplicht') return (
              <div key={v.k} className="text-sm space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex-1 min-w-[200px] text-slate-700">{v.label}</span>
                  {STOPLICHT.map(o => <button key={o.w} type="button" onClick={() => zetVeld(v.k, w === o.w ? '' : o.w)} className={knopCls(w === o.w, o.kleur)}>{o.label}</button>)}
                </div>
                <textarea value={form.velden[v.k + 'Toelichting'] || ''} onChange={e => zetVeld(v.k + 'Toelichting', e.target.value)} rows={2} placeholder="Toelichting"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand/40" aria-label={v.label + ' toelichting'} />
              </div>
            );
            return (
              <div key={v.k} className="text-sm">
                <label className="block text-slate-700 mb-1">{v.label}</label>
                <textarea value={w || ''} onChange={e => zetVeld(v.k, e.target.value)} rows={v.k === 'tekst' ? 5 : 2}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand/40" aria-label={v.label} />
              </div>
            );
          })}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { setForm(null); setBewerkId(null); }} className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white hover:bg-slate-50">Annuleren</button>
            <button type="button" onClick={opslaan} disabled={!iets} className="px-3 py-1.5 rounded-lg bg-brand text-white text-sm font-medium hover:bg-branddark disabled:opacity-40">{bewerkId ? 'Opslaan' : 'Toevoegen'}</button>
          </div>
        </div>
      )}
      {zichtbaar.length === 0 ? (
        !form && <p className="text-sm text-slate-300">{alle.length ? 'Geen aantekeningen met dit filter.' : 'Nog geen aantekeningen. Kies hierboven wat voor bijeenkomst het was.'}</p>
      ) : (
        <div className="space-y-2">
          {zichtbaar.map(a => {
            const fmt = AANTEKENING_FORMATS[a.soort] || AANTEKENING_FORMATS['Overig'];
            const vw = a.velden || {};
            const vinken = fmt.filter(v => (v.t === 'vink' || v.t === 'keuze') && vw[v.k]);
            const licht = fmt.find(v => v.t === 'stoplicht' && (vw[v.k] || vw[v.k + 'Toelichting']));
            const lichtOptie = licht && STOPLICHT.find(o => o.w === vw[licht.k]);
            const teksten = fmt.filter(v => v.t === 'tekst' && vw[v.k]);
            return (
              <div key={a.id} className="border border-slate-100 rounded-lg p-2.5 text-sm">
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <Badge className={AANTEKENING_KLEUR[a.soort] || AANTEKENING_KLEUR['Overig']}>{a.soort}</Badge>
                  <span className="text-xs text-slate-500">{a.datum ? CGT.datumDM(a.datum) : ''}</span>
                  {a.door && <span className="text-xs text-slate-500">· door {a.door}</span>}
                  <span className="ml-auto flex gap-2 text-xs">
                    <button type="button" onClick={() => bewerk(a)} className="text-brand hover:underline">bewerken</button>
                    <button type="button" onClick={() => weg(a.id)} className="text-slate-400 hover:text-rose-600">verwijderen</button>
                  </span>
                </div>
                {licht && (
                  <div className="mb-1.5"><span className="text-xs text-slate-500 mr-1">{licht.label}</span>{lichtOptie && <Badge className={lichtOptie.kleur}>{lichtOptie.label}</Badge>}
                    {vw[licht.k + 'Toelichting'] && <div className="text-slate-700 whitespace-pre-wrap mt-1">{vw[licht.k + 'Toelichting']}</div>}</div>
                )}
                {vinken.length > 0 && (
                  <ul className="mb-1.5 space-y-0.5">
                    {vinken.map(v => {
                      const w = vw[v.k], goed = w === 'ja' || w === 'Go';
                      return <li key={v.k} className={'text-xs ' + (goed ? 'text-emerald-700' : w === 'nee' || w === 'No-go' ? 'text-rose-600' : 'text-amber-700')}>{goed ? '✓' : w === 'nee' || w === 'No-go' ? '✗' : '•'} {v.label}{v.t === 'keuze' ? ': ' + w : ''}</li>;
                    })}
                  </ul>
                )}
                {teksten.map(v => (
                  <div key={v.k} className="mb-1">
                    {v.k !== 'tekst' && <div className="text-xs text-slate-400">{v.label}</div>}
                    <div className="text-slate-700 whitespace-pre-wrap">{vw[v.k]}</div>
                  </div>
                ))}
                {a.tekst && !vw.tekst && <div className="text-slate-700 whitespace-pre-wrap">{a.tekst}</div>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Een lade op de groepspagina: balk met titel en samenvatting, klik om open of dicht te klappen.
// De onderdelen hebben zelf een kaart met titel; in de lade vallen die rand en titel weg.
// korte berichten bij een groep; met @Naam tag je een collega, die het dan bij Taken onder "Voor jou" ziet
const berichtTijd = iso => { try { return new Date(iso).toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
function GroepBerichten({ g, onUpdate }) {
  const ik = teamNaamVoor(mijnNaam(), TEAM_NAMEN) || mijnNaam() || 'Collega';
  const [tekst, setTekst] = useState('');
  const [alles, setAlles] = useState(false);
  const berichten = (g.berichten || []).slice().sort((a, b) => String(a.tijd).localeCompare(String(b.tijd)));
  const zichtbaar = alles ? berichten : berichten.slice(-5);
  const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const tagRe = TEAM_NAMEN.length ? new RegExp('(' + TEAM_NAMEN.map(n => '@' + esc(n)).sort((a, b) => b.length - a.length).join('|') + ')', 'gi') : null;
  const vermeldIn = t => TEAM_NAMEN.filter(n => t.toLowerCase().includes('@' + n.toLowerCase()));
  const opmaak = t => tagRe ? t.split(tagRe).map((d, i) => i % 2 ? <span key={i} className="font-semibold text-branddark">{d}</span> : d) : t;
  const stuur = () => {
    const t = tekst.trim(); if (!t) return;
    onUpdate(x => ({ ...x, berichten: [...(x.berichten || []), { id: uid(), door: ik, tekst: t, tijd: new Date().toISOString(), vermeld: vermeldIn(t), gezien: {} }] }));
    setTekst('');
  };
  const weg = id => { if (confirm('Dit bericht verwijderen?')) onUpdate(x => ({ ...x, berichten: (x.berichten || []).filter(b => b.id !== id) })); };
  const tag = n => setTekst(t => (t && !t.endsWith(' ') ? t + ' ' : t) + '@' + n + ' ');
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4">
      <h3 className="font-semibold text-ink text-sm mb-2">Berichten{berichten.length ? ' (' + berichten.length + ')' : ''}</h3>
      {berichten.length > 5 && !alles && <button type="button" onClick={() => setAlles(true)} className="text-xs text-brand hover:underline mb-1">Toon alle {berichten.length}</button>}
      {zichtbaar.length === 0 && <p className="text-sm text-slate-400 mb-2">Nog geen berichten. Tag een collega met @ om iets te vragen of door te geven.</p>}
      <div className="space-y-2 mb-2">
        {zichtbaar.map(b => (
          <div key={b.id} className={'rounded-lg px-3 py-2 text-sm ' + (isZelfde(b.door, ik) ? 'bg-brandlight/40 ml-4' : 'bg-slate-50 mr-4')}>
            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              <span className="font-semibold text-ink">{b.door}</span><span>{berichtTijd(b.tijd)}</span>
              {isZelfde(b.door, ik) && <button type="button" onClick={() => weg(b.id)} className="ml-auto hover:text-rose-600" aria-label="Bericht verwijderen">✕</button>}
            </div>
            <div className="text-slate-700 whitespace-pre-wrap break-words">{opmaak(b.tekst)}</div>
            {(b.vermeld || []).length > 0 && <div className="text-[11px] text-slate-400 mt-0.5">{b.vermeld.map(n => n + (Object.keys(b.gezien || {}).some(x => isZelfde(x, n)) ? ' ✓ gezien' : '')).join(' · ')}</div>}
          </div>
        ))}
      </div>
      <textarea value={tekst} onChange={e => setTekst(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); stuur(); } }} rows={2}
        placeholder="Bericht… tag met @, Enter om te versturen" aria-label="Nieuw bericht"
        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40" />
      <div className="flex flex-wrap items-center gap-1 mt-1">
        {TEAM_NAMEN.filter(n => !isZelfde(n, ik)).map(n => <button key={n} type="button" onClick={() => tag(n)} className="text-[11px] px-2 py-0.5 rounded-full border border-slate-300 text-slate-600 hover:border-brand hover:text-brand">@{n}</button>)}
        <button type="button" onClick={stuur} disabled={!tekst.trim()} className={knopKleinPrimair + ' ml-auto disabled:opacity-40'}>Versturen</button>
      </div>
    </div>
  );
}

function Lade({ titel, samenvatting, open, onToggle, children, aandacht }) {
  return (
    <section className="bg-white rounded-xl border border-slate-200">
      <button type="button" onClick={onToggle} aria-expanded={open}
        className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-slate-50 rounded-xl">
        <span className={'text-slate-400 text-xs transition-transform ' + (open ? 'rotate-90' : '')} aria-hidden="true">▶</span>
        <span className="font-semibold text-ink text-sm">{titel}</span>
        {aandacht ? <span className="w-2 h-2 rounded-full bg-amber-500" title="Hier is iets nodig" /> : null}
        {samenvatting && <span className="ml-auto text-xs text-slate-500 truncate min-w-0">{samenvatting}</span>}
      </button>
      {open && (
        <div className="px-4 pb-4 border-t border-slate-100 pt-3 [&>div]:border-0 [&>div]:p-0 [&>div]:bg-transparent [&>div]:rounded-none [&>div>h3:first-child]:hidden [&>div>div:first-child>h3]:hidden">
          {children}
        </div>
      )}
    </section>
  );
}
const LS_LADES = 'cgt_lades_groep';

function GroepDetail({ groep, trajecten, checklistState, onZetChecklist, onUpdate, setGroepen, onBack, onEdit, onDelete, onOpenTraject }) {
  const g = groep;
  const vandaag = CGT.vandaagISO();
  const p = CGT.planning(g, vandaag);
  const traject = trajecten.find(t => t.id === g.trajectId);
  const sigs = CGT.opVolgorde(CGT.signalen(g, checklistState, vandaag).filter(x => !x.verborgen));
  const later = (regel) => onUpdate(x => ({ ...x, verborgen: { ...(x.verborgen || {}), [regel]: CGT.addDays(vandaag, 7) } }));
  const [opvolg, setOpvolg] = useState(null);
  const gemaild = (gid, sj) => setOpvolg(startNaMail(g.id, sj));
  // lades: welke open staan, wordt onthouden (per browser)
  const [lades, setLades] = useState(() => loadLS(LS_LADES, { planning: true, aantekeningen: true }) || {});
  const zetLades = (fn) => setLades(prev => { const n = fn(prev); saveLS(LS_LADES, n); return n; });
  const lade = (id) => ({ open: !!lades[id], onToggle: () => zetLades(prev => ({ ...prev, [id]: !prev[id] })) });
  const openLade = (id) => zetLades(prev => ({ ...prev, [id]: true }));
  const studenten = g.studenten || [];
  const cv = checklistVoortgang(checklistState);
  const openTaken = CGT.takenVan(g).filter(t => !CGT.taakKlaar(g, t, p.m).klaar).sort((x, y) => String(x.herinnerOp || '').localeCompare(String(y.herinnerOp || '')));
  const momentDM = (id) => { const x = p.m[id]; return x && x.datum ? CGT.datumDM(x.datum) + (x.status === 'indicatie' ? '?' : '') : '—'; };
  const planSamenvatting = 'kick-off ' + momentDM('kickoff') + ' · tussen ' + momentDM('tussen') + ' · eind ' + momentDM('eind');
  const nietGepland = [{ id: 'kickoff', naam: 'Kick-off' }, { id: 'tussen', naam: 'Tussenpresentatie' }, { id: 'eind', naam: 'Eindpresentatie' }]
    .map(x => ({ ...x, ...(p.m[x.id] || {}) })).filter(x => x.status !== 'gepland' && x.status !== 'nvt')
    .concat([['schoolTussen', 'Tussenpresentatie op school'], ['schoolEind', 'Eindpresentatie op school']]
      .filter(([k]) => CGT.bijzonderhedenVan(g)[k].heeft === 'ja' && !CGT.bijzonderhedenVan(g)[k].datum).map(([k, naam]) => ({ id: k, naam: '❗ ' + naam, datum: '' })));
  const bz = CGT.bijzonderhedenVan(g);
  const schoolPres = [['schoolTussen', 'Tussenpresentatie op school'], ['schoolEind', 'Eindpresentatie op school']].filter(([k]) => bz[k].heeft === 'ja');
  const bzTel = schoolPres.length + bz.eisen.length + (String(bz.notities || '').trim() ? 1 : 0);
  const bzOpen = bz.eisen.filter(e => !e.klaar).length;
  const bzSamenvatting = bzTel ? bzTel + (bzTel === 1 ? ' bijzonderheid' : ' bijzonderheden') + (schoolPres.length ? ' · ❗ ' + schoolPres.map(([, n]) => n.split(' ')[0].toLowerCase()).join(' en ') + ' op school' : '') + (bzOpen ? ' · ' + bzOpen + ' eis(en) open' : '') : 'geen';
  const ev = g.evaluatie || {};
  const evSamenvatting = ev.tevredenheid ? 'tevredenheid ' + ev.tevredenheid + '/5' + (ev.opnieuw ? ' · opnieuw: ' + ev.opnieuw : '') : (p.eind && vandaag > p.eind ? 'nog invullen' : 'na de eindpresentatie' + (p.eind ? ' (' + CGT.datumDM(p.eind) + ')' : ''));
  const aant = g.aantekeningen || [];
  const laatsteAant = aant.slice().sort((x, y) => String(y.datum).localeCompare(String(x.datum)))[0];
  const aantSamenvatting = aant.length ? aant.length + ' · laatste: ' + laatsteAant.soort + (laatsteAant.datum ? ' ' + CGT.datumDM(laatsteAant.datum) : '') : 'nog geen';
  const Row = ({ label, value }) => (
    <div className="py-2 border-b border-slate-100 grid grid-cols-3 gap-2 text-sm">
      <div className="text-slate-500 font-medium">{label}</div>
      <div className="col-span-2 text-slate-800">{value || <span className="text-slate-300">—</span>}</div>
    </div>
  );
  return (
    <div>
      <button onClick={onBack} className="text-sm text-brand hover:underline mb-3">&larr; Terug</button>
      <div className={'flex flex-wrap items-start justify-between gap-4 mb-4 rounded-xl px-4 py-3 ' + (THEMA_VLAK[g.thema] || 'bg-slate-50') + ' ' + themaStreep(g)}>
        <div>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            {g.thema && <Badge className={THEMA_KLEUR[g.thema] || THEMA_KLEUR['Overig']}>{g.thema}</Badge>}
            {g.onderwijsinstelling && <Badge className="bg-slate-100 text-slate-600 border-slate-200">{g.onderwijsinstelling}</Badge>}
            {p.start && p.duur ? <Badge className="bg-white text-slate-600 border-slate-200">{p.fase === 'nog niet gestart' ? 'start ' + CGT.datumDM(p.start) : p.fase === 'afgelopen' ? 'afgelopen' : p.week > p.duur ? `week ${p.week}, loopt tot ${CGT.datumDM(p.eindDatum)}` : `week ${p.week} van ${p.duur}`}</Badge> : null}
          </div>
          <h1 className="text-2xl font-light text-ink">{g.groepsnummer}</h1>
          {g.titel && <p className="text-slate-500">{g.titel}</p>}
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <button onClick={() => nieuweEvaluatie({ soort: 'Innovatietraject', groepId: g.id, trajectId: g.trajectId || '', perspectief: 'Studenten' })} className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-600 text-sm hover:bg-slate-50" title="Evaluatie van studenten, onderwijs of opdrachtgever vastleggen">+ Evaluatie</button>
          <button onClick={onEdit} className="px-3 py-1.5 rounded-lg bg-brand text-white text-sm hover:bg-branddark">Bewerken</button>
          <button onClick={onDelete} className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-600 text-sm hover:bg-rose-50">Verwijderen</button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-5 items-start">
        {/* links: lades */}
        <div className="space-y-3 min-w-0 order-2 lg:order-1">
          <Lade titel="Planning" samenvatting={planSamenvatting} {...lade('planning')}>
            <GroepPlanning g={g} p={p} onUpdate={onUpdate} />
          </Lade>
          <Lade titel="Aantekeningen" samenvatting={aantSamenvatting} {...lade('aantekeningen')}>
            <GroepAantekeningen key={'aant-' + g.id} g={g} p={p} checklistState={checklistState} onZetChecklist={onZetChecklist} onUpdate={onUpdate} />
          </Lade>
          <Lade titel="Opvolging" samenvatting={openTaken.length ? openTaken.length + ' open' : 'niets open'} aandacht={openTaken.some(t => (t.herinnerOp || '') <= vandaag)} {...lade('opvolging')}>
            <GroepOpvolging g={g} setGroepen={setGroepen} onNieuw={setOpvolg} />
          </Lade>
          <Lade titel="Checklist begeleiding" samenvatting={cv.done + ' van ' + cv.total + ' klaar'} {...lade('checklist')}>
            <GroepChecklist key={g.id} g={g} p={p} state={checklistState} onZet={onZetChecklist} />
          </Lade>
          <Lade titel="Bijzonderheden opleiding" samenvatting={bzSamenvatting} aandacht={bzOpen > 0 || schoolPres.some(([k]) => !bz[k].datum)} {...lade('bijzonderheden')}>
            <GroepBijzonderheden g={g} onUpdate={onUpdate} />
          </Lade>
          <Lade titel="Gegevens van de groep" samenvatting={[g.vorm, g.opleiding, g.docent].filter(Boolean).join(' · ')} {...lade('gegevens')}>
            <div>
              <Row label="Vorm traject" value={g.vorm} />
              <Row label="Opleiding / minor" value={g.opleiding} />
              <Row label="Senior Campus Gouda" value={cgRollenVan(g).senior} />
              <Row label="Junior Campus Gouda" value={cgRollenVan(g).junior} />
              <Row label="Docentbegeleider" value={g.docent} />
              <Row label="Mailadres docent" value={g.docentMail ? <a className="text-brand hover:underline" href={'mailto:'+g.docentMail}>{g.docentMail}</a> : ''} />
              <Row label="Wekelijkse afspraak" value={g.wekelijkseAfspraak} />
              <div className="py-2 grid grid-cols-3 gap-2 text-sm border-b border-slate-100">
                <div className="text-slate-500 font-medium">Gekoppeld traject</div>
                <div className="col-span-2">
                  {traject
                    ? <button onClick={() => onOpenTraject(traject.id)} className="text-brand hover:underline text-left">{traject.titel} →</button>
                    : <span className="text-slate-300">—</span>}
                </div>
              </div>
              {studenten.length > 0 && (
                <div className="pt-3">
                  <div className="text-sm text-slate-500 font-medium mb-1">Contactgegevens studenten</div>
                  <div className="space-y-1.5">
                    {studenten.map(st => (
                      <div key={st.id} className="text-sm flex flex-wrap gap-x-3">
                        <span className="font-medium text-ink">{st.naam || '—'}</span>
                        {st.woonplaats && <span className="text-slate-400 text-xs self-center">{st.woonplaats}</span>}
                        {st.mail && <a className="text-brand hover:underline text-xs self-center" href={'mailto:' + st.mail}>{st.mail}</a>}
                        {st.telefoon && <span className="text-xs text-slate-500 self-center">{st.telefoon}</span>}
                        {st.priveMail && <a className="text-brand hover:underline text-xs self-center" href={'mailto:' + st.priveMail}>{st.priveMail} (privé)</a>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </Lade>
          <Lade titel="Afronding: evaluatie met de opdrachtgever" samenvatting={evSamenvatting} aandacht={!!(p.eind && vandaag > p.eind && !ev.tevredenheid)} {...lade('evaluatie')}>
            <GroepEvaluatie g={g} p={p} onUpdate={onUpdate} />
          </Lade>
          <Lade titel="Welke gegevens heb ik?" {...lade('welkegegevens')}>
            <GroepGegevens g={g} />
          </Lade>
        </div>

        {/* rechts: altijd zichtbaar */}
        <aside className="space-y-4 min-w-0 order-1 lg:order-2 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <h3 className="font-semibold text-ink text-sm mb-2">Studenten ({studenten.length})</h3>
            {studenten.length === 0 ? <p className="text-sm text-slate-400">Nog geen studenten.</p> : (
              <ul className="space-y-1 mb-3">
                {studenten.map(st => (
                  <li key={st.id} className="text-sm flex items-center gap-2 min-w-0">
                    <span className="text-slate-800 truncate">{st.naam || '—'}</span>
                    {st.isContact && <Badge className="bg-brandlight text-branddark border-brand/30">contact</Badge>}
                    {!st.mail && <span className="text-[11px] text-amber-600" title="Geen mailadres bekend">geen mail</span>}
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-2">
              <KopieerAdressenKnop groep={g} />
              <MailGroepKnop groep={g} onGemaild={sj => gemaild(g.id, sj)} />
            </div>
          </div>
          <GroepBerichten g={g} onUpdate={onUpdate} />

          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <h3 className="font-semibold text-ink text-sm mb-2">Nog niet gepland</h3>
            {nietGepland.length === 0
              ? <p className="text-sm text-slate-400">Alle momenten staan vast.</p>
              : <div className="space-y-1.5">
                  {nietGepland.map(x => (
                    <div key={x.id} className="flex items-center gap-2 text-sm">
                      <span className="text-slate-700">{x.naam}</span>
                      <span className="text-xs text-slate-400">{x.datum ? 'indicatie ' + CGT.datumDM(x.datum) : 'geen datum'}</span>
                    </div>
                  ))}
                  <button type="button" onClick={() => openLade('planning')} className="text-xs text-brand font-medium hover:underline">Naar de planning →</button>
                </div>}
          </div>

          <div className="bg-white rounded-xl border border-slate-200">
            <div className="px-4 pt-3 pb-1 flex items-center justify-between">
              <h3 className="font-semibold text-ink text-sm">Nog te doen</h3>
              <span className="text-xs text-slate-400">{sigs.length + openTaken.length || ''}</span>
            </div>
            {sigs.length === 0 && openTaken.length === 0 && <p className="px-4 pb-3 text-sm text-slate-400">Niets dringends. 👍</p>}
            {sigs.length > 0 && (
              <div className="divide-y divide-slate-100">
                {sigs.map(x => <SignaalRegel key={x.id} compact s={{ ...x, groep: g, looptAl: x.moment && CGT.takenVan(g).some(t => t.moment === x.moment && !CGT.taakKlaar(g, t, p.m).klaar) }}
                  onOpenGroep={() => {}} onLater={(gid, regel) => later(regel)} onGemaild={gemaild} onActie={(gid, a) => onUpdate(x => CGT.voerActieUit(x, a))} />)}
              </div>
            )}
            {openTaken.length > 0 && (
              <div className="border-t border-slate-100 px-3 py-2.5 space-y-1">
                <div className="text-xs font-semibold text-slate-500">Opvolgingen</div>
                {openTaken.slice(0, 5).map(t => (
                  <button key={t.id} type="button" onClick={() => openLade('opvolging')} className="w-full text-left text-sm flex gap-2 hover:text-brand">
                    <span className={'text-xs shrink-0 pt-0.5 ' + ((t.herinnerOp || '') <= vandaag ? 'text-amber-600 font-semibold' : 'text-slate-400')}>{t.herinnerOp ? CGT.datumDM(t.herinnerOp) : ''}</span>
                    <span className="min-w-0">{t.tekst}</span>
                  </button>
                ))}
                {openTaken.length > 5 && <button type="button" onClick={() => openLade('opvolging')} className="text-xs text-brand hover:underline">+ {openTaken.length - 5} meer</button>}
              </div>
            )}
          </div>

        </aside>
      </div>
      <Modal open={!!opvolg} onClose={() => setOpvolg(null)} title="Opvolging toevoegen">
        {opvolg && <OpvolgModal start={opvolg} groepen={[g]} onClose={() => setOpvolg(null)}
          onSave={(gid, taak) => { onUpdate(x => ({ ...x, taken: [...CGT.takenVan(x), taak] })); setOpvolg(null); }} />}
      </Modal>
    </div>
  );
}

function GroepLijstKolommen({ g, state }) {
  const vandaag = CGT.vandaagISO();
  const p = CGT.planning(g, vandaag);
  const sigs = CGT.signalen(g, state, vandaag).filter(x => !x.verborgen);
  const urgent = sigs.filter(x => x.niveau === 'urgent').length, plannen = sigs.filter(x => x.niveau === 'binnenkort').length;
  const opvolgen = CGT.takenVan(g).filter(t => !CGT.taakKlaar(g, t, p.m).klaar && (!t.herinnerOp || t.herinnerOp <= vandaag)).length;
  let volgende = null;
  CGT.MOMENTEN.forEach(mo => { const x = p.m[mo.id]; if (x.status === 'gepland' && x.datum >= vandaag && (!volgende || x.datum < volgende.datum)) volgende = { naam: mo.naam, datum: x.datum }; });
  return (<>
    <td className="px-3 py-2 text-xs text-slate-600 whitespace-nowrap">{p.start && p.duur ? (p.fase === 'nog niet gestart' ? 'start ' + CGT.datumDM(p.start) : p.fase === 'afgelopen' ? 'afgelopen' : p.week > p.duur ? `week ${p.week}, loopt tot ${CGT.datumDM(p.eindDatum)}` : `week ${p.week} van ${p.duur}`) : <span className="text-slate-300">—</span>}</td>
    <td className="px-3 py-2 text-xs whitespace-nowrap">{volgende ? <><span className="font-medium text-ink">{volgende.naam}</span> <span className="text-slate-500">{CGT.datumKort(volgende.datum)}</span></> : <span className="text-slate-300">niets gepland</span>}</td>
    <td className="px-3 py-2"><div className="flex flex-wrap gap-1">
      {urgent > 0 && <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">{urgent} urgent</span>}
      {plannen > 0 && <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">{plannen} plannen</span>}
      {opvolgen > 0 && <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-sky-50 text-regio border border-sky-200">{opvolgen} opvolgen</span>}
    </div></td>
  </>);
}

function StudentenGroepenTab({ periode = '*', zetPeriode = () => {}, mijn = '', groepen, setGroepen, trajecten, setTrajecten, contacten, checklist = {}, setChecklist, externalDetail, clearExternalDetail, onOpenTraject, terugNaarTaken }) {
  const [detailId, setDetailId] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [zoek, setZoek] = useState('');
  const [fThema, setFThema] = useState('');
  const [fInst, setFInst] = useState('');
  const [fCG, setFCG] = useState('');
  const fileRef = React.useRef(null);
  // import-modal met tabbladkeuze
  const [impOpen, setImpOpen] = useState(false);
  const [impSheets, setImpSheets] = useState([]);
  const [impSheet, setImpSheet] = useState('');
  const [impParsed, setImpParsed] = useState(null);
  const [impChecklist, setImpChecklist] = useState(true);
  const [impSem, setImpSem] = useState('');
  // semester voor de import: uit de naam van het tabblad ("26-27 sem 1"), anders het gekozen of huidige semester
  const semVoorTabblad = (naam) => { const x = CGT.parseSemester(naam); return x ? semNaam(semesterVan(x.start)) : ''; };
  const impWbRef = React.useRef(null);
  const impChecklistTab = () => { const wb = impWbRef.current; if (!wb) return ''; return wb.SheetNames.find(n => CGT.isChecklistTabblad(window.XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '', raw: true }))) || ''; };

  useEffect(() => {
    if (externalDetail) { setDetailId(externalDetail); clearExternalDetail && clearExternalDetail(); }
  }, [externalDetail]);

  const instellingen = useMemo(() => [...new Set(groepen.map(g=>g.onderwijsinstelling).filter(Boolean))].sort(), [groepen]);
  const cgContacten = useMemo(() => losseNamen(groepen.map(g => g.contactCG).filter(Boolean), TEAM_NAMEN), [groepen]);
  const fSem = periode, setFSem = zetPeriode;
  const semesterKeuzes = useMemo(() => {
    const tel = new Map();
    groepen.forEach(g => { const k = groepSemester(g); tel.set(k, (tel.get(k) || 0) + 1); });
    [huidigSemesterNaam(), volgendSemesterNaam()].forEach(k => { if (!tel.has(k)) tel.set(k, 0); });
    if (fSem && fSem !== '*' && fSem !== '-' && !tel.has(fSem)) tel.set(fSem, 0);
    const zonder = tel.get('') || 0; tel.delete('');
    return { lijst: [...tel.entries()].map(([naam, n]) => ({ naam, n })).sort((a, b) => semesterVolgorde(b.naam) - semesterVolgorde(a.naam)), zonder };
  }, [groepen, fSem]);
  const semGekozen = fSem && fSem !== '*' && fSem !== '-' ? fSem : '';

  const filtered = useMemo(() => {
    const q = zoek.trim().toLowerCase();
    return groepen.filter(g => {
      if (fThema && g.thema !== fThema) return false;
      if (fInst && g.onderwijsinstelling !== fInst) return false;
      if (fCG && !heeftNaam(g.contactCG, fCG)) return false;
      if (!inWerkperiode(groepSemester(g), fSem)) return false;
      if (mijn && !groepVanMij(g, mijn)) return false;
      if (q) {
        const blob = [g.groepsnummer,g.thema,g.titel,g.onderwijsinstelling,g.opleiding,g.contactCG,g.docent,
          ...(g.studenten||[]).map(s=>s.naam)].join(' ').toLowerCase();
        if (!blob.includes(q)) return false;
      }
      return true;
    });
  }, [groepen, zoek, fThema, fInst, fCG, fSem, mijn]);

  const detail = groepen.find(g => g.id === detailId);

  function saveGroep(g) { setGroepen(prev => prev.some(x=>x.id===g.id) ? prev.map(x=>x.id===g.id?voegFormulierSamen(editing, g, x):x) : [...prev, g]); setFormOpen(false); setEditing(null); setDetailId(g.id); }
  function delGroep(id) { if (!confirm('Deze studentengroep verwijderen?')) return; setGroepen(prev => prev.filter(g => g.id !== id)); setDetailId(null); }

  // parse één werkblad → studentengroepen (robuust voor wisselende lay-outs)
  function parseGroepenSheet(sheetNaam) {
    const wb = impWbRef.current; if (!wb) return [];
    const ws = wb.Sheets[sheetNaam];
    const matrix = window.XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true });
    if (!matrix.length) return [];
    // headerrij = eerste rij met 'naam'/'namen' (of anders met 'groep'); de "Groep"-kolom heeft vaak een lege kop
    let hdr = matrix.findIndex(r => r.some(c => /\bnaam|namen/.test(String(c).toLowerCase())));
    if (hdr < 0) hdr = matrix.findIndex(r => r.some(c => String(c).toLowerCase().includes('groep')));
    if (hdr < 0) hdr = 0;
    const heads = matrix[hdr].map(c => String(c).toLowerCase());
    const col = (...pats) => heads.findIndex(h => pats.some(p => h.includes(p)));
    let cGroep = col('groep'); if (cGroep < 0) cGroep = 0; // lege kop → eerste kolom
    const cTitel = col('onderwerp', 'titel', 'traject'), cVorm = col('vorm'),
          cInst = col('instelling', 'onderwijs', 'hogeschool'), cOpl = col('opleiding'),
          cMinor = heads.findIndex((h, i) => h.includes('minor') && i !== cOpl),
          cCG = col('campus gouda', 'contact campus', 'contact cg', 'cg'), cDoc = col('docent'),
          cDocMail = heads.findIndex(h => h.includes('mail') && h.includes('docent')),
          cWeek = col('wekelijk', 'afspraak'), cKick = col('kick'), cTussen = col('tussen'), cEind = col('eind'), cKennis = col('kennismaking'),
          cNaam = col('namen', 'naam', 'student'), cWoon = col('woonplaats'),
          cTel = col('telefoon', 'tel '), cPrive = col('prive', 'privé');
    const cMail = heads.findIndex((h, i) => h.includes('mail') && i !== cDocMail && !h.includes('docent'));
    const themaNamen = ['Zorg', 'Bodem', 'Logistiek'];
    const get = (row, idx) => idx >= 0 ? String(row[idx] == null ? '' : row[idx]).trim() : '';
    const opl = (row) => [get(row, cOpl), get(row, cMinor)].filter(Boolean).join(' / ');
    const themaFallback = THEMAS.find(t => sheetNaam.toLowerCase().includes(t.toLowerCase())) || '';
    const out = []; let huidig = null, huidigThema = themaFallback;
    const sem = CGT.parseSemester(sheetNaam);
    const ref = sem ? sem.ref : CGT.vandaagISO();
    const moment = (row, c) => c >= 0 ? CGT.parseNLDatum(row[c], ref) : { datum: '', tijd: '', status: 'open', notitie: '' };
    for (let i = hdr + 1; i < matrix.length; i++) {
      const row = matrix[i];
      const nonEmpty = row.map(c => String(c == null ? '' : c).trim()).filter(Boolean);
      if (nonEmpty.length === 0) continue;
      if (nonEmpty.length <= 1) { // thema-tussenkop
        const hit = themaNamen.find(t => t.toLowerCase() === nonEmpty[0].toLowerCase());
        if (hit) { huidigThema = hit; continue; }
      }
      const naam = get(row, cNaam);
      const student = naam ? { id: uid(), naam, woonplaats: get(row, cWoon), mail: get(row, cMail), telefoon: get(row, cTel), priveMail: get(row, cPrive), isContact: false } : null;
      const groepVal = get(row, cGroep);
      // alleen regels die op een groepsnummer lijken ("Groep 1.1", "1.4b"); samenvattingen onderaan overslaan
      if (groepVal && !/^(groep\s*)?\d/i.test(groepVal)) { huidig = null; continue; }
      if (groepVal) {
        const titel = get(row, cTitel);
        const tr = trajecten.find(t => t.titel && normaliseerOrg(t.titel) === normaliseerOrg(titel));
        huidig = {
          id: uid(), groepsnummer: groepVal, trajectId: tr ? tr.id : '',
          thema: huidigThema || (tr ? tr.thema : 'Zorg'), titel,
          vorm: get(row, cVorm), onderwijsinstelling: get(row, cInst), opleiding: opl(row),
          contactCG: get(row, cCG), docent: get(row, cDoc), docentMail: get(row, cDocMail),
          wekelijkseAfspraak: get(row, cWeek),
          kickoff: parseExcelDatum(row[cKick]), tussenpresentatie: parseExcelDatum(row[cTussen]), eindpresentatie: parseExcelDatum(row[cEind]),
          studenten: student ? [student] : [],
          momenten: { kennismaking: moment(row, cKennis), kickoff: moment(row, cKick), tussen: moment(row, cTussen), eind: moment(row, cEind) },
          duurWeken: CGT.parseDuur(get(row, cVorm)) || null,
        };
        if (student && student.telefoon) student.isContact = true;
        out.push(huidig);
      } else if (huidig) {
        // de duur staat vaak een regel lager in de kolom Traject ("20 weken")
        if (!huidig.duurWeken) huidig.duurWeken = CGT.parseDuur(get(row, cTitel)) || CGT.parseDuur(get(row, cVorm)) || null;
        if (student) {
          if (student.telefoon && !huidig.studenten.some(x => x.isContact)) student.isContact = true;
          huidig.studenten.push(student);
        }
      }
    }
    return out;
  }
  function handleImportExcel(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (!window.XLSX) { alert('Excel-bibliotheek nog niet geladen, probeer het zo nog eens.'); return; }
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const wb = window.XLSX.read(ev.target.result, { type: 'binary' });
        impWbRef.current = wb;
        setImpSheets(wb.SheetNames);
        // standaard: tabblad met "sem 2" of anders het eerste met "groep" in de naam
        const metSem = wb.SheetNames.map(n => ({ n, s: CGT.parseSemester(n) })).filter(x => x.s).sort((a, b) => b.s.start.localeCompare(a.s.start));
        const def = (metSem[0] && metSem[0].n) || wb.SheetNames.find(n => /sem\s*2/i.test(n)) || wb.SheetNames.find(n => /groep/i.test(n)) || wb.SheetNames[0];
        setImpSheet(def);
        setImpSem(semVoorTabblad(def) || (fSem && fSem !== '*' && fSem !== '-' ? fSem : volgendSemesterNaam()));
        setImpParsed(parseGroepenSheet(def));
        setImpOpen(true);
      } catch (err) { alert('Kon het Excel-bestand niet inlezen: ' + err.message); }
    };
    reader.readAsBinaryString(file);
  }
  function kiesImpSheet(naam) { setImpSheet(naam); const sv = semVoorTabblad(naam); if (sv) setImpSem(sv); try { setImpParsed(parseGroepenSheet(naam)); } catch (e) { setImpParsed([]); } }
  function bevestigGroepImport(vervang, samenvoegen) {
    const g2 = (impParsed || []).map(g => ({ ...g, semester: impSem || g.semester || '' }));
    if (!g2.length) return;
    // alleen groepen van hetzelfde semester samenvoegen of vervangen; andere semesters blijven ongemoeid
    const sem = impSem;
    const zelfdeSem = groepen.filter(g => groepSemester(g) === sem), andereSem = groepen.filter(g => groepSemester(g) !== sem);
    // groepen waarvan het traject (nog) niet bestaat → maak een GEARCHIVEERD traject en koppel
    const bestaand = new Map(trajecten.filter(t => t.titel).map(t => [normaliseerOrg(t.titel), t.id]));
    const nieuweTraj = [];
    g2.forEach(g => {
      if (g.trajectId) return;
      const titel = (g.titel || '').trim();
      if (!titel) return;
      const key = normaliseerOrg(titel);
      if (bestaand.has(key)) { g.trajectId = bestaand.get(key); return; }
      const nt = { ...leegTraject(), titel, thema: THEMAS.includes(g.thema) ? g.thema : 'Zorg', gearchiveerd: true, status: 'Afgerond' };
      bestaand.set(key, nt.id); nieuweTraj.push(nt); g.trajectId = nt.id;
    });
    if (nieuweTraj.length && setTrajecten) setTrajecten(prev => [...prev, ...nieuweTraj]);
    // samenvoegen: bestaande groepen (zelfde thema en nummer) bijwerken, taken en vinkjes blijven staan
    let doel = g2, bericht = '';
    if (samenvoegen) {
      const r = CGT.voegImportSamen(zelfdeSem, g2);
      doel = r.groepen.filter(g => [...r.koppel.values()].includes(g.id));
      setGroepen([...andereSem, ...r.groepen]);
      bericht = `${r.bijgewerkt} groep(en) bijgewerkt, ${r.nieuw} nieuw.`;
    } else setGroepen(prev => vervang ? [...prev.filter(g => groepSemester(g) !== sem), ...g2] : [...prev, ...g2]);
    if (sem) setFSem(sem);
    // vinkjes uit het tabblad "Checklist projectleiders": alleen lege punten aanvullen
    const tab = impChecklistTab();
    if (impChecklist && tab && setChecklist) {
      const kolommen = CGT.parseChecklistTabblad(window.XLSX.utils.sheet_to_json(impWbRef.current.Sheets[tab], { header: 1, defval: '', raw: true }));
      let n = 0;
      const extra = {};
      kolommen.forEach(k => { const g = CGT.vindGroepVoorKolom(doel, k); if (g) { extra[g.id] = k.waarden; n++; } });
      setChecklist(prev => {
        const uit = { ...prev };
        Object.entries(extra).forEach(([gid, w]) => { uit[gid] = { ...w, ...(uit[gid] || {}) }; });
        return uit;
      });
      bericht += `\nVinkjes uit "${tab}" overgenomen voor ${n} groep(en).`;
    }
    const studn = g2.reduce((n, g) => n + g.studenten.length, 0);
    setImpOpen(false); setImpParsed(null); impWbRef.current = null;
    alert(`${g2.length} groep(en) ingelezen (${studn} studenten). ${bericht}` + (nieuweTraj.length ? `\n${nieuweTraj.length} ontbrekend(e) traject(en) als 'gearchiveerd' toegevoegd en gekoppeld.` : ''));
  }

  const trajTitel = (g) => (trajecten.find(t => t.id === g.trajectId) || {}).titel || g.titel || '';
  const datumStempel = () => new Date().toISOString().slice(0, 10);

  // Schone Power BI-export: één rij per student, groepsgegevens herhaald, aparte Thema-kolom
  function exportExcelSchoon() {
    if (!window.XLSX) { alert('Excel-bibliotheek nog niet geladen.'); return; }
    if (!groepen.length) { alert('Geen studentengroepen om te exporteren.'); return; }
    const headers = ['Thema','Groep','Traject','Vorm traject','Namen','Woonplaats','Mailadressen',
      'Telefoonnummer contactpersoon','Privé mailadressen (op basis van vrijwilligheid)','Onderwijsinstelling',
      'Opleiding / minor','Contact Campus Gouda','Docentbegeleider','Mailadres docent','Wekelijkse afspraak',
      'Kick-off','Tussenpresentatie','Eindpresentatie'];
    const rows = [headers];
    groepen.forEach(g => {
      const tr = trajTitel(g);
      const studs = (g.studenten && g.studenten.length) ? g.studenten : [null];
      studs.forEach(s => {
        rows.push([
          g.thema || '', g.groepsnummer || '', tr, g.vorm || '',
          s ? s.naam : '', s ? s.woonplaats : '', s ? s.mail : '', s ? s.telefoon : '', s ? s.priveMail : '',
          g.onderwijsinstelling || '', g.opleiding || '', g.contactCG || '', g.docent || '', g.docentMail || '',
          g.wekelijkseAfspraak || '', g.kickoff || '', g.tussenpresentatie || '', g.eindpresentatie || '',
        ]);
      });
    });
    const ws = window.XLSX.utils.aoa_to_sheet(rows);
    const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, 'Studentengroepen');
    window.XLSX.writeFile(wb, `Studentengroepen_export_${datumStempel()}.xlsx`);
  }

  // Exacte-spiegel-export: originele lay-out (groepsgegevens alleen op eerste rij, thema's als tussenkopjes)
  function exportExcelSpiegel() {
    if (!window.XLSX) { alert('Excel-bibliotheek nog niet geladen.'); return; }
    if (!groepen.length) { alert('Geen studentengroepen om te exporteren.'); return; }
    const headers = ['Groep','Traject','Vorm traject','Namen','Woonplaats','Mailadressen',
      'Telefoonnummer contactpersoon','Privé mailadressen (op basis van vrijwilligheid)','Onderwijsinstelling',
      'Opleiding / minor','Contact Campus Gouda','Docentbegeleider','Mailadres docent','Wekelijkse afspraak',
      'Kick-off','Tussenpresentatie','Eindpresentatie'];
    const rows = [headers];
    const byThema = {};
    groepen.forEach(g => { const th = g.thema || 'Overig'; (byThema[th] = byThema[th] || []).push(g); });
    const themas = [...new Set([...THEMAS, 'Overig', ...Object.keys(byThema)])].filter(th => byThema[th]);
    themas.forEach(th => {
      rows.push([th]); // tussenkopje per thema
      byThema[th].forEach(g => {
        const tr = trajTitel(g);
        const studs = (g.studenten && g.studenten.length) ? g.studenten : [null];
        studs.forEach((s, i) => {
          const first = i === 0;
          rows.push([
            first ? (g.groepsnummer || '') : '', first ? tr : '', first ? (g.vorm || '') : '',
            s ? s.naam : '', s ? s.woonplaats : '', s ? s.mail : '', s ? s.telefoon : '', s ? s.priveMail : '',
            first ? (g.onderwijsinstelling || '') : '', first ? (g.opleiding || '') : '', first ? (g.contactCG || '') : '',
            first ? (g.docent || '') : '', first ? (g.docentMail || '') : '', first ? (g.wekelijkseAfspraak || '') : '',
            first ? (g.kickoff || '') : '', first ? (g.tussenpresentatie || '') : '', first ? (g.eindpresentatie || '') : '',
          ]);
        });
      });
    });
    const ws = window.XLSX.utils.aoa_to_sheet(rows);
    const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, 'Studentengroepen');
    window.XLSX.writeFile(wb, `Studentengroepen_export_spiegel_${datumStempel()}.xlsx`);
  }

  if (detail) {
    return (
      <div>
        <GroepDetail groep={detail} trajecten={trajecten}
          checklistState={checklist[detail.id] || {}}
          onZetChecklist={(key, waarde) => setChecklist && setChecklist(prev => {
            const cur = { ...(prev[detail.id] || {}) };
            if (waarde === undefined) delete cur[key]; else cur[key] = waarde;
            return { ...prev, [detail.id]: cur };
          })}
          onUpdate={(fn) => setGroepen(prev => prev.map(x => x.id === detail.id ? fn(x) : x))}
          setGroepen={setGroepen}
          onBack={() => { setDetailId(null); if (terugNaarTaken) terugNaarTaken(); }}
          onEdit={() => { setEditing(detail); setFormOpen(true); }}
          onDelete={() => delGroep(detail.id)}
          onOpenTraject={onOpenTraject} />
        <Modal open={formOpen} onClose={() => { setFormOpen(false); setEditing(null); }} title="Studentengroep bewerken" wide>
          <AndereWijziging origineel={editing} huidig={editing && groepen.find(x => x.id === editing.id)} wat="deze groep" />
          <GroepForm initial={editing || { ...leegGroep(), semester: semGekozen || huidigSemesterNaam() }} trajecten={trajecten} contacten={contacten} groepen={groepen} onSave={saveGroep} onCancel={() => { setFormOpen(false); setEditing(null); }} />
        </Modal>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <input value={zoek} onChange={e=>setZoek(e.target.value)} placeholder="Zoek groepen of studenten…"
          className="flex-1 min-w-[160px] border border-slate-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40" />
        <button onClick={() => fileRef.current && fileRef.current.click()} className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">Excel-import</button>
        <input ref={fileRef} type="file" accept=".xlsx,.xls" onChange={handleImportExcel} className="hidden" />
        <button onClick={exportExcelSchoon} className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm hover:bg-slate-50" title="Schone tabel voor Power BI: één rij per student, Thema-kolom">Exporteer naar Excel</button>
        <button onClick={exportExcelSpiegel} className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm text-slate-500 hover:bg-slate-50" title="Originele lay-out: groepsgegevens op eerste rij, thema's als tussenkopjes">Originele lay-out</button>
        <button onClick={() => { setEditing({ ...leegGroep(), semester: semGekozen || huidigSemesterNaam() }); setFormOpen(true); }} className="px-3 py-1.5 rounded-lg bg-brand text-white text-sm font-medium hover:bg-branddark">+ Nieuwe groep</button>
      </div>
      <div className="flex flex-wrap gap-2 mb-4 items-center">
        <select value={fThema} onChange={e=>setFThema(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm">
          <option value="">Alle thema's</option>{THEMAS.map(x=><option key={x}>{x}</option>)}
        </select>
        <select value={fInst} onChange={e=>setFInst(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm">
          <option value="">Alle onderwijsinstellingen</option>{instellingen.map(x=><option key={x}>{x}</option>)}
        </select>
        <select value={fCG} onChange={e=>setFCG(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm">
          <option value="">Alle CG-contacten</option>{cgContacten.map(x=><option key={x}>{x}</option>)}
        </select>
        {(() => {
          const zonder = filtered.filter(g => !groepSemester(g));
          if (!zonder.length) return null;
          const doel = semGekozen || huidigSemesterNaam();
          return (
            <div className="w-full rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 flex flex-wrap items-center gap-2">
              <span className="flex-1 min-w-[240px]">{zonder.length} groep{zonder.length === 1 ? '' : 'en'} in deze lijst {zonder.length === 1 ? 'heeft' : 'hebben'} nog geen semester en geen datum. Die staan voorlopig bij het huidige semester.</span>
              <button type="button" onClick={() => { if (confirm(zonder.length + ' groep(en) in ' + doel + ' zetten? Je kunt het semester per groep later nog aanpassen.')) setGroepen(prev => prev.map(g => zonder.some(z => z.id === g.id) ? { ...g, semester: doel } : g)); }}
                className="px-2 py-1 rounded-md border border-amber-300 text-xs font-medium hover:bg-amber-100">Zet ze in {doel}</button>
            </div>
          );
        })()}
        {semGekozen && !groepen.some(g => groepSemester(g) === semGekozen) && (
          <div className="basis-full rounded-lg border border-brandlight bg-brandlight/30 px-3 py-2 text-sm text-branddark">
            Nog geen groepen in <strong>{semGekozen}</strong>. Nieuw semester? Importeer het studentenoverzicht met <strong>Excel-import</strong> of voeg groepen toe met <strong>+ Nieuwe groep</strong>. De groepen van eerdere semesters blijven bewaard; kies ze hierboven bij het semester.
          </div>
        )}
        <button onClick={() => { setZoek(''); setFThema(''); setFInst(''); setFCG(''); }} className="text-sm text-slate-500 hover:text-slate-700 underline">Wissen</button>
        <span className="text-sm text-slate-400 ml-auto">{filtered.length} van {groepen.length}</span>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-500 text-left">
            <tr>
              <th className="px-3 py-2 font-semibold">Groep</th>
              <th className="px-3 py-2 font-semibold">Thema</th>
              <th className="px-3 py-2 font-semibold">Onderwijsinstelling</th>
              <th className="px-3 py-2 font-semibold">Onderwerp</th>
              <th className="px-3 py-2 font-semibold">Senior / junior CG</th>
              <th className="px-3 py-2 font-semibold">Voortgang</th>
              <th className="px-3 py-2 font-semibold">Volgende moment</th>
              <th className="px-3 py-2 font-semibold">Aandacht</th>
              <th className="px-3 py-2 font-semibold text-right">Studenten</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(g => (
              <tr key={g.id} onClick={() => setDetailId(g.id)} className="border-t border-slate-100 hover:bg-brandlight/40 cursor-pointer">
                <td className={'px-3 py-2 font-medium text-ink ' + themaStreep(g)}>{g.groepsnummer}</td>
                <td className="px-3 py-2">{g.thema ? <Badge className={THEMA_KLEUR[g.thema]||THEMA_KLEUR['Overig']}>{g.thema}</Badge> : '—'}</td>
                <td className="px-3 py-2 text-slate-600">{g.onderwijsinstelling || '—'}</td>
                <td className="px-3 py-2 text-slate-600">{g.titel || '—'}</td>
                <td className="px-3 py-2 text-slate-600">{(() => { const r = cgRollenVan(g); return r.senior || r.junior ? <>{r.senior || '—'} <span className="text-slate-400">/</span> {r.junior || '—'}</> : '—'; })()}</td>
                <GroepLijstKolommen g={g} state={checklist[g.id]} />
                <td className="px-3 py-2 text-right text-slate-600">{(g.studenten||[]).length}</td>
              </tr>
            ))}
            {filtered.length === 0 && <tr><td colSpan="9" className="px-3 py-8 text-center text-slate-400">Geen groepen. Voeg er een toe of importeer het Excel-bestand.</td></tr>}
          </tbody>
        </table>
      </div>

      <Modal open={formOpen} onClose={() => { setFormOpen(false); setEditing(null); }} title={editing && groepen.some(g=>g.id===editing.id) ? 'Studentengroep bewerken' : 'Nieuwe studentengroep'} wide>
        <AndereWijziging origineel={editing} huidig={editing && groepen.find(x => x.id === editing.id)} wat="deze groep" />
          <GroepForm initial={editing || { ...leegGroep(), semester: semGekozen || huidigSemesterNaam() }} trajecten={trajecten} contacten={contacten} groepen={groepen} onSave={saveGroep} onCancel={() => { setFormOpen(false); setEditing(null); }} />
      </Modal>

      <Modal open={impOpen} onClose={() => { setImpOpen(false); setImpParsed(null); impWbRef.current = null; }} title="Studentengroepen importeren">
        <div className="space-y-4">
          <Field label="Welk tabblad importeren?">
            <select className={inputCls} value={impSheet} onChange={e => kiesImpSheet(e.target.value)}>
              {impSheets.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Voor welk semester?">
            <select className={inputCls} value={impSem} onChange={e => setImpSem(e.target.value)} data-gewoon>
              {[...new Set([...SEMESTERS, huidigSemesterNaam(), volgendSemesterNaam(), impSem].filter(Boolean))].sort((a, b) => semesterVolgorde(b) - semesterVolgorde(a)).map(x => <option key={x} value={x}>{x}</option>)}
            </select>
            <span className="block text-xs text-slate-500 mt-1">De groepen komen in dit semester. Groepen van andere semesters blijven staan en worden niet overschreven{groepen.some(g => groepSemester(g) === impSem) ? <>; er staan al {groepen.filter(g => groepSemester(g) === impSem).length} groepen in {impSem}</> : null}.</span>
          </Field>
          <div className="bg-brandlight/50 border border-brand/20 rounded-lg p-3 text-sm">
            <strong>{(impParsed || []).length} groep(en)</strong> herkend{impParsed ? ` · ${impParsed.reduce((n,g)=>n+g.studenten.length,0)} studenten` : ''}.
            {(impParsed || []).length > 0 && (
              <div className="mt-2 max-h-44 overflow-y-auto space-y-0.5">
                {impParsed.map((g,i) => (
                  <div key={i} className="text-xs text-slate-600 flex items-center gap-2">
                    <Badge className={THEMA_KLEUR[g.thema] || THEMA_KLEUR['Overig']}>{g.thema}</Badge>
                    <span className="font-medium">{g.groepsnummer}</span>
                    <span className="flex-1 truncate">{g.titel}</span>
                    <span className="text-slate-400">{g.studenten.length} st.</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          {(impParsed || []).length > 0 && (() => {
            const metDatum = impParsed.filter(g => g.momenten && Object.values(g.momenten).some(m => m.status === 'gepland')).length;
            const metDuur = impParsed.filter(g => g.duurWeken).length;
            return <p className="text-xs text-slate-600">Planning herkend: {metDatum} groepen met een vaste datum, {metDuur} met een duur. Wat niet als datum te lezen is, komt bij de notitie van het moment.</p>;
          })()}
          {impChecklistTab() && (
            <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" className="accent-brand" checked={impChecklist} onChange={e => setImpChecklist(e.target.checked)} />
              Ook de vinkjes uit “{impChecklistTab()}” overnemen (alleen punten die hier nog leeg zijn)</label>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <button onClick={() => { setImpOpen(false); setImpParsed(null); }} className="px-4 py-2 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">Annuleren</button>
            <button onClick={() => bevestigGroepImport(false, true)} disabled={!(impParsed||[]).length} className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-branddark disabled:opacity-40" title="Bestaande groepen met hetzelfde thema en nummer bijwerken; taken, opvolging en vinkjes blijven staan">Bijwerken en aanvullen</button>
            <button onClick={() => bevestigGroepImport(false)} disabled={!(impParsed||[]).length} className="px-4 py-2 rounded-lg border border-slate-300 text-sm hover:bg-slate-50 disabled:opacity-40">Toevoegen aan bestaande</button>
            <button onClick={() => { if (confirm('Alle groepen van ' + (impSem || 'dit semester') + ' vervangen door de import? Groepen van andere semesters blijven staan.')) bevestigGroepImport(true); }} disabled={!(impParsed||[]).length} className="px-4 py-2 rounded-lg border border-rose-300 text-rose-600 text-sm hover:bg-rose-50 disabled:opacity-40">Vervang groepen van dit semester</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

/* ============================================================
   BESTANDSSYNCHRONISATIE (File System Access API + SharePoint/OneDrive)
   localStorage blijft offline cache; crm-data.json is leidend.
   ============================================================ */
const FSA_SUPPORTED = typeof window !== 'undefined' && 'showOpenFilePicker' in window;
const MAP_SUPPORTED = typeof window !== 'undefined' && 'showDirectoryPicker' in window;

// --- IndexedDB om de (niet-serialiseerbare) FileSystemFileHandle te bewaren ---
const IDB_DB = 'cgt_crm_fs', IDB_STORE = 'handles', IDB_KEY = 'dataFileHandle', IDB_FB_KEY = 'feedbackFileHandle';
function idbOpen() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function idbGet(key) {
  const db = await idbOpen();
  return new Promise((resolve, reject) => {
    const rq = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).get(key);
    rq.onsuccess = () => resolve(rq.result); rq.onerror = () => reject(rq.error);
  });
}
async function idbSet(key, val) {
  const db = await idbOpen();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(val, key);
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
  });
}
async function idbDel(key) {
  const db = await idbOpen();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(key);
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
  });
}

// --- Bundel-helpers (zelfde formaat als exportData) ---
// veilige defaults zodat een onvolledig bestand niet crasht
function coreFromData(d) {
  d = d || {};
  return {
    trajecten: Array.isArray(d.trajecten) ? d.trajecten : [],
    contacten: Array.isArray(d.contacten) ? d.contacten : [],
    uren: Array.isArray(d.uren) ? d.uren : [],
    targets: (d.targets && typeof d.targets === 'object') ? d.targets : {},
    groepen: Array.isArray(d.groepen) ? d.groepen : [],
    checklist: (d.checklist && typeof d.checklist === 'object') ? d.checklist : {},
    team: Array.isArray(d.team) ? d.team : [],
    evaluaties: Array.isArray(d.evaluaties) ? d.evaluaties : [],
    verbeterpunten: Array.isArray(d.verbeterpunten) ? d.verbeterpunten : [],
    weekuren: Array.isArray(d.weekuren) ? d.weekuren : [],
    feedback: Array.isArray(d.feedback) ? d.feedback : [],
  };
}
// stabiele string van de datasets (zónder vluchtige exportedAt) voor wijzigingsdetectie
// feedback zit NIET in de hoofdbundel — die heeft een eigen koppelbaar bestand
function coreString(c) {
  return JSON.stringify([c.trajecten, c.contacten, c.uren, c.targets, c.groepen, c.checklist, c.team || [], c.evaluaties || [], c.verbeterpunten || [], c.weekuren || []]);
}
function buildPayload(c) {
  return { app: 'Campus Gouda CRM', version: 4, exportedAt: new Date().toISOString(),
    trajecten: c.trajecten, contacten: c.contacten, uren: c.uren, targets: c.targets, groepen: c.groepen, checklist: c.checklist, team: c.team || [], evaluaties: c.evaluaties || [], verbeterpunten: c.verbeterpunten || [], weekuren: c.weekuren || [] };
}
// --- los feedbackbestand (crm-feedback.json) ---
function feedbackUitData(d) { return (d && Array.isArray(d.feedback)) ? d.feedback : (Array.isArray(d) ? d : []); }
function mergeFeedback(a, b) {
  const m = new Map();
  [...(a || []), ...(b || [])].forEach(f => { if (f && f.id) m.set(f.id, f); });
  return [...m.values()].sort((x, y) => String(x.datum).localeCompare(String(y.datum)));
}
// Veiligheid: alleen een leeg bestand of een feedbackbestand is goed — nooit crm-data.json of een wijzigingenbestand
function geenFeedbackBestandFout() {
  const e = new Error('Dit is niet het feedbackbestand. Kies crm-feedback.json, of koppel alleen de gedeelde map via ⚙ Opslag: dan gebruikt de app crm-feedback.json in die map vanzelf.');
  e.name = 'GeenFeedbackBestand';
  return e;
}
function isFeedbackInhoud(text) {
  if (!text.trim()) return true;
  let d; try { d = JSON.parse(text); } catch (e) { return false; }
  return Array.isArray(d) || (d && typeof d === 'object' && Array.isArray(d.feedback));
}
async function leesFeedbackBestand(handle) {
  if (/^crm-data/i.test(handle.name || '')) throw geenFeedbackBestandFout();
  const file = await handle.getFile();
  const text = await file.text();
  if (!isFeedbackInhoud(text)) throw geenFeedbackBestandFout();
  return { lijst: text.trim() ? feedbackUitData(JSON.parse(text)) : [], lastModified: file.lastModified };
}
async function schrijfFeedbackBestand(handle, lijst) {
  if (/^crm-data/i.test(handle.name || '') || !isFeedbackInhoud(await (await handle.getFile()).text())) throw geenFeedbackBestandFout();
  const w = await handle.createWritable();
  await w.write(JSON.stringify({ app: 'Campus Gouda CRM feedback', exportedAt: new Date().toISOString(), feedback: lijst }, null, 2));
  await w.close();
  return (await handle.getFile()).lastModified;
}
async function fsaReadBundle(handle) {
  const file = await handle.getFile();
  const text = await file.text();
  if (!text.trim()) return { data: null, lastModified: file.lastModified }; // leeg bestand
  return { data: JSON.parse(text), lastModified: file.lastModified };
}
async function fsaWriteBundle(handle, payload) {
  const writable = await handle.createWritable();
  await writable.write(JSON.stringify(payload, null, 2));
  await writable.close();
  const file = await handle.getFile();
  return file.lastModified;
}

// foutmelding bij koppelen: wat de gebruiker kan controleren, plus de technische melding
function koppelFoutTekst(e) {
  const tech = e ? (e.name + ': ' + e.message) : 'onbekende fout';
  if (e && e.name === 'GeenFeedbackBestand') return e.message;
  if (e && /InvalidModification|NoModificationAllowed|NotReadable|InvalidState/.test(e.name)) {
    return 'Koppelen mislukt: de app kon niet in de map schrijven.\n\nControleer:\n' +
      '• Heb je de MAP gekozen, niet een bestand erin?\n' +
      '• Staat de map echt op je computer? Klik er in de Finder of Verkenner met de rechtermuisknop op en kies "Altijd op dit apparaat bewaren".\n' +
      '• Draait OneDrive (wolkje met groen vinkje)?\n\nTechnisch: ' + tech;
  }
  return 'Koppelen mislukt: ' + tech;
}

// Team en rollen beheren (staat in de gedeelde gegevens, dus iedereen ziet hetzelfde team)
function NamenGelijktrekken({ team, gegevens, onToepassen }) {
  const teamNamen = (team || []).map(p => String(p.naam || '').trim()).filter(Boolean);
  const [rijen, setRijen] = useState(null); // [{ naam, aantal, naar }]
  const zoek = () => {
    const tel = namenInGegevens(gegevens);
    setRijen([...tel].filter(([n]) => !teamNamen.includes(n))
      .map(([naam, aantal]) => ({ naam, aantal, naar: teamNaamVoor(naam, teamNamen) }))
      .sort((a, b) => (b.naar ? 1 : 0) - (a.naar ? 1 : 0) || a.naam.localeCompare(b.naam, 'nl')));
  };
  const tabel = Object.fromEntries((rijen || []).filter(r => r.naar).map(r => [r.naam, r.naar]));
  const aantalTeVervangen = (rijen || []).filter(r => r.naar).reduce((t, r) => t + r.aantal, 0);
  if (!teamNamen.length) return null;
  return (
    <div className="pt-3 border-t border-slate-100 space-y-2">
      <div className="text-sm font-semibold text-ink">Namen gelijktrekken</div>
      <p className="text-xs text-slate-500">Zoekt in trajecten, groepen, contacten, gesprekken en uren naar andere schrijfwijzen van teamnamen, bijvoorbeeld een kleine letter of een achternaam erbij, en zet ze om naar de naam uit het team.</p>
      {!rijen && <button type="button" onClick={zoek} className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">Zoek andere schrijfwijzen</button>}
      {rijen && rijen.length === 0 && <p className="text-sm text-brand">✓ Alle namen in de gegevens zijn al gelijk aan het team.</p>}
      {rijen && rijen.length > 0 && (
        <>
          <div className="max-h-64 overflow-y-auto border border-slate-100 rounded-lg divide-y divide-slate-100">
            {rijen.map(r => (
              <div key={r.naam} className="flex flex-wrap items-center gap-2 px-2 py-1.5 text-sm">
                <span className="flex-1 min-w-[120px] text-slate-700">{r.naam} <span className="text-xs text-slate-400">({r.aantal}×)</span></span>
                <span className="text-slate-400">→</span>
                <select value={r.naar} onChange={e => setRijen(prev => prev.map(x => x.naam === r.naam ? { ...x, naar: e.target.value } : x))}
                  className="border border-slate-300 rounded-lg px-2 py-1 text-sm" aria-label={'Teamnaam voor ' + r.naam}>
                  <option value="">laten staan</option>
                  {teamNamen.map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={!aantalTeVervangen} onClick={() => { const n = onToepassen(tabel); alert(n + ' plek(ken) aangepast. De namen zijn nu overal gelijk aan het team.'); setRijen(null); }}
              className="px-3 py-1.5 rounded-lg bg-brand text-white text-sm font-medium hover:bg-branddark disabled:opacity-40">Toepassen ({aantalTeVervangen})</button>
            <span className="text-xs text-slate-400">Namen van buiten het team (bijv. oud-collega's) kun je laten staan.</span>
          </div>
        </>
      )}
    </div>
  );
}

function TeamBeheer({ team, onSave, onCancel, gegevens, onGelijktrekken }) {
  const [origineel] = useState(() => (team || []).map(p => ({ ...p })));
  const [rijen, setRijen] = useState(() => sorteerTeam(team).map(p => ({ ...p })));
  const zet = (id, k, v) => setRijen(prev => prev.map(r => r.id === id ? { ...r, [k]: v } : r));
  const voegToe = () => setRijen(prev => [...prev, { id: uid(), naam: '', rol: '' }]);
  const weg = (id) => setRijen(prev => prev.filter(r => r.id !== id));
  const opslaan = () => onSave(sorteerTeam(rijen.map(r => ({ ...r, naam: String(r.naam || '').trim(), rol: String(r.rol || '').trim(), email: String(r.email || '').trim() })).filter(r => r.naam)), origineel);
  return (
    <div className="space-y-3">
      <AndereWijziging origineel={sorteerTeam(origineel)} huidig={sorteerTeam(team)} wat="het team" />
      <p className="text-sm text-slate-500">Wie werkt er bij Campus Gouda, en in welke rol? Deze namen komen in de keuzelijsten: senior, junior, contact Campus Gouda en "jouw naam". Het team staat in de gedeelde map, dus iedereen ziet hetzelfde.</p>
      {rijen.length === 0 && <p className="text-sm text-slate-400 italic">Nog niemand ingevuld. Klik op "+ Persoon toevoegen".</p>}
      <div className="space-y-2">
        {rijen.map(r => (
          <div key={r.id} className="flex flex-wrap gap-2 items-center">
            <div className="flex-1 min-w-[140px]"><input className={inputCls} value={r.naam} onChange={e => zet(r.id, 'naam', e.target.value)} placeholder="Naam" aria-label="Naam" /></div>
            <div className="flex-1 min-w-[190px]"><input className={inputCls} list="cg-team-rollen" value={r.rol} onChange={e => zet(r.id, 'rol', e.target.value)} placeholder="Rol (kies of typ)" aria-label="Rol" /></div>
            <div className="flex-1 min-w-[200px]"><input className={inputCls} type="email" value={r.email || ''} onChange={e => zet(r.id, 'email', e.target.value)} placeholder="Werkmail (voor de takenmail)" aria-label="Mailadres" /></div>
            <button type="button" onClick={() => weg(r.id)} className="px-2 py-1 text-slate-400 hover:text-red-600" title="Verwijderen" aria-label={'Verwijder ' + (r.naam || 'persoon')}>✕</button>
          </div>
        ))}
      </div>
      <datalist id="cg-team-rollen">{TEAM_ROLLEN.map(x => <option key={x} value={x} />)}</datalist>
      <button type="button" onClick={voegToe} className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">+ Persoon toevoegen</button>
      <p className="text-xs text-slate-500">📧 <strong>Takenmail:</strong> wie hier een werkmail heeft, krijgt elke vrijdagochtend een mail met de eigen open taken (alleen als er iets openstaat). De app zet die mails klaar in <code>crm-takenmail.json</code> in de gedeelde map; een Power Automate-flow verstuurt ze.</p>
      {gegevens && onGelijktrekken && <NamenGelijktrekken team={team} gegevens={gegevens} onToepassen={onGelijktrekken} />}
      <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
        <button type="button" onClick={onCancel} className="px-4 py-2 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">Annuleren</button>
        <button type="button" onClick={opslaan} className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-branddark">Opslaan</button>
      </div>
    </div>
  );
}

// Feedback-paneel (in een modal) — opmerking achterlaten + verzamelde opmerkingen
function FeedbackBody({ feedback, status, onAdd, onDelete, onExport, onKoppel, onNieuw, onHeractiveer }) {
  const [naam, setNaam] = useState('');
  const [tekst, setTekst] = useState('');
  const sorted = [...feedback].sort((a, b) => String(b.datum).localeCompare(String(a.datum)));
  const verstuur = () => { if (!tekst.trim()) return; onAdd(naam, tekst); setTekst(''); };
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <input className={inputCls} value={naam} onChange={e => setNaam(e.target.value)} placeholder="Je naam (optioneel)" />
        <textarea className={inputCls + ' h-24'} value={tekst} onChange={e => setTekst(e.target.value)} placeholder="Je opmerking, idee of verbeterpunt…" />
        <div className="flex justify-end">
          <button onClick={verstuur} disabled={!tekst.trim()} className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-branddark disabled:opacity-40">Opmerking versturen</button>
        </div>
      </div>

      {/* status van het gedeelde feedbackbestand */}
      <div className="text-xs rounded-lg border p-2 flex flex-wrap items-center gap-2 justify-between"
        style={{ borderColor: status === 'verbonden' ? '#CAE5E0' : '#fde68a', background: status === 'verbonden' ? 'rgba(202,229,224,0.3)' : '#fffbeb' }}>
        <span className={status === 'verbonden' ? 'text-branddark' : 'text-amber-800'}>
          {status === 'unsupported' ? 'Gebruik Edge/Chrome om een gedeeld feedbackbestand te koppelen.'
            : status === 'verbonden' ? '● Gekoppeld aan crm-feedback.json — opmerkingen verzamelen automatisch van alle collega’s.'
            : status === 'prompt' ? 'Toegang tot het feedbackbestand moet opnieuw worden bevestigd.'
            : 'Nog niet gekoppeld — opmerkingen staan alleen lokaal. Koppel de gedeelde map via ⚙ Opslag: dan komen ze vanzelf in crm-feedback.json in die map.'}
        </span>
        {status !== 'unsupported' && (
          <span className="flex gap-2">
            {status === 'prompt' && <button onClick={onHeractiveer} className="px-2 py-1 rounded border border-amber-300 hover:bg-amber-100">Heractiveren</button>}
            <button onClick={onKoppel} className="px-2 py-1 rounded border border-slate-300 hover:bg-slate-50">Koppelen…</button>
            <button onClick={onNieuw} className="px-2 py-1 rounded border border-slate-300 hover:bg-slate-50">Nieuw aanmaken…</button>
          </span>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-slate-100 pt-3">
        <span className="text-xs font-semibold text-slate-600">Verzamelde opmerkingen ({feedback.length})</span>
        {feedback.length > 0 && <button onClick={onExport} className="text-sm text-brand hover:underline">Exporteer als .txt</button>}
      </div>
      <div className="space-y-2 max-h-72 overflow-y-auto">
        {sorted.map(f => (
          <div key={f.id} className="border border-slate-200 rounded-lg p-2 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-ink">{f.naam || 'Anoniem'}</span>
              <span className="flex items-center gap-2"><span className="text-xs text-slate-400">{f.datum}</span>
                <button onClick={() => onDelete(f.id)} className="text-xs text-slate-400 hover:text-rose-600">verwijderen</button></span>
            </div>
            <p className="text-slate-600 whitespace-pre-wrap mt-0.5">{f.tekst}</p>
          </div>
        ))}
        {feedback.length === 0 && <p className="text-sm text-slate-300">Nog geen opmerkingen.</p>}
      </div>
    </div>
  );
}

/* ============================================================
   CIJFERS: overzicht met tegels, verdelingen en eigen tabellen
   ============================================================ */
// schooljaar loopt van augustus t/m juli; semester 1 = aug t/m jan, semester 2 = feb t/m jul
function semesterVan(iso) {
  if (!iso || !/^\d{4}-\d{2}/.test(iso)) return null;
  const y = +iso.slice(0, 4), m = +iso.slice(5, 7);
  return m >= 8 ? { j: y, s: 1 } : m === 1 ? { j: y - 1, s: 1 } : { j: y - 1, s: 2 };
}
const semSleutel = x => x ? x.j + '-' + x.s : '';
const semLabel = k => { if (!k) return '(onbekend)'; const [j, s] = k.split('-').map(Number); return 'sem ' + s + ' ' + String(j).slice(2) + '/' + String(j + 1).slice(2); };
const semVolgende = x => x.s === 1 ? { j: x.j, s: 2 } : { j: x.j + 1, s: 1 };
const jaarLabel = j => j + '/' + (j + 1);
function inPeriode(iso, periode) {
  if (!periode || !periode.j) return true;
  const x = semesterVan(iso);
  return !!x && x.j === periode.j && (!periode.s || x.s === periode.s);
}
function semestersVanTraject(t) {
  return (t.semesters || []).map(n => { const m = String(n).match(/Semester\s*(\d)\s*(\d{4})/i); return m ? { j: +m[2], s: +m[1] } : null; }).filter(Boolean);
}
const CIJFER_UURTARIEF = 100;
const ONBEKEND = '(onbekend)';

function berekenCijfers({ trajecten = [], contacten = [], groepen = [], uren = [], evaluaties = [], verbeterpunten = [] }, periode) {
  const vandaag = CGT.vandaagISO();
  const orgNaam = new Map();
  const org = n => { const k = normaliseerOrg(n); if (!k || k === 'campusgouda') return ''; if (!orgNaam.has(k)) orgNaam.set(k, String(n).trim()); return k; };
  const orgInfo = new Map();
  const info = k => { if (!orgInfo.has(k)) orgInfo.set(k, { k, naam: orgNaam.get(k), themas: new Set(), type: '', regio: '', actief: new Set() }); return orgInfo.get(k); };
  contacten.forEach(c => { const k = org(c.organisatie); if (!k) return; const o = info(k); (c.themas || []).forEach(t => o.themas.add(t)); if (c.typeExtern && !o.type) o.type = c.typeExtern; const r = (c.orgAdres && c.orgAdres.regio) || ''; if (r && !o.regio) o.regio = r; });
  uren.forEach(r => { const k = org(r.organisatie); if (!k) return; const o = info(k); if (r.type && !o.type) o.type = r.type; if (!o.regio && r.gemeente) o.regio = regioVan(r.gemeente) || ''; });

  const trajById = new Map(trajecten.map(t => [t.id, t]));
  const contactById = new Map(contacten.map(c => [c.id, c]));
  const opdrachtgever = g => { const t = trajById.get(g.trajectId); const c = t && contactById.get(t.contactBedrijfId); return c ? org(c.organisatie) : ''; };
  const plan = groepen.map(g => { const p = CGT.planning(g, vandaag); return { g, p, start: p.start || p.kickoff || '', og: opdrachtgever(g) }; });
  const groepenP = plan.filter(x => inPeriode(x.start, periode));

  // actief = gesprek of uren in de periode, of opdrachtgever van een groep/traject in de periode
  const gesprekken = [];
  contacten.forEach(c => (c.interacties || []).forEach(i => {
    if (!inPeriode(i.datum, periode)) return;
    gesprekken.push({ c, i });
    const k = org(c.organisatie); if (k) info(k).actief.add('gesprek');
  }));
  const urenP = uren.filter(r => !isDubbel(r) && inPeriode(r.datum, periode));
  urenP.forEach(r => { const k = org(r.organisatie); if (k && urenTotaal(r) > 0) { const o = info(k); o.actief.add('uren'); if (r.thema) o.themas.add(r.thema); } });
  groepenP.forEach(x => { if (x.og) { const o = info(x.og); o.actief.add('groep'); if (x.g.thema) o.themas.add(x.g.thema); } });
  const trajectenP = trajecten.filter(t => !periode.j || semestersVanTraject(t).some(x => x.j === periode.j && (!periode.s || x.s === periode.s)));
  trajectenP.forEach(t => { const c = contactById.get(t.contactBedrijfId); const k = c && org(c.organisatie); if (k) { const o = info(k); o.actief.add('traject'); if (t.thema) o.themas.add(t.thema); } });

  const partners = [...orgNaam.keys()].map(info).sort((a, b) => String(a.naam).localeCompare(String(b.naam), 'nl'));
  const actief = partners.filter(o => o.actief.size);
  const huidig = semesterVan(vandaag), komend = semVolgende(huidig);
  const komendeGroepen = plan.filter(x => semSleutel(semesterVan(x.start)) === semSleutel(komend));
  const telStud = lijst => lijst.reduce((n, x) => n + (x.g.studenten || []).length, 0);

  // feitenlijsten voor tabellen (één regel per telbaar ding)
  const feiten = {
    studenten: groepenP.map(x => ({ thema: x.g.thema, semester: semSleutel(semesterVan(x.start)), instelling: x.g.onderwijsinstelling, type: x.og ? info(x.og).type : '', regio: x.og ? info(x.og).regio : '', projectleider: x.g.contactCG, waarde: (x.g.studenten || []).length })),
    groepen: groepenP.map(x => ({ thema: x.g.thema, semester: semSleutel(semesterVan(x.start)), instelling: x.g.onderwijsinstelling, type: x.og ? info(x.og).type : '', regio: x.og ? info(x.og).regio : '', projectleider: x.g.contactCG, waarde: 1 })),
    partners: actief.flatMap(o => (o.themas.size ? [...o.themas] : ['']).map(th => ({ thema: th, semester: '', instelling: '', type: o.type, regio: o.regio, projectleider: '', waarde: 1 }))),
    uren: urenP.map(r => ({ thema: r.thema, semester: semSleutel(semesterVan(r.datum)), instelling: '', type: r.type, regio: regioVan(r.gemeente) || (r.gemeente ? 'Buiten Midden-Holland' : ''), projectleider: naamLijst(r.interneCollega)[0] || '', waarde: urenTotaal(r) })),
    gesprekken: gesprekken.map(({ c, i }) => ({ thema: (c.themas || [])[0] || '', semester: semSleutel(semesterVan(i.datum)), instelling: '', type: c.typeExtern, regio: (c.orgAdres && c.orgAdres.regio) || '', projectleider: naamLijst(i.aanwezig)[0] || '', waarde: 1 })),
    trajecten: trajectenP.flatMap(t => { const sem = semestersVanTraject(t).filter(x => !periode.j || (x.j === periode.j && (!periode.s || x.s === periode.s))); return (sem.length ? sem : [null]).map(x => ({ thema: t.thema, semester: semSleutel(x), instelling: '', type: '', regio: '', projectleider: t.senior || t.junior || '', waarde: 1 })); }),
  };

  const kansen = {};
  gesprekken.forEach(({ i }) => (i.kansen || []).forEach(k => { kansen[k] = (kansen[k] || 0) + 1; }));
  const urenTot = urenP.reduce((n, r) => n + urenTotaal(r), 0);
  const perCat = UREN_CATS.map(c => ({ label: c.label, waarde: urenP.reduce((n, r) => n + (parseFloat(r[c.key]) || 0), 0) }));
  // tevredenheid: alle evaluaties met een cijfer in de periode (ook die van opdrachtgevers bij "Afronding" van een groep)
  const evaluatiesP = alleEvaluaties(evaluaties, groepen).filter(e => inPeriode(e.datum, periode));
  const tevreden = evaluatiesP.filter(e => e.cijfer).map(e => ({ e, t: Number(e.cijfer) }));
  const verbeter = { open: verbeterpunten.filter(v => v.status === 'Open').length, bezig: verbeterpunten.filter(v => v.status === 'Bezig').length, klaar: verbeterpunten.filter(v => v.status === 'Doorgevoerd' && inPeriode(v.datum, periode)).length };
  const perSem = new Map(); plan.forEach(x => { const k = semSleutel(semesterVan(x.start)); if (k) perSem.set(k, (perSem.get(k) || 0) + (x.g.studenten || []).length); });
  const semReeks = [...perSem.keys()].sort().slice(-5);
  if (!semReeks.includes(semSleutel(komend))) semReeks.push(semSleutel(komend));

  return {
    partners, actief, groepenP, trajectenP, urenP, gesprekken, kansen, perCat, tevreden, evaluatiesP, verbeter, feiten,
    studenten: telStud(groepenP), komend, komendeGroepen, komendStudenten: telStud(komendeGroepen),
    lopend: groepenP.filter(x => x.start && x.start <= vandaag && !(x.p.eindDatum && x.p.eindDatum < vandaag)),
    afgerond: groepenP.filter(x => x.p.eindDatum && x.p.eindDatum < vandaag),
    gepland: groepenP.filter(x => x.start && x.start > vandaag),
    zonderStart: groepenP.filter(x => !x.start),
    urenTot, bijdrage: urenTot * CIJFER_UURTARIEF,
    perSem: semReeks.map(k => ({ k, label: semLabel(k), waarde: perSem.get(k) || 0, komend: k === semSleutel(komend) })),
    mhActief: actief.filter(o => o.regio === 'Midden-Holland').length,
  };
}

const CIJFER_WAT = [['studenten', 'Studenten'], ['groepen', 'Studentengroepen'], ['partners', 'Actieve partners'], ['uren', 'Uren partners'], ['gesprekken', 'Gesprekken'], ['trajecten', 'Trajecten']];
const CIJFER_PER = [['thema', 'Thema'], ['semester', 'Semester'], ['instelling', 'Onderwijsinstelling'], ['type', 'Type partner'], ['regio', 'Regio'], ['projectleider', 'Projectleider / collega']];
const CIJFER_BLOKKEN = [
  ['tegels', 'Kerncijfers'], ['partnersThema', 'Actieve partners per thema'], ['studentenSemester', 'Studenten per semester'],
  ['groepenStatus', 'Studentengroepen'], ['trajecten', 'Trajecten'], ['uren', 'Uren en bijdrage partners'], ['gesprekken', 'Gesprekken en kansen'],
  ['instellingen', 'Per onderwijsinstelling'], ['tevredenheid', 'Tevredenheid en verbeterpunten'], ['regio', 'Partners per regio'], ['eigen', 'Eigen tabellen'],
];
const LS_CIJFER_PERIODE = 'cgt_cijfers_periode', LS_CIJFER_BLOKKEN = 'cgt_cijfers_blokken', LS_CIJFER_TABELLEN = 'cgt_cijfers_tabellen';
const getal = n => (Math.round(n * 10) / 10).toLocaleString('nl-NL');
function groepeer(rijen, per) {
  const m = new Map();
  rijen.forEach(r => { let k = r[per] || ''; if (per === 'semester') k = k ? semLabel(k) : ''; k = k || ONBEKEND; m.set(k, (m.get(k) || 0) + (Number(r.waarde) || 0)); });
  return [...m.entries()].map(([label, waarde]) => ({ label, waarde })).sort((a, b) => per === 'semester' ? a.label.localeCompare(b.label) : b.waarde - a.waarde);
}
const THEMA_BALK = { 'Zorg': 'bg-themazorg', 'Bodem': 'bg-themabodem', 'Logistiek': 'bg-themalogistiek' };
function Balken({ rijen, kleur, eenheid = '' }) {
  const max = Math.max(1, ...rijen.map(r => r.waarde));
  if (!rijen.length) return <p className="text-sm text-slate-400">Geen gegevens in deze periode.</p>;
  return (
    <div className="space-y-1.5">
      {rijen.map(r => (
        <div key={r.label} className="flex items-center gap-2 text-sm">
          <span className="w-36 shrink-0 truncate text-slate-600" title={r.label}>{r.label}</span>
          <div className="flex-1 min-w-0 h-3 rounded bg-slate-100 overflow-hidden"><div className={'h-3 rounded ' + ((kleur && kleur(r)) || 'bg-brand')} style={{ width: Math.max(2, r.waarde / max * 100) + '%' }} /></div>
          <span className="w-16 text-right tabular-nums text-ink font-medium">{getal(r.waarde)}{eenheid}</span>
        </div>
      ))}
    </div>
  );
}
function kopieerTabel(titel, kolommen, rijen) {
  const tekst = [titel, kolommen.join('\t'), ...rijen.map(r => r.join('\t'))].join('\n');
  try { navigator.clipboard.writeText(tekst); } catch (e) { window.prompt('Kopieer de tabel:', tekst); }
}

// ---------- tijdsbesteding van het team ----------
// Per persoon per week: uren per soort werk. Je ziet je eigen weken; van het team zie je alleen totalen,
// en die pas als minstens TIJD_MIN_INVULLERS collega's hebben ingevuld, zodat niemand terug te rekenen is.
const TIJD_SOORTEN = [
  { id: 'challenges', label: 'Challenges', kleur: 'bg-amber-400' },
  { id: 'innovatie', label: 'Innovatietrajecten', kleur: 'bg-brand' },
  { id: 'llo', label: 'Leren in de praktijk (LLO)', kleur: 'bg-sky-500' },
  { id: 'netwerk', label: 'Netwerk', kleur: 'bg-violet-500' },
  { id: 'evenementen', label: 'Evenementen', kleur: 'bg-rose-400' },
  { id: 'overig', label: 'Overig', kleur: 'bg-slate-400' },
];
const TIJD_MIN_INVULLERS = 3;
const tijdGetal = v => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return n > 0 ? n : 0; };
const tijdTotaal = w => TIJD_SOORTEN.reduce((n, x) => n + tijdGetal((w.uren || {})[x.id]), 0);
const tijdId = (wie, maandag) => 'w-' + normNaam(wie).replace(/[^a-z0-9]+/g, '-') + '-' + maandag;
const urenTekst = n => (Math.round(n * 10) / 10).toLocaleString('nl-NL');
function weekNummer(iso) {
  const d = new Date(iso + 'T00:00:00'); const dag = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - dag + 3); const eersteDo = new Date(d.getFullYear(), 0, 4);
  return 1 + Math.round(((d - eersteDo) / 86400000 - 3 + ((eersteDo.getDay() + 6) % 7)) / 7);
}
const weekSemester = maandag => semNaam(semesterVan(CGT.addDays(maandag, 4)));
function TijdBalk({ totalen }) {
  const som = TIJD_SOORTEN.reduce((n, x) => n + (totalen[x.id] || 0), 0);
  if (!som) return <div className="h-3 rounded-full bg-slate-100 border border-slate-200" />;
  return (
    <div className="flex h-3 rounded-full overflow-hidden border border-slate-200" role="img"
      aria-label={TIJD_SOORTEN.map(x => x.label + ' ' + Math.round((totalen[x.id] || 0) / som * 100) + '%').join(', ')}>
      {TIJD_SOORTEN.map(x => totalen[x.id] ? <div key={x.id} className={x.kleur} style={{ width: (totalen[x.id] / som * 100) + '%' }} title={x.label + ': ' + urenTekst(totalen[x.id]) + ' uur'} /> : null)}
    </div>
  );
}
function TijdTab({ weekuren = [], setWeekuren, periode = '*' }) {
  const ik = ikVoorFilter();
  const vandaag = CGT.vandaagISO();
  const dezeWeek = CGT.maandagVan(vandaag);
  const [maandag, setMaandag] = useState(dezeWeek);
  const id = ik ? tijdId(ik, maandag) : '';
  const mijn = weekuren.find(w => w.id === id);
  const vorige = ik ? weekuren.find(w => w.id === tijdId(ik, CGT.addDays(maandag, -7))) : null;
  function zet(velden) {
    setWeekuren(prev => {
      const oud = prev.find(w => w.id === id) || { id, wie: ik, maandag, uren: {}, notitie: '' };
      const nieuw = { ...oud, ...velden, uren: { ...(oud.uren || {}), ...(velden.uren || {}) }, bijgewerkt: new Date().toISOString() };
      return prev.some(w => w.id === id) ? prev.map(w => w.id === id ? nieuw : w) : [...prev, nieuw];
    });
  }
  const zetUur = (soort, v) => zet({ uren: { [soort]: v } });
  function wis() { if (confirm('De uren van deze week wissen?')) setWeekuren(prev => prev.filter(w => w.id !== id)); }
  const mijnWeken = weekuren.filter(w => ik && isZelfde(w.wie, ik)).sort((a, b) => String(b.maandag).localeCompare(String(a.maandag))).slice(0, 8);

  // teamtotaal in de gekozen periode
  const inPeriodeW = weekuren.filter(w => w.maandag && inWerkperiode(weekSemester(w.maandag), periode) && tijdTotaal(w) > 0);
  const invullers = new Set(inPeriodeW.map(w => normNaam(w.wie))).size;
  const perWeek = [...new Set(inPeriodeW.map(w => w.maandag))].sort().reverse().map(m => {
    const ws = inPeriodeW.filter(w => w.maandag === m);
    const t = {}; TIJD_SOORTEN.forEach(x => t[x.id] = ws.reduce((n, w) => n + tijdGetal((w.uren || {})[x.id]), 0));
    return { maandag: m, t, som: ws.reduce((n, w) => n + tijdTotaal(w), 0), invullers: new Set(ws.map(w => normNaam(w.wie))).size };
  });
  // alleen weken met genoeg invullers tellen mee, ook in het totaal: anders is één persoon terug te rekenen
  const zichtbareWeken = perWeek.filter(w => w.invullers >= TIJD_MIN_INVULLERS);
  const genoeg = zichtbareWeken.length > 0;
  const totalen = {}; TIJD_SOORTEN.forEach(x => totalen[x.id] = zichtbareWeken.reduce((n, w) => n + w.t[x.id], 0));
  const somTeam = TIJD_SOORTEN.reduce((n, x) => n + totalen[x.id], 0);
  const pct = n => somTeam ? Math.round(n / somTeam * 100) + '%' : '—';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] gap-6 items-start">
      <section className="bg-white rounded-xl border border-slate-200 p-4" aria-label="Mijn week">
        <h3 className="font-semibold text-ink text-sm">Mijn week</h3>
        {!ik ? <p className="text-sm text-slate-500 mt-2">Vul eerst bij <strong>Taken</strong> je naam in. Dan weet de app wiens uren dit zijn.</p> : <>
          <div className="flex items-center justify-between gap-2 mt-2 mb-3">
            <button type="button" onClick={() => setMaandag(CGT.addDays(maandag, -7))} className="px-2 py-1 rounded-lg border border-slate-300 text-sm hover:bg-slate-50" aria-label="Vorige week">←</button>
            <div className="text-center">
              <div className="text-sm font-medium text-slate-800">Week {weekNummer(maandag)}{maandag === dezeWeek ? ' (deze week)' : ''}</div>
              <div className="text-xs text-slate-400">{CGT.datumKort(maandag)} t/m {CGT.datumKort(CGT.addDays(maandag, 4))} · {ik}</div>
            </div>
            <button type="button" onClick={() => setMaandag(CGT.addDays(maandag, 7))} disabled={maandag >= dezeWeek} className="px-2 py-1 rounded-lg border border-slate-300 text-sm hover:bg-slate-50 disabled:opacity-30" aria-label="Volgende week">→</button>
          </div>
          <div className="space-y-2">
            {TIJD_SOORTEN.map(x => (
              <label key={x.id} className="flex items-center gap-3 text-sm">
                <span className={'w-2.5 h-2.5 rounded-full shrink-0 ' + x.kleur} />
                <span className="flex-1 text-slate-700">{x.label}</span>
                <input type="number" min="0" step="0.5" inputMode="decimal" value={(mijn && mijn.uren && mijn.uren[x.id]) || ''} onChange={e => zetUur(x.id, e.target.value)}
                  placeholder="0" aria-label={x.label + ' (uren)'} className="w-20 border border-slate-300 rounded-lg px-2 py-1 text-right" />
                <span className="text-xs text-slate-400 w-6">uur</span>
              </label>
            ))}
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 mt-3 pt-2 text-sm">
            <span className="text-slate-500">Totaal</span><span className="font-semibold text-ink">{urenTekst(mijn ? tijdTotaal(mijn) : 0)} uur</span>
          </div>
          <div className="mt-2"><TijdBalk totalen={Object.fromEntries(TIJD_SOORTEN.map(x => [x.id, tijdGetal(mijn && mijn.uren && mijn.uren[x.id])]))} /></div>
          <input value={(mijn && mijn.notitie) || ''} onChange={e => zet({ notitie: e.target.value })} placeholder="Notitie (optioneel), bijv. veel tijd naar de kick-off"
            className="w-full mt-3 border border-slate-300 rounded-lg px-2 py-1.5 text-sm" />
          <div className="flex flex-wrap gap-2 mt-3">
            {maandag !== dezeWeek && <button type="button" onClick={() => setMaandag(dezeWeek)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">Naar deze week</button>}
            {vorige && !(mijn && tijdTotaal(mijn)) && <button type="button" onClick={() => zet({ uren: { ...(vorige.uren || {}) } })} className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">Neem vorige week over</button>}
            {mijn && <button type="button" onClick={wis} className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 text-sm hover:bg-rose-50">Week wissen</button>}
          </div>
          <p className="text-xs text-slate-400 mt-3">Grofweg is goed genoeg. Wat je typt, wordt meteen bewaard. Collega's zien jouw uren niet; ze tellen alleen mee in het teamtotaal.</p>
          {mijnWeken.length > 0 && (
            <div className="mt-4 border-t border-slate-100 pt-3">
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Mijn laatste weken</div>
              {mijnWeken.map(w => (
                <button key={w.id} type="button" onClick={() => setMaandag(w.maandag)} className={'w-full flex items-center gap-2 py-1 text-sm rounded hover:bg-slate-50 ' + (w.maandag === maandag ? 'font-medium' : '')}>
                  <span className="w-16 text-left text-slate-600">Week {weekNummer(w.maandag)}</span>
                  <span className="flex-1"><TijdBalk totalen={Object.fromEntries(TIJD_SOORTEN.map(x => [x.id, tijdGetal((w.uren || {})[x.id])]))} /></span>
                  <span className="w-14 text-right tabular-nums text-slate-700">{urenTekst(tijdTotaal(w))} u</span>
                </button>
              ))}
            </div>
          )}
        </>}
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-4" aria-label="Tijdsbesteding team">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-semibold text-ink text-sm">Waar gaat de tijd van het team naartoe?</h3>
          <span className="text-xs text-slate-400">{allePeriodes(periode) ? 'Alle periodes' : periode} · {invullers} collega{invullers === 1 ? '' : "'s"} ingevuld</span>
        </div>
        {!genoeg ? (
          <p className="text-sm text-slate-500 mt-3 bg-slate-50 rounded-lg p-3">Het teamtotaal verschijnt zodra in een week minstens {TIJD_MIN_INVULLERS} collega's hun uren hebben ingevuld. Zo is niemands tijd terug te rekenen.</p>
        ) : <>
          <div className="mt-3"><TijdBalk totalen={totalen} /></div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3">
            {TIJD_SOORTEN.map(x => (
              <div key={x.id} className="rounded-lg border border-slate-200 p-2">
                <div className="flex items-center gap-1.5 text-xs text-slate-500"><span className={'w-2 h-2 rounded-full ' + x.kleur} />{x.label}</div>
                <div className="text-xl font-light text-ink tabular-nums">{pct(totalen[x.id])}</div>
                <div className="text-[11px] text-slate-400">{urenTekst(totalen[x.id])} uur</div>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-500 mt-2">Samen {urenTekst(somTeam)} uur in {zichtbareWeken.length} {zichtbareWeken.length === 1 ? 'week' : 'weken'}.</p>
          <div className="overflow-x-auto mt-4">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-500"><tr>
                <th className="py-1 pr-2 font-semibold">Week</th>
                {TIJD_SOORTEN.map(x => <th key={x.id} className="py-1 px-1 font-semibold text-right" title={x.label}>{x.label.replace(' (LLO)', '').replace('Leren in de praktijk', 'LLO').replace('Innovatietrajecten', 'Innovatie')}</th>)}
                <th className="py-1 pl-2 font-semibold text-right">Totaal</th>
              </tr></thead>
              <tbody>
                {zichtbareWeken.map(w => (
                  <tr key={w.maandag} className="border-t border-slate-100">
                    <td className="py-1 pr-2 text-slate-600 whitespace-nowrap">Week {weekNummer(w.maandag)} <span className="text-xs text-slate-400">· {w.invullers}</span></td>
                    {TIJD_SOORTEN.map(x => <td key={x.id} className="py-1 px-1 text-right tabular-nums text-slate-700">{w.t[x.id] ? urenTekst(w.t[x.id]) : '—'}</td>)}
                    <td className="py-1 pl-2 text-right tabular-nums font-medium">{urenTekst(w.som)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {perWeek.length > zichtbareWeken.length && <p className="text-xs text-slate-400 mt-2">{perWeek.length - zichtbareWeken.length} {perWeek.length - zichtbareWeken.length === 1 ? 'week' : 'weken'} niet apart getoond: minder dan {TIJD_MIN_INVULLERS} invullers. Die tellen ook niet mee in het totaal.</p>}
            <p className="text-xs text-slate-400 mt-1">Het getal achter de week is het aantal collega's dat die week invulde.</p>
          </div>
        </>}
      </section>
    </div>
  );
}

function CijfersOverzicht({ trajecten, contacten, groepen, uren, evaluaties = [], verbeterpunten = [], werkperiode = '' }) {
  const vandaag = CGT.vandaagISO();
  const huidig = semesterVan(vandaag);
  const [periode, setPeriode] = useState(() => loadLS(LS_CIJFER_PERIODE, { j: huidig.j, s: 0 }) || { j: huidig.j, s: 0 });
  const zetPeriode = p => { setPeriode(p); saveLS(LS_CIJFER_PERIODE, p); };
  useEffect(() => { if (periode.j && (periode.j < huidig.j - 10 || periode.j > huidig.j + 2)) zetPeriode({ j: huidig.j, s: 0 }); }, []);
  // de periode bovenin bepaalt waar Cijfers mee begint; hier kun je daarna nog breder kijken (heel schooljaar)
  useEffect(() => { const m = String(werkperiode || '').match(/Semester\s*(\d)\s*(\d{4})/); if (m) zetPeriode({ j: +m[2], s: +m[1] }); }, [werkperiode]);
  const [blokken, setBlokken] = useState(() => {
    const opgeslagen = loadLS(LS_CIJFER_BLOKKEN, null) || [];
    const bekend = new Set(opgeslagen.map(b => b.id));
    return [...opgeslagen.filter(b => CIJFER_BLOKKEN.some(([id]) => id === b.id)), ...CIJFER_BLOKKEN.filter(([id]) => !bekend.has(id)).map(([id]) => ({ id, aan: true }))];
  });
  const zetBlokken = b => { setBlokken(b); saveLS(LS_CIJFER_BLOKKEN, b); };
  const [tabellen, setTabellen] = useState(() => loadLS(LS_CIJFER_TABELLEN, null) || [{ id: 't1', wat: 'studenten', per: 'thema' }, { id: 't2', wat: 'uren', per: 'type' }]);
  const zetTabellen = t => { setTabellen(t); saveLS(LS_CIJFER_TABELLEN, t); };
  const [aanpassen, setAanpassen] = useState(false);
  const [lijst, setLijst] = useState(null); // { titel, regels }
  const [gekopieerd, setGekopieerd] = useState('');

  const c = useMemo(() => berekenCijfers({ trajecten, contacten, groepen, uren, evaluaties, verbeterpunten }, periode), [trajecten, contacten, groepen, uren, evaluaties, verbeterpunten, periode]);
  // schooljaren voor de keuzelijst: alleen realistische jaren (10 terug t/m 2 vooruit);
  // datums daarbuiten zijn bijna altijd tikfouten (bijv. 3035 i.p.v. 2025) en worden apart gemeld
  const { jaren, vreemd } = useMemo(() => {
    const s = new Set([huidig.j, semVolgende(huidig).j]);
    const vreemd = [];
    const bekijk = (iso, waar) => { const x = semesterVan(iso); if (!x) return; if (x.j < huidig.j - 10 || x.j > huidig.j + 2) vreemd.push(CGT.datumDM ? iso + ' · ' + waar : waar); else s.add(x.j); };
    groepen.forEach(g => { const p = CGT.planning(g, vandaag); bekijk(p.start, 'groep ' + (g.groepsnummer || '') + ' ' + (g.titel || '') + ' (start of kick-off)'); });
    uren.forEach(r => bekijk(r.datum, 'urenregel ' + (r.organisatie || '') + (r.bron === 'gesprek' ? ' (uit gesprek)' : '')));
    contacten.forEach(k => (k.interacties || []).forEach(i => bekijk(i.datum, 'gesprek met ' + (k.naam || '') + ' (' + (k.organisatie || '') + ')')));
    return { jaren: [...s].sort((a, b) => b - a), vreemd };
  }, [groepen, uren, contacten]);
  const periodeTekst = !periode.j ? 'alle jaren' : 'schooljaar ' + jaarLabel(periode.j) + (periode.s ? ', semester ' + periode.s : '');
  const toon = (titel, regels) => setLijst({ titel, regels: regels.length ? regels : ['Niets in deze periode.'] });
  const groepRegel = x => (x.g.groepsnummer || '') + ' ' + (x.g.titel || '') + ' · ' + (x.g.studenten || []).length + ' studenten' + (x.start ? ' · start ' + CGT.datumDM(x.start) : '');
  const kopieerMelding = t => { setGekopieerd(t); setTimeout(() => setGekopieerd(''), 2000); };

  const Tegel = ({ label, waarde, sub, onClick }) => (
    <button type="button" onClick={onClick} className="text-left bg-white rounded-xl border border-slate-200 p-3 hover:border-brand hover:bg-brandlight/20 transition-colors">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-2xl font-semibold text-ink tabular-nums">{waarde}</div>
      {sub && <div className="text-[11px] text-slate-500 mt-0.5">{sub}</div>}
    </button>
  );
  const Kaart = ({ titel, children, rechts }) => (
    <div className="bg-white rounded-xl border border-slate-200 p-4 min-w-0">
      <div className="flex items-center justify-between gap-2 mb-3"><h3 className="font-semibold text-ink text-sm">{titel}</h3>{rechts}</div>
      {children}
    </div>
  );
  const themaKleur = r => THEMA_BALK[r.label] || 'bg-midgroen';
  const perThema = groepeer(c.feiten.partners, 'thema');

  const inhoud = {
    tegels: (
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        <Tegel label="Partners" waarde={c.partners.length} sub="organisaties in het CRM" onClick={() => toon('Alle partners (' + c.partners.length + ')', c.partners.map(o => o.naam + (o.type ? ' · ' + o.type : '')))} />
        <Tegel label="Actieve partners" waarde={c.actief.length} sub={periodeTekst} onClick={() => toon('Actieve partners, ' + periodeTekst, c.actief.map(o => o.naam + ' · ' + [...o.actief].join(', ')))} />
        <Tegel label="Studenten" waarde={c.studenten} sub={periodeTekst} onClick={() => toon('Studenten per groep, ' + periodeTekst, c.groepenP.map(groepRegel))} />
        <Tegel label="Komend semester" waarde={c.komendStudenten} sub={semLabel(semSleutel(c.komend)) + ' · ' + c.komendeGroepen.length + ' groepen'} onClick={() => toon('Komend semester (' + semLabel(semSleutel(c.komend)) + ')', c.komendeGroepen.map(groepRegel))} />
        <Tegel label="Studentengroepen" waarde={c.groepenP.length} sub={c.lopend.length + ' lopend · ' + c.afgerond.length + ' afgerond · ' + c.gepland.length + ' gepland'} onClick={() => toon('Studentengroepen, ' + periodeTekst, c.groepenP.map(groepRegel))} />
        <Tegel label="Trajecten" waarde={c.trajectenP.length} sub={c.trajectenP.filter(t => t.status === 'Actief').length + ' actief'} onClick={() => toon('Trajecten, ' + periodeTekst, c.trajectenP.map(t => (t.titel || '—') + ' · ' + (t.thema || '') + ' · ' + (t.status || '')))} />
        <Tegel label="Uren partners" waarde={getal(c.urenTot)} sub={'≈ € ' + Math.round(c.bijdrage).toLocaleString('nl-NL') + ' bijdrage'} onClick={() => toon('Urenregels, ' + periodeTekst, c.urenP.map(r => (r.datum || '') + ' · ' + (r.organisatie || '') + ' · ' + getal(urenTotaal(r)) + ' uur' + (r.bron === 'gesprek' ? ' (uit gesprek)' : '')))} />
        <Tegel label="Gesprekken" waarde={c.gesprekken.length} sub={periodeTekst} onClick={() => toon('Gesprekken, ' + periodeTekst, c.gesprekken.map(({ c: k, i }) => (i.datum || '') + ' · ' + (k.naam || '') + ' (' + (k.organisatie || '') + ')'))} />
        <Tegel label="Tevredenheid" waarde={c.tevreden.length ? getal(c.tevreden.reduce((n, x) => n + x.t, 0) / c.tevreden.length) + ' / 5' : '—'} sub={c.tevreden.length + ' evaluaties'} onClick={() => toon('Evaluaties met een cijfer', c.tevreden.map(({ e, t }) => e.soort + ' · ' + e.perspectief + ' · ' + evaluatieOnderwerp(e, { trajecten, groepen, contacten }) + ' · ' + getalNL(t) + '/5'))} />
        <Tegel label="Uit Midden-Holland" waarde={c.mhActief} sub={'van ' + c.actief.length + ' actieve partners'} onClick={() => toon('Actieve partners uit Midden-Holland', c.actief.filter(o => o.regio === 'Midden-Holland').map(o => o.naam))} />
      </div>
    ),
    partnersThema: <Kaart titel="Actieve partners per thema"><Balken rijen={perThema} kleur={themaKleur} /><p className="text-[11px] text-slate-400 mt-2">Een partner die in meer thema's actief is, telt in elk thema mee.</p></Kaart>,
    studentenSemester: (
      <Kaart titel="Studenten per semester">
        <div className="flex items-end gap-2 h-32">
          {c.perSem.map(x => { const max = Math.max(1, ...c.perSem.map(y => y.waarde)); return (
            <div key={x.k} className="flex-1 min-w-0 flex flex-col items-center gap-1">
              <span className="text-xs tabular-nums text-ink font-medium">{x.waarde}</span>
              <div className={'w-full rounded-t ' + (x.komend ? 'bg-brandlight border border-dashed border-brand' : 'bg-brand')} style={{ height: Math.max(4, x.waarde / max * 88) + 'px' }} />
              <span className={'text-[11px] truncate ' + (x.komend ? 'text-branddark font-semibold' : 'text-slate-500')}>{x.komend ? 'komend' : x.label}</span>
            </div>); })}
        </div>
      </Kaart>
    ),
    groepenStatus: (
      <Kaart titel="Studentengroepen">
        <Balken rijen={[{ label: 'Lopend', waarde: c.lopend.length }, { label: 'Gepland', waarde: c.gepland.length }, { label: 'Afgerond', waarde: c.afgerond.length }, ...(c.zonderStart.length ? [{ label: 'Zonder startdatum', waarde: c.zonderStart.length }] : [])]} />
        <div className="mt-3"><Balken rijen={groepeer(c.feiten.groepen, 'thema')} kleur={themaKleur} /></div>
      </Kaart>
    ),
    trajecten: (
      <Kaart titel="Trajecten">
        <Balken rijen={STATUSSEN.map(st => ({ label: st, waarde: c.trajectenP.filter(t => (t.status || 'Idee') === st).length })).filter(r => r.waarde)} />
        <div className="mt-3"><Balken rijen={groepeer(c.feiten.trajecten, 'thema')} kleur={themaKleur} /></div>
      </Kaart>
    ),
    uren: (
      <Kaart titel="Uren en bijdrage partners" rechts={<span className="text-xs text-slate-500">{getal(c.urenTot)} uur · ≈ € {Math.round(c.bijdrage).toLocaleString('nl-NL')}</span>}>
        <Balken rijen={c.perCat.filter(r => r.waarde)} eenheid=" u" />
      </Kaart>
    ),
    gesprekken: (
      <Kaart titel="Gesprekken en kansen" rechts={<span className="text-xs text-slate-500">{c.gesprekken.length} gesprekken</span>}>
        <Balken rijen={Object.entries(c.kansen).map(([label, waarde]) => ({ label: 'Kans: ' + label, waarde })).sort((a, b) => b.waarde - a.waarde)} />
      </Kaart>
    ),
    instellingen: (
      <Kaart titel="Per onderwijsinstelling">
        <Balken rijen={groepeer(c.feiten.studenten, 'instelling')} eenheid=" st." />
        <p className="text-[11px] text-slate-400 mt-2">Aantal studenten per instelling ({groepeer(c.feiten.groepen, 'instelling').map(r => r.label + ': ' + r.waarde + ' groep' + (r.waarde === 1 ? '' : 'en')).join(' · ') || 'geen groepen'}).</p>
      </Kaart>
    ),
    tevredenheid: (
      <Kaart titel="Tevredenheid en verbeterpunten">
        <TevredenTabel lijst={c.evaluatiesP} />
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <span className={'px-2 py-1 rounded-full border ' + STATUS_STIJL.Open}>Open verbeterpunten: {c.verbeter.open}</span>
          <span className={'px-2 py-1 rounded-full border ' + STATUS_STIJL.Bezig}>Bezig: {c.verbeter.bezig}</span>
          <span className={'px-2 py-1 rounded-full border ' + STATUS_STIJL.Doorgevoerd}>Doorgevoerd in deze periode: {c.verbeter.klaar}</span>
        </div>
      </Kaart>
    ),
    regio: (
      <Kaart titel="Actieve partners per regio">
        <Balken rijen={groepeer(c.feiten.partners, 'regio')} />
      </Kaart>
    ),
    eigen: (
      <Kaart titel="Eigen tabellen" rechts={<button type="button" onClick={() => zetTabellen([...tabellen, { id: uid(), wat: 'groepen', per: 'thema' }])} className="text-xs text-brand font-medium hover:underline">+ Tabel toevoegen</button>}>
        <div className="space-y-4">
          {tabellen.length === 0 && <p className="text-sm text-slate-400">Nog geen eigen tabellen. Klik op "+ Tabel toevoegen".</p>}
          {tabellen.map(t => {
            const rijen = groepeer(c.feiten[t.wat] || [], t.per);
            const watLabel = (CIJFER_WAT.find(([k]) => k === t.wat) || [])[1], perLabel = (CIJFER_PER.find(([k]) => k === t.per) || [])[1];
            const totaal = rijen.reduce((n, r) => n + r.waarde, 0);
            return (
              <div key={t.id} className="border border-slate-100 rounded-lg p-3">
                <div className="flex flex-wrap items-center gap-2 mb-2 text-sm">
                  <select value={t.wat} onChange={e => zetTabellen(tabellen.map(x => x.id === t.id ? { ...x, wat: e.target.value } : x))} className="border border-slate-300 rounded-lg px-2 py-1" aria-label="Wat tellen">
                    {CIJFER_WAT.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                  <span className="text-slate-500">per</span>
                  <select value={t.per} onChange={e => zetTabellen(tabellen.map(x => x.id === t.id ? { ...x, per: e.target.value } : x))} className="border border-slate-300 rounded-lg px-2 py-1" aria-label="Verdelen per">
                    {CIJFER_PER.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                  <span className="ml-auto flex items-center gap-3 text-xs">
                    <button type="button" onClick={() => { kopieerTabel(watLabel + ' per ' + perLabel.toLowerCase() + ' (' + periodeTekst + ')', [perLabel, watLabel], [...rijen.map(r => [r.label, getal(r.waarde)]), ['Totaal', getal(totaal)]]); kopieerMelding(t.id); }} className="text-brand hover:underline">{gekopieerd === t.id ? '✓ gekopieerd' : '📋 Kopieer voor Excel/Word'}</button>
                    <button type="button" onClick={() => zetTabellen(tabellen.filter(x => x.id !== t.id))} className="text-slate-400 hover:text-rose-600" aria-label="Tabel verwijderen">✕</button>
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr className="text-left text-xs text-slate-500"><th className="py-1 pr-3 font-medium">{perLabel}</th><th className="py-1 font-medium text-right">{watLabel}</th><th className="py-1 pl-3 w-1/2"></th></tr></thead>
                    <tbody>
                      {rijen.map(r => (
                        <tr key={r.label} className="border-t border-slate-100">
                          <td className="py-1 pr-3 text-slate-700">{r.label}</td>
                          <td className="py-1 text-right tabular-nums text-ink font-medium">{getal(r.waarde)}</td>
                          <td className="py-1 pl-3"><div className="h-2 rounded bg-slate-100"><div className={'h-2 rounded ' + (t.per === 'thema' ? themaKleur(r) : 'bg-brand')} style={{ width: (totaal ? r.waarde / Math.max(...rijen.map(x => x.waarde)) * 100 : 0) + '%' }} /></div></td>
                        </tr>
                      ))}
                      {!rijen.length && <tr><td colSpan="3" className="py-2 text-slate-400">Geen gegevens in deze periode.</td></tr>}
                      {rijen.length > 0 && <tr className="border-t border-slate-200 font-semibold"><td className="py-1 pr-3">Totaal</td><td className="py-1 text-right tabular-nums">{getal(totaal)}</td><td /></tr>}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      </Kaart>
    ),
  };

  const zichtbaar = blokken.filter(b => b.aan);
  const verplaats = (i, d) => { const n = [...blokken]; const j = i + d; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j], n[i]]; zetBlokken(n); };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div>
          <h1 className="text-2xl font-light text-ink">Cijfers</h1>
          <p className="text-sm text-slate-500">Alles geteld over {periodeTekst}. Klik op een getal om te zien wat erachter zit.</p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <select value={periode.j || ''} onChange={e => zetPeriode({ j: e.target.value ? Number(e.target.value) : 0, s: e.target.value ? periode.s : 0 })} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm" aria-label="Schooljaar">
            <option value="">Alle jaren</option>
            {jaren.map(j => <option key={j} value={j}>Schooljaar {jaarLabel(j)}</option>)}
          </select>
          {periode.j ? (
            <div className="flex rounded-lg border border-slate-300 overflow-hidden text-sm">
              {[[0, 'Heel jaar'], [1, 'Semester 1'], [2, 'Semester 2']].map(([w, l]) => (
                <button key={w} type="button" onClick={() => zetPeriode({ ...periode, s: w })} aria-pressed={periode.s === w} className={'px-2.5 py-1.5 ' + (periode.s === w ? 'bg-brand text-white' : 'text-slate-600 hover:bg-slate-50')}>{l}</button>
              ))}
            </div>
          ) : null}
          <button type="button" onClick={() => setAanpassen(a => !a)} className={'px-3 py-1.5 rounded-lg border text-sm ' + (aanpassen ? 'bg-brand text-white border-brand' : 'border-slate-300 text-slate-600 hover:bg-slate-50')}>{aanpassen ? '✓ Klaar' : '⚙ Aanpassen'}</button>
        </div>
      </div>

      {vreemd.length > 0 && (
        <button type="button" onClick={() => toon('Datums met een vreemd jaartal (' + vreemd.length + ')', [...vreemd, 'Verbeter de datum bij de groep, het gesprek of de urenregel; daarna telt hij in het goede schooljaar mee.'])}
          className="w-full text-left rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 hover:bg-amber-100">
          ⚠️ {vreemd.length} {vreemd.length === 1 ? 'datum heeft' : 'datums hebben'} een vreemd jaartal (waarschijnlijk een tikfout). Klik om te zien waar.
        </button>
      )}

      {aanpassen && (
        <div className="bg-white rounded-xl border border-brand/40 p-4">
          <div className="text-sm font-semibold text-ink mb-1">Wat wil je zien?</div>
          <p className="text-xs text-slate-500 mb-3">Zet onderdelen aan of uit en verander de volgorde. Dit wordt onthouden op deze computer.</p>
          <div className="space-y-1">
            {blokken.map((b, i) => (
              <div key={b.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="accent-brand" checked={b.aan} onChange={() => zetBlokken(blokken.map(x => x.id === b.id ? { ...x, aan: !x.aan } : x))} id={'blok-' + b.id} />
                <label htmlFor={'blok-' + b.id} className="flex-1 text-slate-700">{(CIJFER_BLOKKEN.find(([id]) => id === b.id) || [])[1]}</label>
                <button type="button" onClick={() => verplaats(i, -1)} disabled={i === 0} className="px-1.5 text-slate-500 hover:text-ink disabled:opacity-30" aria-label="Omhoog">↑</button>
                <button type="button" onClick={() => verplaats(i, 1)} disabled={i === blokken.length - 1} className="px-1.5 text-slate-500 hover:text-ink disabled:opacity-30" aria-label="Omlaag">↓</button>
              </div>
            ))}
          </div>
          <button type="button" onClick={() => zetBlokken(CIJFER_BLOKKEN.map(([id]) => ({ id, aan: true })))} className="mt-3 text-xs text-brand hover:underline">Standaardindeling terugzetten</button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {zichtbaar.map(b => (
          <div key={b.id} className={b.id === 'tegels' || b.id === 'eigen' ? 'lg:col-span-2' : ''}>{inhoud[b.id]}</div>
        ))}
      </div>
      {!zichtbaar.length && <p className="text-sm text-slate-400">Alle onderdelen staan uit. Klik op ⚙ Aanpassen om ze weer aan te zetten.</p>}

      <Modal open={!!lijst} onClose={() => setLijst(null)} title={lijst ? lijst.titel : ''}>
        {lijst && (
          <div>
            <ul className="divide-y divide-slate-100 text-sm max-h-[60vh] overflow-y-auto">{lijst.regels.map((r, i) => <li key={i} className="py-1.5 text-slate-700">{r}</li>)}</ul>
            <div className="flex justify-end mt-3"><button type="button" onClick={() => { kopieerTabel(lijst.titel, [lijst.titel], lijst.regels.map(r => [r])); kopieerMelding('lijst'); }} className="text-sm text-brand hover:underline">{gekopieerd === 'lijst' ? '✓ gekopieerd' : '📋 Kopieer lijst'}</button></div>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* ============================================================
   APP
   ============================================================ */
function App() {
  const [tab, setTab] = useState('taken');
  const [trajecten, setTrajecten] = useState(() => {
    const stored = loadLS(LS_TRAJ, null);
    return stored || seedTrajecten();
  });
  const [contacten, setContacten] = useState(() => {
    const stored = loadLS(LS_CONT, null);
    return stored || [];
  });
  const [uren, setUren] = useState(() => loadLS(LS_UREN, []) || []);
  // de urenverantwoording toont handmatige regels én regels uit gesprekken; alleen de handmatige worden opgeslagen
  const urenGesprek = useMemo(() => urenUitGesprekken(contacten), [contacten]);
  const urenAlles = useMemo(() => [...uren, ...urenGesprek], [uren, urenGesprek]);
  // contacten wijzigen; wordt er een contact verwijderd, dan blijven de uren uit zijn gesprekken (zonder naam) staan
  const setContactenMetUren = (upd) => setContacten(prev => {
    const next = typeof upd === 'function' ? upd(prev) : upd;
    const weg = prev.filter(c => !(next || []).some(n => n.id === c.id));
    const bewaar = urenUitGesprekken(weg).map(r => ({ ...r, id: 'bewaard-' + r.id.replace(/^gesprek-/, ''), bron: '', contactId: '', verbondenPersoon: '', beschrijving: 'Gesprek (contact verwijderd)' }));
    if (bewaar.length) setUren(u => [...u, ...bewaar.filter(r => !u.some(x => x.id === r.id))]);
    return next;
  });
  const setUrenHandmatig = (upd) => setUren(prev => {
    const vol = typeof upd === 'function' ? upd([...prev, ...urenGesprek]) : upd;
    return (vol || []).filter(r => r.bron !== 'gesprek');
  });
  const [targets, setTargets] = useState(() => loadLS(LS_TARGETS, {}) || {});
  const [groepen, setGroepen] = useState(() => loadLS(LS_GROEPEN, []) || []);
  const [checklist, setChecklist] = useState(() => loadLS(LS_CHECKLIST, {}) || {});
  const [team, setTeam] = useState(() => loadLS(LS_TEAM, []) || []);
  const [evaluaties, setEvaluaties] = useState(() => loadLS(LS_EVALUATIES, []) || []);
  const [verbeterpunten, setVerbeterpunten] = useState(() => loadLS(LS_VERBETERPUNTEN, []) || []);
  const [weekuren, setWeekuren] = useState(() => loadLS(LS_WEEKUREN, []) || []);
  // "+ Evaluatie" kan overal in de app worden aangeklikt; het formulier staat hier één keer
  const [evalStart, setEvalStart] = useState(null);
  useEffect(() => { const h = e => setEvalStart(e.detail || {}); window.addEventListener('cg-nieuwe-evaluatie', h); return () => window.removeEventListener('cg-nieuwe-evaluatie', h); }, []);
  vulTeamNamen(team);
  vulTeamLijsten(trajecten, team);
  const [teamOpen, setTeamOpen] = useState(false);
  // weergave (licht/donker/systeem): alleen in de app-versie, per computer
  const [weergave, setWeergave] = useState(() => (window.CG_WEERGAVE ? window.CG_WEERGAVE.keuze() : 'licht'));
  const zetWeergave = (w) => { if (window.CG_WEERGAVE) window.CG_WEERGAVE.zet(w); setWeergave(w); };
  const [feedback, setFeedback] = useState(() => loadLS(LS_FEEDBACK, []) || []);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackStatus, setFeedbackStatus] = useState(FSA_SUPPORTED ? 'niet-gekoppeld' : 'unsupported'); // niet-gekoppeld | verbonden | prompt | unsupported
  const feedbackHandleRef = React.useRef(null);
  const feedbackMtimeRef = React.useRef(0);
  const feedbackStatusRef = React.useRef('niet-gekoppeld');
  feedbackStatusRef.current = feedbackStatus;
  const [openContactId, setOpenContactId] = useState(null);
  const [pendingTrajectId, setPendingTrajectId] = useState(null);
  const [pendingUrenOrg, setPendingUrenOrg] = useState(null);
  const [pendingNewContact, setPendingNewContact] = useState(null);
  const [pendingGroepId, setPendingGroepId] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const fileRef = React.useRef(null);
  // --- samenwerken via een gedeelde map (SharePoint/OneDrive) ---
  // In de map: crm-data.json (basis) + crm-wijzigingen/<naam>.json (per persoon, alleen die persoon schrijft erin).
  const [syncStatus, setSyncStatus] = useState(TEST_MAP || MAP_SUPPORTED ? 'niet-gekoppeld' : 'unsupported'); // niet-gekoppeld | verbonden | prompt | unsupported
  const [lastSyncTime, setLastSyncTime] = useState('');
  const [savingState, setSavingState] = useState('idle'); // idle | saving | saved
  const [collegas, setCollegas] = useState([]);
  const [mapNaam, setMapNaam] = useState('');
  const conflict = false; // komt niet meer voor: iedereen schrijft in een eigen bestand
  const syncRef = React.useRef(null);
  const mapRef = React.useRef(null);
  const schrijfTimer = React.useRef(null);
  const liveCoreRef = React.useRef(null);
  liveCoreRef.current = { trajecten, contacten, uren, targets, groepen, checklist, team, evaluaties, verbeterpunten, weekuren, feedback };
  const nowHHMM = () => new Date().toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });

  // seed contacten op basis van trajecten bij eerste run
  useEffect(() => {
    if (loadLS(LS_CONT, null) === null && contacten.length === 0) {
      setContacten(seedContacten(trajecten));
    }
  }, []);

  // localStorage blijft als offline cache/fallback gevuld worden
  useEffect(() => saveLS(LS_TRAJ, trajecten), [trajecten]);
  useEffect(() => saveLS(LS_CONT, contacten), [contacten]);
  useEffect(() => saveLS(LS_UREN, uren), [uren]);
  useEffect(() => saveLS(LS_TARGETS, targets), [targets]);
  useEffect(() => saveLS(LS_GROEPEN, groepen), [groepen]);
  useEffect(() => saveLS(LS_CHECKLIST, checklist), [checklist]);
  useEffect(() => saveLS(LS_TEAM, team), [team]);
  useEffect(() => saveLS(LS_EVALUATIES, evaluaties), [evaluaties]);
  useEffect(() => saveLS(LS_VERBETERPUNTEN, verbeterpunten), [verbeterpunten]);
  useEffect(() => saveLS(LS_WEEKUREN, weekuren), [weekuren]);
  // "Jouw naam" in dezelfde schrijfwijze als in het team
  useEffect(() => {
    const mijn = loadLS(LS_MIJNNAAM, '');
    const goed = teamNaamVoor(mijn, TEAM_NAMEN);
    if (mijn && goed && goed !== mijn && normNaam(goed) === normNaam(mijn)) saveLS(LS_MIJNNAAM, goed);
  }, [team]);
  useEffect(() => saveLS(LS_FEEDBACK, feedback), [feedback]);

  function applyBundle(data) {
    const c = coreFromData(data);
    setTrajecten(c.trajecten); setContacten(c.contacten); setUren(c.uren);
    setTargets(c.targets); setGroepen(c.groepen); setChecklist(c.checklist); setTeam(c.team);
    setEvaluaties(c.evaluaties); setVerbeterpunten(c.verbeterpunten); setWeekuren(c.weekuren);
  }
  function wieBenIk() {
    let id = loadLS('cgt_gebruikerid', '');
    if (!id) { id = uid(); saveLS('cgt_gebruikerid', id); }
    if (TEST_GEBRUIKER && !loadLS(LS_MIJNNAAM, '')) saveLS(LS_MIJNNAAM, TEST_GEBRUIKER);
    let naam = TEST_GEBRUIKER || loadLS(LS_MIJNNAAM, '');
    if (!naam) {
      const antwoord = ((window.prompt('Wat is je naam? Collega\'s zien dan wie wat heeft gewijzigd.' + (TEAM_NAMEN.length ? '\n(Zoals in het team: ' + TEAM_NAMEN.join(', ') + ')' : '')) || '').trim());
      naam = teamNaamVoor(antwoord, TEAM_NAMEN) || antwoord || 'Collega';
      saveLS(LS_MIJNNAAM, naam);
    }
    return { id: TEST_GEBRUIKER ? 'test-' + CGSYNC.veiligeNaam(TEST_GEBRUIKER).toLowerCase() : id, naam };
  }
  function downloadBackup(kern, naam) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(buildPayload(kern), null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = naam; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  // verbinden met een gedeelde map
  const syncMapRef = React.useRef('');
  // welkomstfoto: elke dag een andere foto uit de map "beelden" in de gekoppelde map (de foto's blijven in SharePoint)
  const [welkomFoto, setWelkomFoto] = useState('');
  useEffect(() => {
    let url = '', weg = false;
    (async () => {
      const testFoto = TEST_MAP ? TEST_PARAMS.get('testfoto') : '';
      if (testFoto) { setWelkomFoto(testFoto); return; }
      const map = mapRef.current;
      if (syncStatus !== 'verbonden' || !map || !map.getDirectoryHandle) { setWelkomFoto(''); return; }
      try {
        const dir = await map.getDirectoryHandle('beelden');
        const fotos = [];
        for await (const [naam, h] of dir.entries()) if (h.kind === 'file' && /\.(jpe?g|png|webp)$/i.test(naam)) fotos.push(h);
        if (!fotos.length || weg) return;
        fotos.sort((a, b) => a.name.localeCompare(b.name));
        const bestand = await fotos[Math.floor(Date.now() / 864e5) % fotos.length].getFile();
        if (weg) return;
        url = URL.createObjectURL(bestand);
        setWelkomFoto(url);
      } catch (e) { setWelkomFoto(''); }
    })();
    return () => { weg = true; if (url) URL.revokeObjectURL(url); };
  }, [syncStatus]);
  // takenmail: kort na een wijziging (en elke dag opnieuw) de mails klaarzetten in de gedeelde map.
  // Staat er al precies hetzelfde in (een collega was je voor), dan niet opnieuw schrijven.
  const takenmailRef = React.useRef('');
  async function leesTakenmail() {
    if (TEST_MAP) { const r = await fetch(TEST_MAP.replace(/\/$/, '') + '/extra/' + TAKENMAIL, { cache: 'no-store' }); return r.ok ? r.json() : null; }
    const map = mapRef.current; if (!map) return null;
    try { const f = await (await map.getFileHandle(TAKENMAIL)).getFile(); return JSON.parse(await f.text()); } catch (e) { return null; }
  }
  async function schrijfTakenmail(tekst) {
    if (TEST_MAP) { await fetch(TEST_MAP.replace(/\/$/, '') + '/extra/' + TAKENMAIL, { method: 'PUT', body: tekst }); return; }
    const map = mapRef.current; if (!map) return;
    const fh = await map.getFileHandle(TAKENMAIL, { create: true }); const w = await fh.createWritable(); await w.write(tekst); await w.close();
  }
  function bewaarSyncStand() {
    const sy = syncRef.current;
    if (sy && sy.s && sy.s.laatsteKern) saveLS(LS_SYNC_STAND, { map: syncMapRef.current, kern: sy.s.laatsteKern });
  }
  async function verbind(adapter, naamMap, eersteKeer) {
    const sync = CGSYNC.maakSync(adapter, wieBenIk());
    let kern = await sync.start();
    const lokaal = CGSYNC.kernUit(liveCoreRef.current);
    const isLeeg = k => !k.groepen.length && !k.trajecten.length && !k.contacten.length && !k.uren.length;
    if (isLeeg(kern) && !sync.collegas().length && !isLeeg(lokaal)) {
      // nieuwe, lege map: de gegevens uit deze browser worden de start
      if (!TEST_MAP && !confirm(`De map "${naamMap}" is nog leeg. Wil je de gegevens uit deze browser als start gebruiken? Collega's koppelen daarna dezelfde map.`)) return false;
      await adapter.schrijfBasis(JSON.stringify(buildPayload(lokaal), null, 2));
      kern = await sync.start();
    } else if (eersteKeer && !isLeeg(lokaal) && JSON.stringify(lokaal) !== JSON.stringify(kern) && !TEST_MAP) {
      if (!confirm('In deze browser staan gegevens die anders zijn dan in de gedeelde map. De gedeelde map is leidend.\n\nVoor de zekerheid wordt eerst een back-up van de gegevens in deze browser gedownload. Doorgaan?')) return false;
      downloadBackup(lokaal, `crm-backup-browser-${new Date().toISOString().slice(0, 10)}.json`);
    }
    // Wijzigingen die in deze browser zijn gedaan terwijl de map niet gekoppeld was (bijv. na een update of
    // herstart, vóór "Toegang heractiveren"), gaan niet verloren: ze worden alsnog als eigen wijziging gedeeld.
    const vorige = loadLS(LS_SYNC_STAND, null);
    const leegDeel = v => Array.isArray(v) ? v.length === 0 : !v || Object.keys(v).length === 0;
    const samen = JSON.parse(JSON.stringify(CGSYNC.kernUit(kern)));
    let tussendoor = 0;
    if (vorige && vorige.kern && vorige.map === naamMap) {
      const ops = CGSYNC.verschil(CGSYNC.kernUit(vorige.kern), lokaal);
      ops.forEach(o => CGSYNC.pasToe(samen, o));
      tussendoor = ops.length;
    } else {
      // eerste keer deze map: wat in de map nog leeg is (bijv. het team), overnemen uit deze browser
      CGSYNC.KERN.forEach(k => { if (leegDeel(samen[k]) && !leegDeel(lokaal[k])) { samen[k] = JSON.parse(JSON.stringify(lokaal[k])); tussendoor++; } });
    }
    if (tussendoor && sync.registreer(samen)) {
      kern = sync.s.laatsteKern;
      try { await sync.schrijf(); } catch (e) { console.warn('Wegschrijven van tussendoor gemaakte wijzigingen mislukt; volgende keer opnieuw.', e); }
    }
    syncMapRef.current = naamMap;
    syncRef.current = sync;
    applyBundle(kern);
    bewaarSyncStand();
    setMapNaam(naamMap); setCollegas(sync.collegas());
    setSyncStatus('verbonden'); setLastSyncTime(nowHHMM());
    return true;
  }

  useEffect(() => {
    if (syncStatus !== 'verbonden') return;
    const timer = setTimeout(async () => {
      try {
        const vandaag = CGT.vandaagISO();
        const mails = maakTakenmail(team, groepen, checklist, vandaag);
        const kern = JSON.stringify({ vandaag, mails });
        if (kern === takenmailRef.current) return;
        const bestaand = await leesTakenmail();
        if (bestaand && JSON.stringify({ vandaag: bestaand.vandaag, mails: bestaand.mails }) === kern) { takenmailRef.current = kern; return; }
        await schrijfTakenmail(JSON.stringify({ app: 'Campus Gouda CRM takenmail', versie: 1, vandaag, bijgewerkt: new Date().toISOString(), door: mijnNaam(), mails }, null, 1));
        takenmailRef.current = kern;
      } catch (e) { console.warn('Takenmail niet bijgewerkt; volgende keer opnieuw.', e); }
    }, 8000);
    return () => clearTimeout(timer);
  }, [syncStatus, team, groepen, checklist]);

  // opstart: eerder gekoppelde map opnieuw gebruiken
  useEffect(() => {
    (async () => {
      if (TEST_MAP) { try { await verbind(CGSYNC.httpAdapter(TEST_MAP), 'testmap', true); } catch (e) { console.error(e); } return; }
      if (!MAP_SUPPORTED) return;
      try {
        const map = await idbGet(IDB_KEY);
        if (!map || map.kind !== 'directory') { setSyncStatus('niet-gekoppeld'); return; }
        mapRef.current = map;
        const perm = await map.queryPermission({ mode: 'readwrite' });
        if (perm === 'granted') { if (await verbind(CGSYNC.fsaAdapter(map), map.name, false)) await feedbackInMap(map); }
        else setSyncStatus('prompt'); // toestemming vragen mag alleen na een klik
      } catch (e) { setSyncStatus('niet-gekoppeld'); }
    })();
    // ook het losse feedbackbestand herstellen
    (async () => {
      if (TEST_MAP) return;
      try {
        const fh = await idbGet(IDB_FB_KEY);
        if (!fh) { setFeedbackStatus('niet-gekoppeld'); return; }
        feedbackHandleRef.current = fh;
        const perm = await fh.queryPermission({ mode: 'readwrite' });
        if (perm === 'granted') { const { lijst, lastModified } = await leesFeedbackBestand(fh); feedbackMtimeRef.current = lastModified; setFeedback(prev => mergeFeedback(prev, lijst)); setFeedbackStatus('verbonden'); }
        else setFeedbackStatus('prompt');
      } catch (e) { setFeedbackStatus('niet-gekoppeld'); }
    })();
  }, []);

  // feedback van collega's oppikken uit het feedbackbestand (polling ~7s)
  useEffect(() => {
    if (feedbackStatus !== 'verbonden') return;
    const iv = setInterval(async () => {
      try {
        if (!feedbackHandleRef.current) return;
        const file = await feedbackHandleRef.current.getFile();
        if (file.lastModified <= (feedbackMtimeRef.current || 0)) return;
        feedbackMtimeRef.current = file.lastModified;
        const text = await file.text();
        if (!text.trim()) return;
        setFeedback(prev => mergeFeedback(prev, feedbackUitData(JSON.parse(text))));
      } catch (e) { if (e && e.name === 'NotAllowedError') setFeedbackStatus('prompt'); }
    }, 7000);
    return () => clearInterval(iv);
  }, [feedbackStatus]);

  // eigen bestand bijwerken (kort na een wijziging)
  async function schrijfNu() {
    const sync = syncRef.current; if (!sync) return;
    try {
      await sync.schrijf();
      setSavingState('saved'); setLastSyncTime(nowHHMM());
      setTimeout(() => setSavingState('idle'), 1500);
    } catch (e) {
      setSavingState('idle');
      if (e && e.name === 'NotAllowedError') setSyncStatus('prompt');
    }
  }
  // elke wijziging in de app vastleggen als eigen wijziging
  useEffect(() => {
    const sync = syncRef.current;
    if (!sync || syncStatus !== 'verbonden') return;
    const n = sync.registreer({ trajecten, contacten, uren, targets, groepen, checklist, team, evaluaties, verbeterpunten, weekuren });
    if (!n) return;
    bewaarSyncStand();
    setSavingState('saving');
    clearTimeout(schrijfTimer.current);
    schrijfTimer.current = setTimeout(schrijfNu, 700);
  }, [trajecten, contacten, uren, targets, groepen, checklist, team, evaluaties, verbeterpunten, weekuren, syncStatus]);

  // wijzigingen van collega's ophalen
  useEffect(() => {
    if (syncStatus !== 'verbonden') return;
    let bezig = false;
    const peil = async () => {
      if (bezig || !syncRef.current) return;
      bezig = true;
      try {
        const nieuw = await syncRef.current.peil();
        if (nieuw) { applyBundle(nieuw); bewaarSyncStand(); }
        if (syncRef.current.s.teSchrijven) await syncRef.current.schrijf(); // bijv. opschonen na vastleggen
        setCollegas(syncRef.current.collegas());
        setLastSyncTime(nowHHMM());
      } catch (e) { if (e && e.name === 'NotAllowedError') setSyncStatus('prompt'); }
      bezig = false;
    };
    const iv = setInterval(peil, PEIL_MS);
    // af en toe laten weten dat je actief bent, en bij weggaan alles wegschrijven
    const hartslag = setInterval(() => { if (!document.hidden && syncRef.current) syncRef.current.schrijf(true).catch(() => {}); }, 60000);
    const bijWeg = () => { if (document.hidden && syncRef.current) syncRef.current.schrijf().catch(() => {}); else peil(); };
    document.addEventListener('visibilitychange', bijWeg);
    window.addEventListener('beforeunload', bijWeg);
    return () => { clearInterval(iv); clearInterval(hartslag); document.removeEventListener('visibilitychange', bijWeg); window.removeEventListener('beforeunload', bijWeg); };
  }, [syncStatus]);

  function conflictLaadHun() {}
  async function conflictBehoudMijn() {}

  // --- opslag-acties (alleen na gebruikersklik) ---
  async function koppelBestand() {
    setMenuOpen(false);
    try {
      const map = await window.showDirectoryPicker({ mode: 'readwrite', id: 'crm-gedeelde-map' });
      mapRef.current = map;
      if (await verbind(CGSYNC.fsaAdapter(map), map.name, true)) { await idbSet(IDB_KEY, map); await feedbackInMap(map); }
    } catch (e) { if (e && e.name !== 'AbortError') alert(koppelFoutTekst(e)); }
  }
  // alles vastleggen in crm-data.json (dan ziet ook het oude CRM de laatste stand, en blijven de wijzigingsbestanden klein)
  async function nieuwBestand() {
    setMenuOpen(false);
    if (!syncRef.current) return;
    if (!confirm('De huidige stand van iedereen vastleggen in crm-data.json? Dat is veilig en kan altijd. Collega\'s hoeven niets te doen.')) return;
    try { applyBundle(await syncRef.current.legVast()); bewaarSyncStand(); setLastSyncTime(nowHHMM()); alert('Vastgelegd in crm-data.json.'); }
    catch (e) { alert('Vastleggen mislukt: ' + (e && e.message ? e.message : e)); }
  }
  // de gekoppelde map bevat ook het feedbackbestand: crm-feedback.json (wordt aangemaakt als het er nog niet is)
  async function feedbackInMap(map) {
    try {
      const fh = await map.getFileHandle('crm-feedback.json', { create: true });
      const { lijst, lastModified } = await leesFeedbackBestand(fh);
      feedbackHandleRef.current = fh; await idbSet(IDB_FB_KEY, fh);
      feedbackMtimeRef.current = lastModified;
      setFeedback(prev => mergeFeedback(prev, lijst)); setFeedbackStatus('verbonden');
    } catch (e) { console.warn('Feedbackbestand in de map niet beschikbaar:', e); }
  }
  async function heractiveerToegang() {
    setMenuOpen(false);
    try {
      const map = mapRef.current || await idbGet(IDB_KEY);
      if (!map) { setSyncStatus('niet-gekoppeld'); return; }
      const perm = await map.requestPermission({ mode: 'readwrite' });
      if (perm === 'granted') { mapRef.current = map; if (await verbind(CGSYNC.fsaAdapter(map), map.name, false)) await feedbackInMap(map); }
      else setSyncStatus('prompt');
    } catch (e) { setSyncStatus('prompt'); }
  }
  async function ontkoppelBestand() {
    setMenuOpen(false);
    if (syncRef.current) { try { await syncRef.current.schrijf(); } catch (e) {} }
    try { await idbDel(IDB_KEY); } catch (e) {}
    syncRef.current = null; mapRef.current = null; setMapNaam(''); setCollegas([]);
    setSyncStatus('niet-gekoppeld'); setLastSyncTime('');
  }
  // direct wegschrijven en ophalen
  async function forceerOpslaan() {
    if (!syncRef.current) return;
    setSavingState('saving');
    try {
      await syncRef.current.schrijf(true);
      const nieuw = await syncRef.current.peil();
      if (nieuw) { applyBundle(nieuw); bewaarSyncStand(); }
      setCollegas(syncRef.current.collegas());
      setSavingState('saved'); setLastSyncTime(nowHHMM());
      setTimeout(() => setSavingState('idle'), 1500);
      setMenuOpen(false);
    } catch (e) { setSavingState('idle'); if (e && e.name === 'NotAllowedError') setSyncStatus('prompt'); else alert('Synchroniseren mislukt: ' + (e && e.message ? e.message : e)); }
  }
  // --- feedback van collega's ---
  // schrijf de feedbacklijst naar het gekoppelde bestand, samenvoegend met wat collega's er al in zetten
  async function syncFeedbackNaarBestand(lokaal) {
    if (!feedbackHandleRef.current || feedbackStatusRef.current !== 'verbonden') return lokaal;
    try {
      const { lijst } = await leesFeedbackBestand(feedbackHandleRef.current);
      const merged = mergeFeedback(lijst, lokaal);
      feedbackMtimeRef.current = await schrijfFeedbackBestand(feedbackHandleRef.current, merged);
      setFeedback(merged);
      return merged;
    } catch (e) { if (e && e.name === 'NotAllowedError') setFeedbackStatus('prompt'); return lokaal; }
  }
  async function addFeedback(naam, tekst) {
    const t = (tekst || '').trim(); if (!t) return;
    const datum = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const next = [...feedback, { id: uid(), datum, naam: (naam || '').trim(), tekst: t }];
    setFeedback(next);
    await syncFeedbackNaarBestand(next);
  }
  async function delFeedback(id) {
    const next = feedback.filter(f => f.id !== id);
    setFeedback(next);
    if (feedbackHandleRef.current && feedbackStatusRef.current === 'verbonden') {
      try { feedbackMtimeRef.current = await schrijfFeedbackBestand(feedbackHandleRef.current, next); }
      catch (e) { if (e && e.name === 'NotAllowedError') setFeedbackStatus('prompt'); }
    }
  }
  // feedbackbestand koppelen (inlezen + live opslag), nieuw aanmaken, of toegang heractiveren
  async function koppelFeedbackBestand() {
    setMenuOpen(false);
    try {
      const [handle] = await window.showOpenFilePicker({ multiple: false, types: [{ description: 'Feedbackbestand', accept: { 'application/json': ['.json'] } }] });
      feedbackHandleRef.current = handle; await idbSet(IDB_FB_KEY, handle);
      const { lijst } = await leesFeedbackBestand(handle);
      const merged = mergeFeedback(lijst, feedback);
      feedbackMtimeRef.current = await schrijfFeedbackBestand(handle, merged);
      setFeedback(merged); setFeedbackStatus('verbonden');
    } catch (e) { if (e && e.name !== 'AbortError') alert(koppelFoutTekst(e)); }
  }
  async function nieuwFeedbackBestand() {
    setMenuOpen(false);
    try {
      const handle = await window.showSaveFilePicker({ suggestedName: 'crm-feedback.json', types: [{ description: 'Feedbackbestand', accept: { 'application/json': ['.json'] } }] });
      feedbackHandleRef.current = handle; await idbSet(IDB_FB_KEY, handle);
      feedbackMtimeRef.current = await schrijfFeedbackBestand(handle, feedback);
      setFeedbackStatus('verbonden');
    } catch (e) { if (e && e.name !== 'AbortError') alert('Aanmaken mislukt: ' + e.message); }
  }
  async function heractiveerFeedback() {
    setMenuOpen(false);
    try {
      const handle = feedbackHandleRef.current || await idbGet(IDB_FB_KEY);
      if (!handle) { setFeedbackStatus('niet-gekoppeld'); return; }
      const perm = await handle.requestPermission({ mode: 'readwrite' });
      if (perm === 'granted') { feedbackHandleRef.current = handle; const { lijst } = await leesFeedbackBestand(handle); setFeedback(prev => mergeFeedback(prev, lijst)); setFeedbackStatus('verbonden'); }
      else setFeedbackStatus('prompt');
    } catch (e) { setFeedbackStatus('prompt'); }
  }
  function exportFeedbackTxt() {
    if (!feedback.length) { alert('Nog geen feedback om te exporteren.'); return; }
    const blokken = [...feedback].sort((a, b) => String(a.datum).localeCompare(String(b.datum)))
      .map(f => `[${f.datum}] ${f.naam || 'Anoniem'}:\n${f.tekst}`);
    const txt = "Campus Gouda CRM — feedback van collega's\nGeëxporteerd: " + new Date().toLocaleString('nl-NL')
      + `\nAantal opmerkingen: ${feedback.length}\n\n` + blokken.join('\n\n----------------------------------------\n\n') + '\n';
    const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `feedback-campus-gouda-crm-${new Date().toISOString().slice(0,10)}.txt`;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  }

  function exportData() {
    const payload = { app: 'Campus Gouda CRM', version: 4, exportedAt: new Date().toISOString(), trajecten, contacten, uren, targets, groepen, checklist };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `campus-gouda-crm-backup-${new Date().toISOString().slice(0,10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
    setMenuOpen(false);
  }
  function handleImportFile(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = ''; // reset zodat hetzelfde bestand later opnieuw gekozen kan worden
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      let data;
      try { data = JSON.parse(reader.result); }
      catch (err) { alert('Kon het bestand niet lezen — is dit een geldig JSON-back-upbestand?'); return; }
      if (!Array.isArray(data.trajecten) || !Array.isArray(data.contacten)) {
        alert('Ongeldig back-upbestand: verwacht velden "trajecten" en "contacten".');
        return;
      }
      const nUren = Array.isArray(data.uren) ? data.uren.length : 0;
      if (!confirm(`Hiermee wordt ALLE huidige data overschreven met de back-up\n(${data.trajecten.length} trajecten, ${data.contacten.length} contacten, ${nUren} urenregels).\n\nDoorgaan?`)) return;
      setTrajecten(data.trajecten);
      setContacten(data.contacten);
      if (Array.isArray(data.uren)) setUren(data.uren);
      if (data.targets && typeof data.targets === 'object') setTargets(data.targets);
      if (Array.isArray(data.groepen)) setGroepen(data.groepen);
      if (data.checklist && typeof data.checklist === 'object') setChecklist(data.checklist);
      if (Array.isArray(data.team)) setTeam(data.team);
      setMenuOpen(false);
      alert('Back-up geïmporteerd.');
    };
    reader.readAsText(file);
  }

  function openContactFromTraject(cid) { setTab('contacten'); setOpenContactId(cid); }
  function openTrajectFromContact(tid) { setTab('trajecten'); setPendingTrajectId(tid); }
  function openUrenForOrg(org) { setTab('uren'); setPendingUrenOrg(org); }
  function openGroepFromTraject(gid) { setTab('groepen'); setPendingGroepId(gid); }
  function openTrajectFromGroep(tid) { setTab('trajecten'); setPendingTrajectId(tid); }
  // klik op verbonden persoon (Uren) → bestaand contact openen, anders nieuw contactformulier voorvullen
  function openContactByName(naam, organisatie) {
    const n = (naam || '').trim().toLowerCase();
    const match = contacten.find(c => (c.naam || '').trim().toLowerCase() === n);
    setTab('contacten');
    if (match) { setOpenContactId(match.id); }
    else { setPendingNewContact({ naam: naam || '', organisatie: organisatie || '' }); }
  }
  // direct een nieuw contact aanmaken (bijv. vanuit een trajectformulier) → geeft het id terug
  function createContact(partial) {
    const c = { id: uid(), naam: '', organisatie: '', functie: '', email: '', telefoon: '',
      leadstatus: 'Koud', eigenaar: '', themas: [], trajectIds: [], notities: '', interacties: [], ...partial };
    setContacten(prev => [...prev, c]);
    return c.id;
  }

  const [periode, setPeriodeState] = useState(beginPeriode);
  const [alleenMijn, setAlleenMijnState] = useState(() => !!loadLS(LS_ALLEENMIJN, false));
  const zetAlleenMijn = v => { setAlleenMijnState(v); saveLS(LS_ALLEENMIJN, v); };
  const ikFilter = ikVoorFilter();
  const mijnAan = alleenMijn && !!ikFilter;
  const zetPeriode = p => { setPeriodeState(p); try { sessionStorage.setItem(SS_PERIODE, p); } catch (e) {} };
  const groepenP = useMemo(() => groepen.filter(g => inWerkperiode(groepSemester(g), periode)), [groepen, periode]);
  const takenTeller = useMemo(() => {
    const o = CGT.takenOverzicht(mijnAan ? groepenP.filter(g => groepVanMij(g, ikFilter)) : groepenP, checklist, CGT.vandaagISO());
    const ik = teamNaamVoor(mijnNaam(), TEAM_NAMEN) || mijnNaam();
    return o.opvolgen.length + o.signalen.filter(x => !x.verborgen && (x.niveau === 'urgent' || x.niveau === 'binnenkort')).length + voorJouVan(groepen, ik).length;
  }, [groepen, groepenP, checklist, team, mijnAan, ikFilter]);
  const [vanTaken, setVanTaken] = useState(false);
  // tabblad Cijfers: Overzicht of Uren partners (per computer onthouden); "bekijk in uren" springt naar Uren partners
  const [cijferDeel, setCijferDeel] = useState(() => loadLS('cgt_cijfers_deel', 'overzicht') || 'overzicht');
  const zetCijferDeel = w => { setCijferDeel(w); saveLS('cgt_cijfers_deel', w); };
  useEffect(() => { if (pendingUrenOrg) setCijferDeel('uren'); }, [pendingUrenOrg]);
  function openGroepFromTaken(gid) { setTab('groepen'); setPendingGroepId(gid); setVanTaken(true); }
  useEffect(() => { if (tab !== 'groepen') setVanTaken(false); }, [tab]);

  const TabBtn = ({ id, children }) => (
    <button onClick={() => setTab(id)}
      className={`px-1 pb-2 -mb-px text-sm font-medium border-b-2 transition ${tab===id?'border-brand text-ink':'border-transparent text-slate-500 hover:text-ink'}`}>
      {children}
    </button>
  );

  return (
    <div className="min-h-full flex flex-col">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 pt-4 flex items-end gap-6">
          {/* logo en naam: klik = terug naar home (Taken) */}
          <button type="button" onClick={() => { setTab('taken'); window.scrollTo(0, 0); }} title="Naar home (Taken)" aria-label="Naar home (Taken)"
            className="flex items-center gap-3 pb-3 text-left rounded-lg hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand">
            {THEME.logoUrl
              ? <img src={THEME.logoUrl} alt={THEME.orgName} className="h-10 w-10 rounded-lg object-cover border border-slate-200" />
              : <div className="h-10 w-10 rounded-lg bg-brandlight text-ink flex items-center justify-center font-bold tracking-tight">CG</div>}
            <div>
              <div className="font-semibold text-ink leading-tight">{THEME.orgName}</div>
              <div className="text-xs text-slate-500 leading-tight">CRM Innovatietrajecten · met taken</div>
            </div>
          </button>
          <nav className="flex gap-6">
            <TabBtn id="taken">Taken{takenTeller > 0 && <span className="ml-1.5 text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-rose-500 text-white">{takenTeller}</span>}</TabBtn>
            <TabBtn id="trajecten">Trajecten</TabBtn>
            <TabBtn id="contacten">Contacten</TabBtn>
            <TabBtn id="groepen">Studentengroepen</TabBtn>
            <TabBtn id="evaluaties">Evaluaties</TabBtn>
            <TabBtn id="uren">Cijfers</TabBtn>
          </nav>
          {/* Synchronisatiestatus + opslag-menu rechtsboven */}
          <div className="ml-auto pb-2 relative flex items-center gap-3">
            {syncStatus === 'verbonden' && (
              <span className="hidden sm:flex items-center gap-1.5 text-xs text-branddark">
                {savingState === 'saving'
                  ? <span className="text-slate-400">opslaan…</span>
                  : savingState === 'saved'
                    ? <span className="text-brand">opgeslagen ✓</span>
                    : <><span className="text-brand">●</span> Gedeeld{lastSyncTime ? ` · ${lastSyncTime}` : ''}</>}
              </span>
            )}
            {syncStatus === 'verbonden' && collegas.length > 0 && (() => {
              const actief = collegas.filter(c => Date.now() - c.actief < 15 * 60000);
              return <span className="hidden md:inline text-xs text-slate-500" title={collegas.map(c => c.naam + ': laatst actief ' + new Date(c.actief).toLocaleString('nl-NL')).join('\n')}>
                {actief.length ? 'Ook bezig: ' + actief.map(c => c.naam).join(', ') : `${collegas.length} collega${collegas.length === 1 ? '' : "'s"} in de map`}</span>;
            })()}
            {APP_VERSIE && (
              <a href="handleiding.html" target="_blank" rel="noopener"
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm text-slate-600 hover:bg-slate-50" title="Handleiding voor collega's: installeren, koppelen en gebruiken">
                ❓ Handleiding
              </a>
            )}
            <button onClick={() => setFeedbackOpen(true)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm text-slate-600 hover:bg-slate-50" title="Opmerking / feedback achterlaten">
              💬 Feedback
            </button>
            <button onClick={() => setMenuOpen(o => !o)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm text-slate-600 hover:bg-slate-50">
              ⚙ Opslag
            </button>
            {menuOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-lg z-20 p-3 text-sm" style={{top:'100%'}}>
                  <div className="text-xs font-semibold text-ink mb-1">Gedeelde opslag (SharePoint/OneDrive)</div>
                  {syncStatus === 'unsupported' ? (
                    <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2 mb-3">
                      Deze browser kan niet met een gedeelde map werken. Gebruik <strong>Microsoft Edge</strong> of <strong>Google Chrome</strong>. Data staat lokaal; maak handmatig een JSON-back-up.
                    </p>
                  ) : (
                    <>
                      <p className="text-xs text-slate-500 mb-2">
                        {syncStatus === 'verbonden'
                          ? <>Gekoppeld aan de map <strong>{mapNaam}</strong>{lastSyncTime ? ` · bijgewerkt om ${lastSyncTime}` : ''}. Je wijzigingen staan in je eigen bestand in die map; die van collega's komen vanzelf binnen.</>
                          : syncStatus === 'prompt'
                            ? 'Toegang tot de gedeelde map moet opnieuw worden bevestigd.'
                            : 'Nog niet gekoppeld. Kies de gedeelde SharePoint/OneDrive-map waar crm-data.json in staat (of een lege map om te beginnen).'}
                      </p>
                      {syncStatus === 'prompt' && (
                        <button onClick={heractiveerToegang} className="w-full mb-2 px-3 py-2 rounded-lg bg-brand text-white font-medium hover:bg-branddark">Toegang heractiveren</button>
                      )}
                      {syncStatus === 'verbonden' && (
                        <button onClick={forceerOpslaan} className="w-full mb-2 px-3 py-2 rounded-lg bg-brand text-white font-medium hover:bg-branddark">{savingState === 'saving' ? 'Bezig…' : 'Nu synchroniseren'}</button>
                      )}
                      <button onClick={koppelBestand} className="w-full mb-2 px-3 py-2 rounded-lg border border-slate-300 hover:bg-slate-50">Gedeelde map koppelen…</button>
                      {syncStatus === 'verbonden' && (
                        <button onClick={nieuwBestand} className="w-full mb-2 px-3 py-2 rounded-lg border border-slate-300 hover:bg-slate-50" title="Schrijft de stand van iedereen in crm-data.json, zodat ook het oude CRM die ziet">Stand vastleggen in crm-data.json</button>
                      )}
                      {syncStatus === 'verbonden' && (
                        <button onClick={ontkoppelBestand} className="w-full mb-2 px-3 py-2 rounded-lg border border-slate-300 text-slate-500 hover:bg-slate-50">Ontkoppelen</button>
                      )}
                    </>
                  )}
                  <div className="border-t border-slate-100 my-2"></div>
                  <div className="text-xs font-semibold text-ink mb-1">Team</div>
                  <button onClick={() => { setMenuOpen(false); setTeamOpen(true); }} className="w-full mb-1 px-3 py-2 rounded-lg border border-slate-300 hover:bg-slate-50">👥 Team en rollen… {team.length ? `(${team.length})` : ''}</button>
                  {APP_VERSIE && window.CG_WEERGAVE && (<>
                    <div className="border-t border-slate-100 my-2"></div>
                    <div className="text-xs font-semibold text-ink mb-1">Weergave</div>
                    <div className="flex gap-1 mb-1">
                      {[['licht', '☀️ Licht'], ['donker', '🌙 Donker'], ['systeem', '💻 Als computer']].map(([w, label]) => (
                        <button key={w} type="button" onClick={() => zetWeergave(w)} aria-pressed={weergave === w}
                          className={'flex-1 px-2 py-1.5 rounded-lg border text-xs ' + (weergave === w ? 'bg-brand text-white border-brand' : 'border-slate-300 text-slate-600 hover:bg-slate-50')}>{label}</button>
                      ))}
                    </div>
                  </>)}
                  <div className="border-t border-slate-100 my-2"></div>
                  <div className="text-xs font-semibold text-ink mb-1">Handmatige back-up</div>
                  <p className="text-xs text-slate-400 mb-2">Een losse momentopname — <strong>niet</strong> de live opslag. Wijzigingen hierna worden niet automatisch in dit bestand bijgewerkt.</p>
                  <button onClick={exportData} className="w-full mb-2 px-3 py-2 rounded-lg bg-brand text-white font-medium hover:bg-branddark">Exporteer momentopname (JSON)</button>
                  <button onClick={() => fileRef.current && fileRef.current.click()} className="w-full px-3 py-2 rounded-lg border border-slate-300 hover:bg-slate-50">Importeer momentopname (JSON)</button>
                  <input ref={fileRef} type="file" accept="application/json,.json" onChange={handleImportFile} className="hidden" />
                </div>
              </>
            )}
          </div>
        </div>
      </header>
      <PeriodeBalk periode={periode} zetPeriode={zetPeriode} groepen={groepen} trajecten={trajecten} alleenMijn={mijnAan} zetAlleenMijn={zetAlleenMijn} ik={ikFilter} />

      {syncStatus === 'niet-gekoppeld' && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900">
          <div className="max-w-7xl mx-auto px-4 py-2 flex items-center gap-3 text-sm">
            <span className="flex-1">⚠️ Nog niet gekoppeld aan de gedeelde map. Je gegevens staan nu alleen in deze browser, collega's zien ze niet.</span>
            <button onClick={koppelBestand} className="shrink-0 px-3 py-1 rounded-lg bg-brand text-white text-xs font-medium hover:bg-branddark">Koppelen</button>
          </div>
        </div>
      )}
      {syncStatus === 'prompt' && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900">
          <div className="max-w-7xl mx-auto px-4 py-2 flex items-center gap-3 text-sm">
            <span className="flex-1">🔒 Bevestig de toegang tot de gedeelde map om verder te werken met collega's.</span>
            <button onClick={heractiveerToegang} className="shrink-0 px-3 py-1 rounded-lg bg-brand text-white text-xs font-medium hover:bg-branddark">Toegang heractiveren</button>
          </div>
        </div>
      )}
      {syncStatus === 'unsupported' && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900">
          <div className="max-w-7xl mx-auto px-4 py-2 text-sm">
            ⚠️ Deze browser ondersteunt automatische bestandssynchronisatie niet. Gebruik <strong>Microsoft Edge</strong> of <strong>Google Chrome</strong> voor de gedeelde SharePoint-opslag. Data wordt nu alleen lokaal bewaard — maak regelmatig een handmatige JSON-back-up via <strong>⚙ Opslag</strong>.
          </div>
        </div>
      )}
      {conflict && (
        <div className="bg-rose-50 border-b border-rose-300 text-rose-900">
          <div className="max-w-7xl mx-auto px-4 py-2 flex flex-wrap items-center gap-3 text-sm">
            <span className="flex-1 min-w-[240px]">⚠️ <strong>Conflict:</strong> een collega heeft het gedeelde bestand gewijzigd terwijl jij onopgeslagen wijzigingen hebt. Kies welke versie leidend is — automatisch opslaan staat zolang stil.</span>
            <button onClick={conflictLaadHun} className="shrink-0 px-3 py-1 rounded-lg border border-rose-300 text-rose-700 text-xs font-medium hover:bg-rose-100">Hun versie laden (mijn wijzigingen vervallen)</button>
            <button onClick={conflictBehoudMijn} className="shrink-0 px-3 py-1 rounded-lg bg-brand text-white text-xs font-medium hover:bg-branddark">Mijn versie opslaan (overschrijft die van hen)</button>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6">
        {tab === 'taken' && (
          <TakenTab groepen={groepenP} alleGroepen={groepen} alleenMijn={alleenMijn} zetAlleenMijn={zetAlleenMijn} setGroepen={setGroepen} checklist={checklist} onOpenGroep={openGroepFromTaken}
            contacten={contacten} setContacten={setContactenMetUren} onOpenContact={(id) => { setTab('contacten'); setOpenContactId(id); }} welkomFoto={welkomFoto} />
        )}
        {tab === 'trajecten' && (
          <TrajectenTab
            trajecten={trajecten} setTrajecten={setTrajecten} contacten={contacten} periode={periode} mijn={mijnAan ? ikFilter : ''}
            targets={targets} setTargets={setTargets}
            groepen={groepen} onCreateContact={createContact}
            onOpenContact={openContactFromTraject} onOpenGroep={openGroepFromTraject}
            externalDetail={pendingTrajectId} clearExternal={() => setPendingTrajectId(null)}
          />
        )}
        {tab === 'groepen' && (
          <StudentenGroepenTab
            groepen={groepen} setGroepen={setGroepen} trajecten={trajecten} setTrajecten={setTrajecten} contacten={contacten}
            periode={periode} zetPeriode={zetPeriode} mijn={mijnAan ? ikFilter : ''}
            checklist={checklist} setChecklist={setChecklist}
            externalDetail={pendingGroepId} clearExternalDetail={() => setPendingGroepId(null)}
            onOpenTraject={openTrajectFromGroep}
            terugNaarTaken={vanTaken ? () => setTab('taken') : null}
          />
        )}
        {tab === 'contacten' && (
          <ContactenTab
            contacten={contacten} setContacten={setContactenMetUren} trajecten={trajecten} uren={urenAlles} mijn={mijnAan ? ikFilter : ''}
            openContactId={openContactId} setOpenContactId={setOpenContactId}
            pendingNewContact={pendingNewContact} clearPendingNewContact={() => setPendingNewContact(null)}
            onOpenTraject={openTrajectFromContact} onOpenUrenOrg={openUrenForOrg}
          />
        )}
        {tab === 'evaluaties' && (
          <EvaluatiesTab evaluaties={evaluaties} setEvaluaties={setEvaluaties} verbeterpunten={verbeterpunten} setVerbeterpunten={setVerbeterpunten}
            groepen={groepen} trajecten={trajecten} contacten={contacten} periode={periode} mijn={mijnAan ? ikFilter : ''} />
        )}
        <Modal open={!!evalStart} onClose={() => setEvalStart(null)} title={evalStart && evalStart.id ? 'Evaluatie bewerken' : 'Evaluatie vastleggen'} wide>
          {evalStart && <EvaluatieForm initial={evalStart} trajecten={trajecten} groepen={groepen} contacten={contacten}
            onSave={e => { setEvaluaties(prev => prev.some(x => x.id === e.id) ? prev.map(x => x.id === e.id ? e : x) : [...prev, e]); setEvalStart(null); }} onCancel={() => setEvalStart(null)} />}
        </Modal>
        {tab === 'uren' && (
          <div className="flex gap-1 mb-4 rounded-lg border border-slate-200 bg-white p-1 w-fit">
            {[['overzicht', '📊 Overzicht'], ['uren', '⏱ Uren partners'], ['tijd', '🕒 Tijdsbesteding']].map(([w, l]) => (
              <button key={w} type="button" onClick={() => zetCijferDeel(w)} aria-pressed={cijferDeel === w}
                className={'px-3 py-1.5 rounded-md text-sm ' + (cijferDeel === w ? 'bg-brand text-white' : 'text-slate-600 hover:bg-slate-50')}>{l}</button>
            ))}
          </div>
        )}
        {tab === 'uren' && cijferDeel === 'overzicht' && (
          <CijfersOverzicht trajecten={trajecten} contacten={contacten} groepen={groepen} uren={urenAlles} evaluaties={evaluaties} verbeterpunten={verbeterpunten} werkperiode={periode} />
        )}
        {tab === 'uren' && cijferDeel === 'tijd' && (
          <TijdTab weekuren={weekuren} setWeekuren={setWeekuren} periode={periode} />
        )}
        {tab === 'uren' && cijferDeel === 'uren' && (
          <UrenTab
            uren={urenAlles} setUren={setUrenHandmatig} targets={targets} setTargets={setTargets} contacten={contacten}
            externalOrg={pendingUrenOrg} clearExternalOrg={() => setPendingUrenOrg(null)}
            onOpenPersoon={openContactByName}
          />
        )}
      </main>

      <footer className="text-center text-xs text-slate-400 py-4">
        {THEME.orgName} · CRM Innovatietrajecten ·{' '}
        {syncStatus === 'verbonden'
          ? <span className="text-brand">gedeeld via de map {mapNaam}{lastSyncTime ? ` · bijgewerkt om ${lastSyncTime}` : ''}</span>
          : <span>data lokaal in deze browser (niet gedeeld)</span>}
        {' '}· <button onClick={exportData} className="underline hover:text-slate-600">back-up exporteren</button>
        {' '}· <button onClick={() => setFeedbackOpen(true)} className="underline hover:text-slate-600">feedback</button>
        {APP_VERSIE && <>{' '}· <span title={'Versie ' + APP_VERSIE}>versie {APP_VERSIE.split('-')[0]}</span></>}
      </footer>

      <Modal open={teamOpen} onClose={() => setTeamOpen(false)} title="Team en rollen">
        {teamOpen && <TeamBeheer team={team} onSave={(t, origineel) => { setTeam(prev => sorteerTeam(voegLijstSamen(origineel, t, prev))); setTeamOpen(false); }} onCancel={() => setTeamOpen(false)}
          gegevens={{ trajecten, groepen, contacten, uren }}
          onGelijktrekken={(tabel) => {
            let n = 0;
            const nieuw = overNaamvelden({ trajecten, groepen, contacten, uren }, v => { const w = vervangNamen(v, tabel); if (w !== v) n++; return w; });
            setTrajecten(nieuw.trajecten); setGroepen(nieuw.groepen); setContacten(nieuw.contacten); setUren(nieuw.uren);
            const mijn = loadLS(LS_MIJNNAAM, ''); if (mijn && tabel[mijn]) saveLS(LS_MIJNNAAM, tabel[mijn]);
            return n;
          }} />}
      </Modal>
      <datalist id="cg-team">{TEAM_NAMEN.map(n => <option key={n} value={n} />)}</datalist>

      <Modal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} title="Feedback van collega's">
        <FeedbackBody feedback={feedback} status={feedbackStatus}
          onAdd={addFeedback} onDelete={delFeedback} onExport={exportFeedbackTxt}
          onKoppel={koppelFeedbackBestand} onNieuw={nieuwFeedbackBestand} onHeractiveer={heractiveerFeedback} />
      </Modal>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
