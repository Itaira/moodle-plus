// Homework that is not handed in (מטלות בית לא להגשה), found in the course materials (docs/practice.md, owner
// 2026-12-04: "they're usually published inside the course material"). Moodle has no assignment for these, so they
// never reach the homework tab as tasks; lecturers put them up as files instead. What the real courses look like
// (2026-12-04, everyone's materials read):
//   * a section "תרגילי בית עם פתרונות - לא להגשה" with "מטלה 1", "פתרון 1", "מטלה 2", …
//   * "Problem Set 01" next to "Tutorial1" and "Solution1" in a weekly "תרגול 1" section
//   * a weekly folder holding "קובץ תרגילים 2- ללא פתרונות.pdf" and "קובץ תרגילים 2- כולל פתרונות.pdf"
//   * "תרגיל בית רשות …" as a file
// and what is not homework: solutions, booklets (חוברת), instructions and lists, tutorials (תרגול), and anything that
// belongs to an assignment Moodle already has (its solution, "המחשה אינטראקטיבית לתרגיל בית 02").
//
// practiceItems(contents) → [{ id, courseId, title, section, url, file, publishedAt, solution }] newest first.
// `id` is stable ("prac-<module id>" or "prac-<module id>-<n>" for a file in a folder), so "done" is kept in
// user.taskOverrides like any task's.

