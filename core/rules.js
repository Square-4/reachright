/**
 * Exam-day rules, copied from official notices. `source` is shown next to every list.
 * The admit card always overrides these.
 */
export const RULES = {
  neet: {
    name: 'NEET (UG)', lead: 75,
    source: { label: 'NTA press release, NEET (UG) 2026, 2 May 2026', url: 'https://neet.nta.nic.in/' },
    carry: ['Printed admit card', 'One original photo ID', '2 passport-size photos (same as in the form)'],
    allowed: ['Transparent water bottle', 'Sugar tablets and fruit, if you have diabetes'],
    banned: ['Phone, smartwatch, Bluetooth device', 'Calculator', 'Wallet, handbag', 'Jewellery and metal items', 'Food packets'],
    tip: 'Full sleeves, woollens or religious dress mean a longer check at the gate. Reach early.',
  },
  jee: {
    name: 'JEE Main', lead: 60,
    source: { label: 'NTA information bulletin, JEE (Main) 2026, sections 5.3 and 5.4', url: 'https://jeemain.nta.nic.in/' },
    carry: ['Printed admit card with the self-declaration filled in', 'One original photo ID', '1 passport-size photo (same as in the form)', 'Transparent ball-point pen'],
    allowed: ['Kara and kirpan, for Sikh candidates'],
    banned: ['Phone, earphones, any smart or electronic watch', 'Geometry box, calculator, log table', 'Handbag, purse, any paper', 'Food and water', 'Any metal item', 'Camera'],
    tip: 'NTA asks you to report 2 hours before the exam. Late because of traffic still means no entry and no re-test.',
  },
  other: {
    name: 'your exam', lead: 60,
    source: { label: 'General checklist. Your admit card has the exact rules', url: null },
    carry: ['Printed admit card', 'One original photo ID', '2 passport-size photos', 'Ball-point pen, if your card allows it'],
    allowed: ['Only what your admit card lists'],
    banned: ['Phone, smartwatch, earphones', 'Calculator, unless your card allows it', 'Bags, notes and books'],
    tip: 'Read the instructions printed on your admit card tonight. They override this list.',
  },
};
export function examKey(name) {
  const s = String(name || '').toLowerCase();
  if (/\bneet\b/.test(s) && !/\bpg\b|\bss\b|\bmds\b/.test(s)) return 'neet';
  if (/\bjee\b/.test(s) && !/advanced/.test(s)) return 'jee';
  return 'other';
}
export const rulesFor = (name) => RULES[examKey(name)];
