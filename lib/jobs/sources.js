// Where the jobs are read from (docs/jobs.md has the table with what each gave on the last check).
//   HAND          big employers, read from their own career site. Add one here (see "Adding an employer").
//   generated     every company techmap knows to be on Comeet, Greenhouse or Lever: one source each
//   techmap       the net: titles and links for everyone else
import { COMPANIES, HAND_LOGOS } from './techmap-companies.js';

// A Workday site: host "nvidia.wd5", tenant "nvidia", wdSite "NVIDIAExternalCareerSite" (the three parts of its address).
const WD = (id, company, host, tenant, wdSite, site, extra = {}) => ({ id, kind: 'workday', company, techmap: company, host, tenant, wdSite, site, ...extra });

/**
 * `company` is the name shown; `techmap` is how techmap spells it (for its logo, and so its techmap rows are dropped
 * when we read the company ourselves); `aliases` are other spellings to treat as the same company; `site` is the
 * careers page a person would open.
 */
export const HAND = [
  WD('nvidia', 'NVIDIA', 'nvidia.wd5', 'nvidia', 'NVIDIAExternalCareerSite', 'https://www.nvidia.com/en-us/about-nvidia/careers/', { techmap: 'Nvidia', aliases: ['Mellanox'] }),
  WD('intel', 'Intel', 'intel.wd1', 'intel', 'External', 'https://jobs.intel.com/'),
  WD('marvell', 'Marvell', 'marvell.wd1', 'marvell', 'MarvellCareers', 'https://www.marvell.com/company/careers.html'),
  WD('amat', 'Applied Materials', 'amat.wd1', 'amat', 'External', 'https://www.appliedmaterials.com/us/en/careers.html'),
  WD('kla', 'KLA', 'kla.wd1', 'kla', 'Search', 'https://www.kla.com/careers', { aliases: ['Orbotech'] }),
  WD('cisco', 'Cisco', 'cisco.wd5', 'cisco', 'Cisco_Careers', 'https://www.cisco.com/c/en/us/about/careers.html', { techmap: 'Cisco Systems' }),
  WD('medtronic', 'Medtronic', 'medtronic.wd1', 'medtronic', 'MedtronicCareers', 'https://www.medtronic.com/us-en/our-company/careers.html'),
  WD('hp', 'HP', 'hp.wd5', 'hp', 'ExternalCareerSite', 'https://jobs.hp.com/', { aliases: ['HP Indigo'] }),
  WD('motorola', 'Motorola Solutions', 'motorolasolutions.wd5', 'motorolasolutions', 'Careers', 'https://www.motorolasolutions.com/en_us/about/careers.html'),
  WD('philips', 'Philips', 'philips.wd3', 'philips', 'jobs-and-careers', 'https://www.careers.philips.com/'),
  WD('cadence', 'Cadence', 'cadence.wd1', 'cadence', 'External_Careers', 'https://www.cadence.com/en_US/home/company/careers.html', { techmap: 'Cadence Design Systems' }),
  WD('gm', 'General Motors', 'generalmotors.wd5', 'generalmotors', 'Careers_GM', 'https://search-careers.gm.com/en/'),
  WD('samsung', 'Samsung', 'sec.wd3', 'sec', 'Samsung_Careers', 'https://www.samsung.com/us/careers/', { techmap: 'Samsung Semiconductors', aliases: ['Samsung Electronics'] }),
  WD('micron', 'Micron', 'micron.wd1', 'micron', 'External', 'https://www.micron.com/careers'),
  WD('hpe', 'HPE', 'hpe.wd5', 'hpe', 'Jobsathpe', 'https://careers.hpe.com/', { aliases: ['Hewlett Packard Enterprise'] }),
  WD('lumentum', 'Lumentum', 'lumentum.wd5', 'lumentum', 'LITE', 'https://www.lumentum.com/en/company/careers'),
  WD('abbott', 'Abbott', 'abbott.wd5', 'abbott', 'abbottcareers', 'https://www.abbott.com/careers.html'),
  WD('stryker', 'Stryker', 'stryker.wd1', 'stryker', 'StrykerCareers', 'https://careers.stryker.com/'),
  WD('broadcom', 'Broadcom', 'broadcom.wd1', 'broadcom', 'External_Career', 'https://www.broadcom.com/company/careers'),
  { id: 'elbit', kind: 'elbit', company: 'Elbit Systems', techmap: 'Elbit Systems', aliases: ['Elbit', 'Elbit Security Systems', 'Elbit Systems - Rokar', 'Elbit Systems BMD and Land EW - Elisra', 'Elbit Systems C4I and Cyber', 'Elisra - A member of Elbit Systems', 'Elisra'], site: 'https://elbitsystemscareer.com/jobs' },
  { id: 'google', kind: 'google', company: 'Google', techmap: 'Google', site: 'https://www.google.com/about/careers/applications/jobs/results/?location=Israel' },
  { id: 'amazon', kind: 'amazon', company: 'Amazon', techmap: 'Amazon', aliases: ['Annapurna Labs', 'Amazon Web Services (AWS)', 'Amazon Web Services', 'AWS'], site: 'https://www.amazon.jobs/en/locations/israel' },
  { id: 'microsoft', kind: 'eightfold', company: 'Microsoft', techmap: 'Microsoft', origin: 'https://apply.careers.microsoft.com', domain: 'microsoft.com', site: 'https://careers.microsoft.com/' },
  { id: 'mobileye', kind: 'lever', company: 'Mobileye', techmap: 'Mobileye', board: 'mobileye', eu: true, site: 'https://careers.mobileye.com/' },
  { id: 'renesas', kind: 'smartrecruiters', company: 'Renesas', techmap: 'Renesas', companyId: 'RenesasElectronics', site: 'https://jobs.renesas.com/' },
  { id: 'apple', kind: 'apple', company: 'Apple', techmap: 'Apple', site: 'https://jobs.apple.com/en-il/search?location=israel-ISR' },
];
const STOP = new Set(['ltd', 'inc', 'israel', 'technologies', 'technology', 'systems', 'labs', 'semiconductor', 'semiconductors', 'group', 'corporation', 'corp', 'בעמ', 'ישראל']);
/** One spelling per company: lower case, no punctuation, no "Ltd", "Israel", "Systems"… */
export function normCompany(name) {
  const words = String(name || '').toLowerCase().replace(/["'`׳״.]/g, '').split(/[^a-z0-9֐-׿]+/).filter(Boolean);
  const kept = words.filter((w) => !STOP.has(w));
  return (kept.length ? kept : words).join('');
}

const TECHMAP_LOGOS = 'https://raw.githubusercontent.com/mluggy/techmap/main/logos';
let byNorm = null;
function techmapCompany(name) {
  if (COMPANIES[name]) return COMPANIES[name];
  byNorm ||= new Map(Object.entries(COMPANIES).map(([n, v]) => [normCompany(n), v]));
  return byNorm.get(normCompany(name)) || null;
}

/** The logo and careers page to show for a company. `source` is the source the job came from, when it is one of HAND. */
export function companyInfo(name, source) {
  const own = source && HAND_LOGOS.includes(source.id) ? `/logos/${source.id}.webp` : null;
  if (source?.site && normCompany(name) === normCompany(source.company)) return { logo: own, site: source.site };
  const t = techmapCompany(name);
  if (t) return { logo: t[0] ? `${TECHMAP_LOGOS}/${encodeURIComponent(t[0])}` : own, site: t[1] || source?.site || null };
  return { logo: own, site: source?.site || null };
}

/** Every source: the hand-listed employers, then techmap, then the generated ones (the first to wait when a scan runs out of time). */
export function allSources() {
  const taken = new Set(HAND.flatMap((s) => [s.company, s.techmap, ...(s.aliases || [])]).filter(Boolean).map(normCompany));
  const generated = [];
  for (const [name, [, , comeetId, greenhouseId, leverId]] of Object.entries(COMPANIES)) {
    const n = normCompany(name);
    if (taken.has(n) || !(comeetId || greenhouseId || leverId)) continue;
    taken.add(n);
    if (comeetId) generated.push({ id: `comeet:${comeetId}`, kind: 'comeet', company: name, path: comeetId, generated: true });
    else if (greenhouseId) generated.push({ id: `greenhouse:${greenhouseId}`, kind: 'greenhouse', company: name, board: greenhouseId, generated: true });
    else generated.push({ id: `lever:${leverId}`, kind: 'lever', company: name, board: leverId, generated: true });
  }
  return [...HAND, { id: 'techmap', kind: 'techmap', company: null }, ...generated];
}