const HW = /תרגיל(?:י)?\s*(?:ה)?בית|תרגילים\s*נוספים|תרגיל\s*נוסף|ש["״'׳]ב\b|שיעורי\s*בית|מטל(?:ה|ות|ת)\b|מטלה\s*\d|גיליון|גליון|problem\s*sets?|homework|\bhw\s*-?\d|exercise\s*(?:sheet|set|\d)|קובץ\s*תרגילים|תרגילים\s*לבית/i;
const HW_SECTION = /תרגילי\s*(?:ה)?בית|שיעורי\s*בית|homework|problem\s*sets?|מטלות|תרגילים\s*(?:ו?דוגמאות\s*)?נוספים|תרגילים\s*שבועיים|exercises/i;
// "פתרון" as its own word ("פתרון 1", "גליון 1 - פתרון", "כולל פתרונות"), not inside one ("שיטות לפתרון מעגלים").
const SOL = /(?:^|[\s\-–_(])(?:פתרון|פתרונות)(?=$|[\s\-–_).\d])|solution|\bsols?\b|_sol\b|תשובות/i;
const FOR_SUBMISSION = /(?<!לא\s?)להגשה/; // "גליון 1 להגשה": handed in, so Moodle has it as an assignment
const WITHOUT_SOL = /(?:ללא|בלי|without)\s*(?:ה)?(?:פתרונות|פתרון|solutions?)/gi;
const NOISE = /הנחיות|הוראות|נהלי|רשימת|חלוקה|מצגת|חוברת|נוסחאות|סילבוס|ציונים|המחשה|הדגמה|דוגמ|נספח|זוגות|booklet|instructions|syllabus/i;
const KINDS = new Set(['resource', 'folder', 'url', 'page']); // assignments, quizzes, forums… are tasks or talk, not this
const ASSIGNISH = new Set(['assign', 'quiz', 'workshop']);

const isSolution = (text) => SOL.test(String(text || '').replace(WITHOUT_SOL, ''));
/** The sheet's number ("Problem Set 03" → 3, "מטלה 1" → 1), for pairing it with its solution. */
const numOf = (text) => { const m = /(\d{1,3})(?!\d)/.exec(String(text || '').replace(/20\d\d|\d+\.\d+/g, ' ')); return m ? Number(m[1]) : null; };
const stripExt = (name) => String(name || '').replace(/\.[a-z0-9]{2,5}$/i, '');
/** A file's name as a title: no extension, no "- ללא פתרונות". */
const fileTitle = (name) => stripExt(name).replace(WITHOUT_SOL, '').replace(/[\s\-–_]+$/, '').replace(/\s{2,}/g, ' ').trim();
const fileOut = (f) => (f ? { filename: f.filename, fileurl: f.fileurl, mimetype: f.mimetype || '', external: !!f.external } : null);
const newest = (files) => Math.max(0, ...(files || []).map((f) => f.timemodified || 0));

/** One course's homework sheets. */
export function practiceInCourse(courseId, sections = []) {
  const items = [];
  const solutions = [];
  // Numbers of homework Moodle already collects as assignments: their extras ("המחשה … לתרגיל בית 02") are not new work.
  const assigned = new Set();
  for (const sec of sections) for (const m of sec.modules || []) if (ASSIGNISH.has(m.modname) && HW.test(m.name)) { const n = numOf(m.name); if (n != null) assigned.add(n); }

  for (const sec of sections) {
    const hwSection = HW_SECTION.test(sec.name || '');
    // A section with an assignment in it ("תרגיל בית 1": the sheet, its forum and its submission) is that assignment's.
    const ofAssignment = (sec.modules || []).some((m) => ASSIGNISH.has(m.modname));
    for (const m of sec.modules || []) {
      if (!KINDS.has(m.modname)) continue;
      const name = m.name || '';
      if (m.modname === 'folder' && (m.files || []).length) {
        // Each file of a folder on its own: a week's folder holds the sheet and its solution side by side.
        (m.files || []).forEach((f, i) => {
          const t = fileTitle(f.filename);
          const entry = { id: `prac-${m.id}-${i}`, courseId: Number(courseId), title: t, section: sec.name || '', folder: name, url: m.url || null, file: fileOut(f), publishedAt: f.timemodified || 0, n: numOf(t) ?? numOf(name), group: m.id, hwSection };
          if (isSolution(f.filename)) { solutions.push(entry); return; }
          if (NOISE.test(f.filename) || ofAssignment || FOR_SUBMISSION.test(f.filename)) return;
          if (HW.test(f.filename) || ((hwSection || HW.test(name)) && !NOISE.test(name))) items.push(entry);
        });
        continue;
      }
      const file = (m.files || []).find((f) => !/^index\.html?$/i.test(f.filename)) || null;
      const entry = { id: `prac-${m.id}`, courseId: Number(courseId), title: name, section: sec.name || '', folder: null, url: m.url || null, file: fileOut(file), publishedAt: newest(m.files), n: numOf(name), group: sec.id, hwSection };
      if (isSolution(name)) { solutions.push(entry); continue; }
      if (NOISE.test(name) || ofAssignment || FOR_SUBMISSION.test(name)) continue;
      const named = HW.test(name) || (file && HW.test(file.filename) && !isSolution(file.filename));
      // In a homework section, a numbered item is a sheet even without the word ("מטלה 1", "Set 2"); a lecture is not.
      const inHwSection = hwSection && entry.n != null && !/הרצאה|lecture|תרגול|tutorial|recitation|slides|שקפים/i.test(name);
      if (!named && !inHwSection) continue;
      if (/תרגיל(?:י)?\s*(?:ה)?בית/.test(name) && entry.n != null && assigned.has(entry.n)) continue; // part of a Moodle assignment
      items.push(entry);
    }
  }
  // Its solution: the same number in the same folder or section, else one elsewhere in the course that starts with the
  // same word ("Problem Set 03" ↔ "Problem Set Solution 03", not "גליון 2" ↔ "תרגילים נוספים 2 - פתרון").
  const first = (t) => String(t).trim().split(/[\s\-–_:]+/)[0];
  for (const it of items) {
    const same = solutions.filter((s) => s.n != null && s.n === it.n);
    const sol = same.find((s) => s.group === it.group) || same.find((s) => first(s.title) === first(it.title)) || null;
    it.solution = sol ? { title: sol.title, url: sol.url, file: sol.file } : null;
  }
  // The same sheet put up twice (the lecturer's weekly section and a TA's folder): "קובץ תרגילים 4" and
  // "קובץ תרגילים 4 - מ"מ בדיד (ללא פתרונות)" are one. Kept: the homework section's, else the newest.
  const family = (t) => String(t).split(/\s[-–]\s|\(|:|\d/)[0].replace(/[^\p{L}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  const kept = new Map();
  for (const it of items) {
    const k = it.n == null ? it.id : `${family(it.title)}|${it.n}`;
    const have = kept.get(k);
    if (!have || (it.hwSection && !have.hwSection) || (it.hwSection === have.hwSection && it.publishedAt > have.publishedAt)) kept.set(k, it);
  }
  return [...kept.values()].map(({ n, group, hwSection, ...x }) => x);
}

/** Every course's homework sheets, newest first (then by number). `hidden`: course ids the person hid. */
export function practiceItems(contents = {}, hidden = new Set()) {
  const out = [];
  for (const [cid, sections] of Object.entries(contents || {})) {
    if (hidden.has(Number(cid)) || hidden.has(String(cid))) continue;
    out.push(...practiceInCourse(cid, Array.isArray(sections) ? sections : []));
  }
  return out.sort((a, b) => (b.publishedAt - a.publishedAt) || a.title.localeCompare(b.title, 'he', { numeric: true }));
}
