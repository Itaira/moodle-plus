// The classifier behind the משרות screen (lib/jobs/classify.js, docs/jobs.md): is a job in Israel, is it one an
// electrical engineer would apply to, which field(s), which level. Every row is a real kind of title or location.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELDS, LEVELS, AREAS, inIsrael, isEE, fieldsOf, levelOf } from '../lib/jobs/classify.js';

const job = (j) => (typeof j === 'string' ? { title: j, description: '' } : { description: '', ...j });

test('inIsrael: recognises Israeli locations in English and Hebrew, and their area', () => {
  const rows = [
    ['Israel, Yokneam', true, 'north'], ['Haifa, Israel', true, 'haifa'], ['Petah Tikva', true, 'center'],
    ['תל אביב-יפו', true, 'center'], ['רעננה', true, 'sharon'], ['Kiryat Gat ISR', true, 'south'],
    ['IL - Jerusalem', true, 'jerusalem'], ['Santa Clara, CA', false], ['Illinois, US', false], ['', false],
    ['Bangalore; Israel, Tel Aviv; Austin', true, 'center'], ['Israel', true, 'other'], ['Remote - Israel', true, 'other'],
    ['Herzliya', true, 'sharon'], ['Beer Sheva', true, 'south'], ["Be'er Sheva, Israel", true, 'south'], ['Migdal HaEmek', true, 'north'],
    ['Caesarea, Israel', true, 'haifa'], ['חיפה', true, 'haifa'], ['Milan, Italy', false], ['Chilliwack', false],
  ];
  for (const [loc, ok, area] of rows) {
    const r = inIsrael(loc);
    assert.equal(r.ok, ok, `ok for "${loc}"`);
    if (ok) assert.equal(r.area, area, `area for "${loc}"`);
  }
  assert.equal(inIsrael('Israel, Yokneam').city, 'יקנעם');
  assert.equal(inIsrael('Bangalore; Israel, Tel Aviv; Austin').city, 'תל אביב');
});

test('isEE: hardware and electrical titles are in, other professions are out', () => {
  const yes = ['Senior ASIC Design Engineer', 'Analog Layout Engineer', 'RF Engineer', 'Board Design Engineer',
    'Formal Verification Engineer', 'Embedded Software Engineer', 'Power Electronics Engineer', 'מהנדס/ת חשמל',
    'מהנדס אלקטרוניקה', 'Student for Chip Design', 'DSP Algorithm Engineer', 'Physical Design Backend Engineer',
    'FPGA Engineer', 'Hardware Engineer', 'Firmware Developer', 'Electro-Optics Engineer', 'System Validation Engineer',
    'Mixed Signal Verification Engineer', 'Electrical Engineer', 'High Voltage Engineer', 'הנדסאי/ת אלקטרוניקה', 'מהנדס/ת חומרה'];
  const no = ['Backend Developer', 'Account Executive', 'HR Business Partner', 'Mechanical Engineer',
    'Sales Engineer, RF products', 'Senior Product Marketing Manager, Chips', 'Recruiter', 'Financial Analyst',
    'Full Stack Developer', 'Customer Success Manager', 'Legal Counsel', 'Hardware Procurement Buyer'];
  for (const t of yes) assert.equal(isEE(job(t)), true, `in: ${t}`);
  for (const t of no) assert.equal(isEE(job(t)), false, `out: ${t}`);
});

test('isEE: a description that asks for an electrical-engineering degree lets an engineering title in', () => {
  assert.equal(isEE({ title: 'Software Engineer', description: 'Requirements: B.Sc. in Electrical Engineering or Computer Science.' }), true);
  assert.equal(isEE({ title: 'Software Engineer', description: 'B.Sc. in Computer Science.' }), false);
  assert.equal(isEE({ title: 'Recruiter', description: 'You will hire people with a B.Sc. in Electrical Engineering.' }), false);
  assert.equal(isEE({ title: 'מפתח/ת תוכנה', description: 'תואר ראשון בהנדסת חשמל או מדעי המחשב' }), true);
  assert.equal(isEE({ title: 'Software Engineer', description: null }), false);
});

test('fieldsOf: the main field comes first', () => {
  const rows = [
    ['Senior ASIC Design Engineer', 'chips'], ['Formal Verification Engineer', 'verif'], ['Analog Layout Engineer', 'analog'],
    ['RF Engineer', 'rf'], ['High Voltage Engineer', 'power'], ['מהנדס חשמל מתח גבוה', 'power'], ['Firmware Engineer', 'embedded'],
    ['Board Design Engineer', 'board'], ['FPGA Engineer', 'fpga'], ['DSP Algorithm Engineer', 'dsp'],
    ['Electro-Optics Engineer', 'optics'], ['CPU Architect', 'arch'], ['Process Engineer', 'device'], ['System Engineer', 'systems'],
    [{ title: 'Software Engineer', description: 'B.Sc. in Electrical Engineering' }, 'software'], ['Engineer', 'other'],
    ['Physical Design Engineer', 'chips'], ['Power Electronics Engineer', 'power'], ['Antenna Engineer', 'rf'],
    ['Embedded Software Engineer', 'embedded'], ['Hardware Engineer', 'board'], ['Wireless Communication Systems Engineer', 'comm'],
  ];
  for (const [j, main] of rows) assert.equal(fieldsOf(job(j))[0], main, `main field of ${JSON.stringify(j)}`);
});

test('fieldsOf: a title in two fields gets both, and the keys are all known', () => {
  const f = fieldsOf(job('RF Verification Engineer'));
  assert.ok(f.includes('rf') && f.includes('verif'), f.join());
  const keys = new Set(FIELDS.map(([k]) => k));
  for (const k of fieldsOf(job('Analog Mixed Signal Design Verification Engineer'))) assert.ok(keys.has(k), k);
  assert.deepEqual(fieldsOf({ title: 'Engineer', description: 'You will design analog circuits such as PLLs and ADCs.' }), ['analog']);
});

