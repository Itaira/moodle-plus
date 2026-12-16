// What a job is, decided from its text alone (docs/jobs.md). Pure functions, no network:
//   inIsrael(location)  is it in Israel, which town, which part of the country
//   isEE(job)           would an electrical engineer apply to it
//   fieldsOf(job)       chips, analog, RF, power… (one or more, the main one first)
//   levelOf(job)        student, junior, mid, senior, manager
// The rules are keyword tables. They were tuned on real listings; every title that was once judged wrong is a row in
// test/jobs-classify.test.js. Change a rule there first.

/** The fields, in the order the screen shows them. */
export const FIELDS = [
  ['chips', 'שבבים'], ['verif', 'אימות'], ['analog', 'אנלוגי'], ['rf', 'RF ואנטנות'], ['power', 'הספק ומתח גבוה'],
  ['embedded', 'Embedded'], ['board', 'לוחות וחומרה'], ['fpga', 'FPGA'], ['dsp', 'DSP ואלגוריתמים'], ['comm', 'תקשורת'],
  ['optics', 'אופטיקה'], ['arch', 'ארכיטקטורה ומחשבים'], ['device', 'התקנים ותהליך'], ['systems', 'מערכת ובקרה'],
  ['software', 'תוכנה'], ['other', 'אחר'],
];
export const LEVELS = [['student', 'סטודנט / התמחות'], ['junior', "ג'וניור"], ['mid', 'מנוסה'], ['senior', 'בכיר'], ['manager', 'ניהול']];
export const AREAS = [['north', 'צפון'], ['haifa', 'חיפה והסביבה'], ['sharon', 'השרון'], ['center', 'מרכז'], ['jerusalem', 'ירושלים'], ['south', 'דרום'], ['other', 'ישראל']];