test('fieldsOf: short words do not match inside longer ones', () => {
  assert.equal(fieldsOf(job('Performance Engineer'))[0] === 'rf', false);
  assert.equal(fieldsOf(job('Social Media Engineer')).includes('chips'), false);
});

test('titles the first live scans got wrong (2026-11-15)', () => {
  // not ours by title: software reliability, product and program management, electricians, marketing "communications"
  for (const t of ['Site Reliability Engineer (SRE) On-Prem', 'Senior HPC Site Reliability Engineer', 'Senior AI Engineer, Forward Deployed - Palantir Foundry and AIP', 'Senior Cloud Applications Engineer -Hybrid',
    'Senior Product Manager – Host Networking Platforms', 'Senior Networking IC Test Engineering Program Manager', 'Communications & Content Lead', 'User communications Product leader', 'Electrician', 'Aircraft Electrician',
    'חשמלאי/ת מוסמך/ת', 'אחראי.ת תמחיר ובקרה', 'Senior Backend Engineer', 'Backend Engineer – Discover Team', 'QA Performance Engineer', 'Sr. Technical Product Engineer (Cortex Agentic Endpoint Security)', 'Hardware Project Manager']) assert.equal(isEE(job(t)), false, `out: ${t}`);
  // still ours
  for (const t of ['Senior Quality and Reliability Engineer, Annapurna Labs IC', 'Senior Product Engineer', 'Field Application Engineer', 'Senior Electrical Engineer (Licensed Engineer Electrician)', 'Communication System Engineer',
    'Physical Layer Communication Algorithms Engineer', 'Performance Modeling Architect', 'Software Developer - Networking', 'מהנדס/ת חשמל ואלקטרוניקה']) assert.equal(isEE(job(t)), true, `in: ${t}`);
  const main = (t) => fieldsOf(job(t))[0];
  assert.equal(main('Manager, Physical Design Circuit and Signoff CAD'), 'chips');
  assert.equal(main('Senior Signal and Power Integrity Engineer'), 'board');
  assert.equal(main('SoC Power Engineer, Graviton Team'), 'chips');
  assert.equal(main('Senior ASIC Power Management Micro Architect, Chip Design'), 'chips');
  assert.equal(main('Senior Power Engineer'), 'power');
  assert.equal(main('Analog HV Design Engineer'), 'analog');
  assert.equal(main('Custom Circuit Design Engineer'), 'chips');
  assert.equal(inIsrael('Kefar Sava, Central, Israel').city, 'כפר סבא');
});

test('titles and places the whole-branch review found wrong (2026-11-15)', () => {
  // Hebrew: "חשב" (accountant) must not match inside מחשב; "התקנות" are installations; "הספקות" are supplies
  for (const t of ['מהנדס/ת מחשבים', 'מהנדס/ת חומרה למחשבי משימה', 'מהנדס/ת אלגוריתמים לראייה ממוחשבת', 'מפתח/ת FPGA למחשב משימה', 'מהנדס/ת אלקטרוניקת הספק', 'מהנדס/ת התקנים']) assert.equal(isEE(job(t)), true, `in: ${t}`);
  for (const t of ['חשב/ת שכר', 'חשבת', 'טכנאי/ת התקנות', 'רכז/ת הספקות', 'מנהל/ת חשבונות']) assert.equal(isEE(job(t)), false, `out: ${t}`);
  // English: acronyms and everyday words that are other jobs
  for (const t of ['SOC Analyst', 'SDR', 'SDR Team Lead', 'Yield Analyst', 'Truck Driver', 'Board Member', 'Organic Synthesis Chemist', 'Security Operations Center Manager']) assert.equal(isEE(job(t)), false, `out: ${t}`);
  for (const t of ['SoC Design Engineer', 'Linux Device Driver Developer', 'GPU Driver Engineer', 'Yield Engineer', 'Logic Synthesis Engineer', 'SDR Engineer', 'Board Design Engineer']) assert.equal(isEE(job(t)), true, `in: ${t}`);
  for (const [loc, city] of [['Nes Tziona, Israel', 'נס ציונה'], ['Rishon LeTzion', 'ראשון לציון'], ['Yavneh, Israel', 'יבנה']]) assert.equal(inIsrael(loc).city, city, loc);
});

test('levelOf: from the title, or from the source when it says', () => {
  const rows = [
    ['Student for Chip Design', 'student'], ['Intern', 'student'], ['סטודנט/ית', 'student'], ['Junior RF Engineer', 'junior'],
    ['Graduate Engineer', 'junior'], ['Senior Staff Engineer', 'senior'], ['Principal Architect', 'senior'],
    ['Verification Team Leader', 'manager'], ['R&D Director', 'manager'], ['Hardware Engineer', 'mid'],
    [{ title: 'Engineer', level: 'Student' }, 'student'], [{ title: 'Engineer', level: 'Manager' }, 'manager'],
    ['Internal Tools Engineer', 'mid'], ['Engineering Manager', 'manager'], ['Sr. Analog Engineer', 'senior'],
  ];
  for (const [j, lv] of rows) assert.equal(levelOf(job(j)), lv, `level of ${JSON.stringify(j)}`);
});

test('the lists the screen shows have Hebrew labels and unique keys', () => {
  for (const list of [FIELDS, LEVELS, AREAS]) {
    assert.equal(new Set(list.map(([k]) => k)).size, list.length);
    for (const [, label] of list) assert.ok(label.length > 1);
  }
  assert.equal(FIELDS.at(-1)[0], 'other');
});