// ---- Israel ----
// [area, Hebrew name (shown), other Hebrew spellings, English pattern]. English is matched on a lower-cased string with
// apostrophes removed and hyphens turned into spaces, so "Be'er-Sheva" and "Beer Sheva" are the same.
const C = (area, he, en, alt = []) => ({ area, he, alt: [he, ...alt], en: new RegExp(`(?<![a-z])(?:${en})(?![a-z])`) });
const CITIES = [
  C('center', 'תל אביב', 'tel aviv|tlv', ['תל-אביב', 'ת"א']), C('center', 'פתח תקווה', 'peta(?:h|ch) ti(?:k|q)(?:va|wa)h?', ['פתח תקוה', 'פ"ת']),
  C('center', 'רמת גן', 'ramat gan', ['רמת-גן']), C('center', 'גבעתיים', 'giv\\s?atayim'), C('center', 'בני ברק', 'bnei brak|bene beraq'),
  C('center', 'חולון', 'holon'), C('center', 'בת ים', 'bat yam'), C('center', 'ראשון לציון', 'rishon le\\s?(?:z|ts|tz)ion', ['ראשל"צ']),
  C('center', 'רחובות', 'rehovot|rechovot'), C('center', 'נס ציונה', 'ness? (?:z|ts|tz)ion[ae]h?'), C('center', 'יבנה', 'yavneh?'),
  C('center', 'לוד', 'lod'), C('center', 'רמלה', 'ramla'), C('center', 'קריית שדה התעופה', 'airport city', ['איירפורט סיטי']),
  C('center', 'ראש העין', 'rosh ha\\s?ayin'), C('center', 'אור יהודה', 'or yehuda'), C('center', 'יהוד', 'yehud'),
  C('center', 'קריית אונו', 'k?iryat ono', ['קרית אונו']), C('center', 'מודיעין', 'modi\\s?in'), C('center', 'שוהם', 'shoham'),
  C('center', 'גבעת שמואל', 'givat shmuel'), C('center', 'כפר קאסם', 'kfar (?:q|k)as[ei]m'), C('center', 'אזור', 'azor'),
  C('center', 'בני עי"ש', 'bnei ayish'), C('center', 'גדרה', 'gedera'), C('center', 'אלעד', 'elad'),
  C('sharon', 'רעננה', 'ra\\s?anana'), C('sharon', 'כפר סבא', 'ke?far sab?v?a', ['כפ"ס']), C('sharon', 'הרצליה', 'her(?:z|tz)l[iy]+a'),
  C('sharon', 'הוד השרון', 'hod ha\\s?sharon'), C('sharon', 'נתניה', 'netanya|natanya'), C('sharon', 'רמת השרון', 'ramat ha\\s?sharon'),
  C('sharon', 'קדימה', 'kadima'), C('sharon', 'אבן יהודה', 'even yehuda'), C('sharon', 'יקום', 'yakum'), C('sharon', 'שפיים', 'shefayim'),
  C('sharon', 'צור יגאל', 'tzur yigal'), C('sharon', 'כפר נטר', 'kfar netter'), C('sharon', 'בני ציון', 'bnei (?:z|ts)ion'),
  C('sharon', 'תל מונד', 'tel mond'), C('sharon', 'גליל ים', 'glil yam'),
  C('haifa', 'חיפה', 'haifa|matam', ['מת"ם']), C('haifa', 'קיסריה', 'caesarea|cesarea|qesarya'), C('haifa', 'טירת כרמל', 'tirat (?:ha\\s?)?carmel'),
  C('haifa', 'נשר', 'nesher'), C('haifa', 'קריית ביאליק', 'k?iryat bialik', ['קרית ביאליק']), C('haifa', 'קריית אתא', 'k?iryat ata', ['קרית אתא']),
  C('haifa', 'קריית מוצקין', 'k?iryat mo(?:tz|z)kin'), C('haifa', 'זכרון יעקב', 'zi(?:k|ch)h?ron ya\\s?akov'), C('haifa', 'חדרה', 'hadera'),
  C('haifa', 'בנימינה', 'binyamina'), C('haifa', 'אור עקיבא', 'or akiva'), C('haifa', 'יגור', 'yagur'), C('haifa', 'פרדס חנה', 'pardes hanna'),
  C('north', 'יקנעם', 'yokne\\s?am|yoqne\\s?am|jokneam', ['יוקנעם']), C('north', 'מגדל העמק', 'migdal ha\\s?emek'), C('north', 'כרמיאל', 'karmiel|carmiel'),
  C('north', 'נצרת', 'nazareth|nof hagalil', ['נוף הגליל']), C('north', 'עפולה', 'afula'), C('north', 'תפן', 'tefen'),
  C('north', 'תל חי', 'tel hai'), C('north', 'קריית שמונה', 'k?iryat shmona', ['קרית שמונה']), C('north', 'משגב', 'misgav'),
  C('north', 'עכו', 'akko|acre'), C('north', 'נהריה', 'nahariy?a'), C('north', 'טבריה', 'tiberias'), C('north', 'קצרין', 'katzrin'),
  C('north', 'בית העמק', 'beit ha\\s?emek'), C('north', 'מעלות', 'ma\\s?alot'), C('north', 'בר לב', 'bar lev'), C('north', 'צפת', 'safed|tzfat'),
  C('north', 'רמת ישי', 'ramat yishai'), C('north', 'שלומי', 'shlomi'), C('north', 'ציפורית', 'tziporit|zipporit'),
  C('jerusalem', 'ירושלים', 'jerusalem|har hot?zvim', ['הר חוצבים']), C('jerusalem', 'בית שמש', 'beit shemesh'), C('jerusalem', 'מבשרת ציון', 'mevaseret'),
  C('south', 'באר שבע', 'beer sheva|beersheba|beer sheba', ['ב"ש']), C('south', 'קריית גת', 'k?iryat gat|qiryat gat', ['קרית גת']),
  C('south', 'אשדוד', 'ashdod'), C('south', 'אשקלון', 'ashkelon'), C('south', 'עומר', 'omer'), C('south', 'דימונה', 'dimona'),
  C('south', 'אילת', 'eilat'), C('south', 'ערד', 'arad'), C('south', 'שדרות', 'sderot'), C('south', 'אופקים', 'ofakim'),
  C('south', 'קריית מלאכי', 'k?iryat mala(?:kh|ch)i', ['קרית מלאכי']), C('south', 'ירוחם', 'yeruham'), C('south', 'נתיבות', 'netivot'),
];
const HEB = /[֐-׿]/;
const norm = (s) => String(s || '').replace(/([a-z])ISR\b/g, '$1 ISR').replace(/['’`׳]/g, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Is this location in Israel? `city` is the town in Hebrew when we know it, `area` a key of AREAS. */
export function inIsrael(location) {
  const raw = norm(location);
  if (!raw) return { ok: false, city: '', area: 'other' };
  const low = raw.toLowerCase();
  let best = null;
  for (const c of CITIES) {
    let at = low.search(c.en);
    if (at < 0) { const hit = c.alt.map((h) => raw.indexOf(h.replace(/['’`׳]/g, ''))).filter((i) => i >= 0); at = hit.length ? Math.min(...hit) : -1; }
    if (at >= 0 && (!best || at < best.at)) best = { at, c };
  }
  if (best) return { ok: true, city: best.c.he, area: best.c.area };
  if (/(?<![a-z])israel(?![a-z])/.test(low) || /\bISR\b/.test(raw) || raw.includes('ישראל')) return { ok: true, city: '', area: 'other' };
  // A place written in Hebrew that we do not know is still a place in Israel (a kibbutz, an industrial park).
  if (HEB.test(raw)) return { ok: true, city: raw, area: 'other' };
  return { ok: false, city: '', area: 'other' };
}

// ---- fields ----
// The order here is which field wins as the MAIN one: the narrower trade first, so "Analog Layout Engineer" is analog
// and "Wireless Communication Systems Engineer" is communication. It is not the order the screen shows (FIELDS).
const W = (words, heb = '') => new RegExp(`(?<![a-z0-9])(?:${words})(?![a-z0-9])${heb ? `|${heb}` : ''}`, 'i');
const RULES = [
  ['analog', W('analog|analogue|mixed[- ]signal|ams|serdes|plls?|adcs?|dacs?|ldos?|data converters?|transceiver design', 'אנלוגי')],
  ['rf', W('rf|rfic|mmic|microwave|mmwave|mm-wave|antennas?|radar|radio[- ]frequency|emc|emi', 'אנטנ|מיקרוגל|מכ"ם|רדאר')],
  // "Power" as a trade of its own: converters, high voltage, the grid. ("SoC Power Engineer" is chip work: see the weaker rule below.)
  ['power', W('power electronics|power suppl(?:y|ies)|high[- ]voltage|medium[- ]voltage|low[- ]voltage|power (?:conversion|converters?|stage|systems?|delivery)|inverters?|dc[-/ ]dc|ac[-/ ]dc|battery|batteries|bms|motor (?:drives?|control)|electrical power|switchgear|substations?|power grid|grid|energy storage|pv|solar|chargers?|smps|electrician', 'מתח גבוה|מתח נמוך|הספק(?!ות|ה)|חשמל')],
  ['fpga', W('fpga|vhdl|verilog|systemverilog')],
  ['verif', W('verification|validation|dv|uvm|formal|emulation|post[- ]silicon|pre[- ]silicon|bring[- ]?up|test engineer|characterization', 'אימות|ולידציה|וריפיקציה')],
  ['optics', W('optics?|optical|electro[- ]?optics?|electro[- ]?optical|photonics?|lasers?|lidar|infrared', 'אופטיק|לייזר|פוטוני')],
  ['dsp', W('dsp|signal processing|algorithms?|algorithmic|image processing|computer vision|audio|speech|isp|sensor fusion', 'אלגוריתמ|עיבוד אות')],
  ['embedded', W('embedded|firmware|fw|bsp|rtos|(?:device|kernel|linux|gpu|firmware|software|sw|hardware) drivers?|drivers? (?:developer|development|engineer\\w*)|low[- ]level|bare[- ]metal|kernel|bootloader|microcontrollers?|mcu|real[- ]?time', 'אמבדד|קושחה|זמן אמת')],
  ['board', W('board|boards|pcb|hardware|hw|signal integrity|power integrity|si/pi|schematics?|electronics?|electrical engineer|electrical design|electronic design|harness|electro[- ]?mechanical', 'חומרה|אלקטרוניקה|כרטיסים')],
  ['chips', W('asic|vlsi|rtl|soc|chips?|silicon|physical design|logic design|digital design|ic design|circuit design\\w*|custom circuits?|dft|design[- ]for[- ]test|sta|timing|(?:logic|rtl|physical|high[- ]level) synthesis|synthesis (?:engineer\\w*|flow)|place (?:and|&) route|back[- ]?end design|cad|eda|standard cells?|memory design|layout|tape[- ]?out|semiconductors?', "שבב|צ'יפ")],
  ['power', W('power (?:design|management|engineer|engineering)|pmic|low[- ]power')],
  ['arch', W('cpu|gpu|processors?|micro[- ]?architecture|computer architecture|architecture (?:engineer|modeling)|performance (?:modeling|modelling|architects?)|(?:cpu|gpu|soc|silicon|chip|system) performance|(?:hardware|silicon|soc|chip|asic|platform|systems?|memory|power|rf|dsp|cpu|gpu) architects?', 'מהנדס\\S* מחשבים|הנדסת מחשבים')],
  ['comm', W('communications? (?:systems?|engineer\\w*|algorithms?|protocols?|hardware)|(?:wireless|optical|digital|satellite|data|rf|layer) communications?|wireless|5g|lte|wi-?fi|bluetooth|modem|phy|ethernet|telecom|satellite|software[- ]defined radio|sdr (?:engineer\\w*|developer|systems?)|networking', 'תקשורת')],
  ['device', W('process (?:engineer|engineering|integration|development)|device (?:engineer|engineering|physics|modeling)|fab|yield (?:engineer\\w*|enhancement|improvement)|metrology|lithography|etch|thin films?|packaging engineer|package design|failure analysis|(?<!site )reliability|wafers?|clean ?room|tcad|(?<!technical )product engineer|ate', 'תהליך|התקנים|התקני ')],
  ['systems', W('systems? (?:engineer|engineering|design|integration)|controls? (?:engineer|engineering|systems?|algorithms?)|integration engineer|field application|(?<!cloud |software |web |saas )applications? engineer|fae|robotics|mechatronics|servo|motion control|avionics|instrumentation|test engineer', 'מהנדס\\S* מערכ|הנדסת מערכ|בקרה|אינטגרציה')],
  ['software', W('software|sw|developer|programmer|backend|back[- ]end|frontend|front[- ]end|full[- ]?stack|devops|sre|data (?:engineer|scientist)|machine learning|deep learning|ml|ai|cloud|web|mobile|ios|android|python|java|qa|automation|cyber|security researcher', 'תוכנה|מפתח')],
];
// A degree line ("B.Sc. in Electrical Engineering") says who may apply, not what the work is.
const DEGREE = /electrical\s+(?:and|&|\/|or)\s+(?:computer|electronics?)\s+engineering|electrical(?:\s+or\s+computer)?\s+engineering|electronics?\s+engineering|הנדסת\s+חשמל|הנדסת\s+אלקטרוניקה|\bB\.?Sc\.?\s+in\s+EE\b|\bEE\s*(?:\/|or)\s*(?:CS|CE)\b|\b(?:CS|CE)\s*(?:\/|or)\s*EE\b|\b[BM]SEE\b|\bEE\s+degree\b/i;
const DEGREE_ALL = new RegExp(DEGREE.source, 'gi');
// Other professions. A title that names one is out even when it mentions hardware ("Sales Engineer, RF products").
const NOT_OURS = W('analysts?|soc (?:team|manager)|security operations|board (?:member|of directors|director)|truck|forklift|chemist|site reliability|sre|product (?:manager|management|owner|lead(?:er)?|marketing)|program manager|project manager|pbm|sales|pre[- ]?sales|account (?:executive|manager|director)|marketing|recruit\\w*|talent|sourcer|hr|hrbp|human resources|people (?:partner|operations)|legal|counsel|attorney|lawyer|paralegal|financ\\w*|accountant|accounting|bookkeep\\w*|payroll|treasury|(?:financial|finance|business|plant|credit|cost) controller|buyer|procurement|purchasing|administrator|administrative|assistant|office manager|customer success|business development|receptionist|warehouse|logistics|supply chain|facilit\\w*|ehs|nurse|physician|clinical|technical writer|operator|assembler|production worker|help ?desk|it (?:support|manager|specialist|engineer)',
  'מכירות|שיווק|תמחיר|תקציב|גיוס|משאבי אנוש|כספים|(?<![\u0590-\u05ff])חשב\\S*|רכש|קניינ|מנהל\\S* משרד|אדמיניסטר|לוגיסטיקה|מחסנ|עו"ד|משפט|שירות לקוחות|מפעיל|עובד\\S* ייצור|מזכיר|הנהלת חשבונות');
const MECHANICAL = W('mechanical', 'מכונות');
const ELECTRO_MECH = /electro[- ]?mechanic/i;
// An electrician is a licensed trade, not an engineering opening ("Licensed Engineer Electrician" still is one).
const ELECTRICIAN = W('electricians?', 'חשמלאי');
const ENGINEER = W('engineer\\w*', 'מהנדס');
// The degree rule only widens titles that are engineering work to begin with.
const ENGINEERING = W('engineer\\w*|developer|architect|scientist|research\\w*|algorithm\\w*|programmer|student|intern|designer|technologist|technician|physicist|devops|sre', 'מהנדס|מפתח|סטודנט|אלגוריתמ|ארכיטקט|הנדסאי|חוקר|מתכנת|טכנאי|פיזיק');

const titleFields = (title) => [...new Set(RULES.filter(([, re]) => re.test(title)).map(([k]) => k))];
const otherProfession = (title) => NOT_OURS.test(title) || (MECHANICAL.test(title) && !ELECTRO_MECH.test(title)) || (ELECTRICIAN.test(title) && !ENGINEER.test(title));

/** Would an electrical engineer apply? By the title, or by a description that asks for an EE degree. */
export function isEE({ title, description }) {
  const t = String(title || '');
  if (!t || otherProfession(t)) return false;
  if (titleFields(t).some((k) => k !== 'software')) return true;
  return ENGINEERING.test(t) && DEGREE.test(String(description || ''));
}

/** The job's fields (keys of FIELDS), main one first. Never empty. */
export function fieldsOf({ title, description }) {
  const fromTitle = titleFields(String(title || ''));
  if (fromTitle.length) return fromTitle;
  const d = String(description || '');
  const body = d.slice(0, 1500).replace(DEGREE_ALL, ' ');
  const fromBody = [...new Set(RULES.filter(([k, re]) => k !== 'software' && re.test(body)).map(([k]) => k))].slice(0, 2);
  if (fromBody.length) return fromBody;
  return [DEGREE.test(d) ? 'software' : 'other'];
}

// ---- level ----
const LV = [
  ['student', W('student|students|intern|interns|internship|co-?op', 'סטודנט|התמחות|מתמח')],
  ['manager', W('manager|director|head of|vp|vice president|team lead(?:er)?|group lead(?:er)?|chief|cto', 'מנהל|ראש צוות|ראש קבוצה|ר"צ|רמ"ד|רא"ג')],
  ['senior', W('senior|sr|staff|principal|expert|lead|distinguished|fellow|architect|experienced', 'בכיר|מומחה')],
  ['junior', W('junior|jr|graduate|entry[- ]level|new grad|early career|associate', "ג'וניור|ללא ניסיון|בוגר")],
];
const SOURCE_LEVEL = { student: 'student', intern: 'student', manager: 'manager', executive: 'manager', junior: 'junior', senior: 'senior', 'entry-level': 'junior', 'entry level': 'junior' };

/** A key of LEVELS, from the title; when the title says nothing, from what the source called it. */
export function levelOf({ title, level }) {
  const t = String(title || '');
  for (const [k, re] of LV) if (re.test(t)) return k;
  return SOURCE_LEVEL[String(level || '').trim().toLowerCase()] || 'mid';
}
