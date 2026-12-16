// Checking an answer to a study question (docs/learn.md), the same rules as the friend's course sites: a number, an
// expression (1/sqrt(11), 2π/3, e^(iπ/4)), a complex number (3+4j, 0.1+0.7i), an angle in degrees (any turn), or a
// polar pair (magnitude ∠ angle). Parsed here, never evaluated as code.

const FN = ['sqrt', 'exp', 'ln', 'log', 'sinh', 'cosh', 'tanh', 'sin', 'cos', 'tan', 'arctan', 'atan', 'abs'];
const NAMES = [...FN, 'pi', 'e', 'i', 'j'].sort((a, b) => b.length - a.length);
const C = (re, im = 0) => [re, im];
const add = (a, b) => C(a[0] + b[0], a[1] + b[1]);
const sub = (a, b) => C(a[0] - b[0], a[1] - b[1]);
const mul = (a, b) => C(a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]);
const div = (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return d ? C((a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d) : C(NaN, NaN); };
const cexp = (a) => C(Math.exp(a[0]) * Math.cos(a[1]), Math.exp(a[0]) * Math.sin(a[1]));
const cln = (a) => C(Math.log(Math.hypot(a[0], a[1])), Math.atan2(a[1], a[0]));
function pow(a, b) {
  if (!b[1] && Number.isInteger(b[0]) && Math.abs(b[0]) <= 64) { let r = C(1); for (let k = 0; k < Math.abs(b[0]); k++) r = mul(r, a); return b[0] < 0 ? div(C(1), r) : r; }
  if (!a[0] && !a[1]) return C(0);
  if (!a[1] && !b[1] && a[0] > 0) return C(a[0] ** b[0]);
  return cexp(mul(b, cln(a)));
}
const APPLY = {
  sqrt: (a) => pow(a, C(0.5)), exp: cexp, ln: cln, log: cln, abs: (a) => C(Math.hypot(a[0], a[1])),
  sin: (a) => C(Math.sin(a[0]) * Math.cosh(a[1]), Math.cos(a[0]) * Math.sinh(a[1])),
  cos: (a) => C(Math.cos(a[0]) * Math.cosh(a[1]), -Math.sin(a[0]) * Math.sinh(a[1])),
  tan: (a) => div(APPLY.sin(a), APPLY.cos(a)),
  sinh: (a) => mul(C(0.5), sub(cexp(a), cexp(C(-a[0], -a[1])))),
  cosh: (a) => mul(C(0.5), add(cexp(a), cexp(C(-a[0], -a[1])))),
  tanh: (a) => div(APPLY.sinh(a), APPLY.cosh(a)),
  atan: (a) => C(Math.atan(a[0])), arctan: (a) => C(Math.atan(a[0])),
};

/** A typed answer → [re, im], or null when it cannot be read. */
export function evalAnswer(raw) {
  const s = String(raw ?? '').trim().toLowerCase()
    .replace(/\s+/g, '').replace(/,/g, '.').replace(/[×·⋅]/g, '*').replace(/[−–]/g, '-').replace(/π/g, 'pi').replace(/√/g, 'sqrt')
    .replace(/°/g, '').replace(/\*\*/g, '^').replace(/\\cdot|\\times/g, '*').replace(/\\pi/g, 'pi');
  if (!s || s.length > 200) return null;
  const T = [];
  for (let k = 0; k < s.length;) {
    const rest = s.slice(k);
    const num = /^(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/.exec(rest);
    if (num) { T.push({ t: 'n', v: parseFloat(num[0]) }); k += num[0].length; continue; }
    const name = NAMES.find((n) => rest.startsWith(n));
    if (name) { T.push({ t: 'id', v: name }); k += name.length; continue; }
    if ('+-*/^()'.includes(s[k])) { T.push({ t: s[k] }); k++; continue; }
    return null;
  }
  const U = []; // implicit products: 2pi, 3j, (1+i)(1-i), 2sqrt(3)
  for (const x of T) {
    const p = U.at(-1);
    const ends = p && (p.t === 'n' || p.t === ')' || (p.t === 'id' && !FN.includes(p.v)));
    const starts = x.t === 'n' || x.t === '(' || x.t === 'id';
    if (ends && starts) U.push({ t: '*' });
    U.push(x);
  }
  let pos = 0;
  const peek = () => U[pos]?.t;
  function expr() { let v = term(); while (peek() === '+' || peek() === '-') { const o = U[pos++].t; const w = term(); v = o === '+' ? add(v, w) : sub(v, w); } return v; }
  function term() { let v = unary(); while (peek() === '*' || peek() === '/') { const o = U[pos++].t; const w = unary(); v = o === '*' ? mul(v, w) : div(v, w); } return v; }
  function unary() { if (peek() === '-') { pos++; const v = unary(); return C(-v[0], -v[1]); } if (peek() === '+') { pos++; return unary(); } return power(); }
  function power() { const b = atom(); if (peek() === '^') { pos++; return pow(b, unary()); } return b; }
  function atom() {
    const x = U[pos++];
    if (!x) throw new Error('end');
    if (x.t === 'n') return C(x.v);
    if (x.t === '(') { const v = expr(); if (U[pos++]?.t !== ')') throw new Error(')'); return v; }
    if (x.t === 'id') {
      if (x.v === 'pi') return C(Math.PI);
      if (x.v === 'e') return C(Math.E);
      if (x.v === 'i' || x.v === 'j') return C(0, 1);
      return APPLY[x.v](power());
    }
    throw new Error('token');
  }
  try {
    const v = expr();
    if (pos !== U.length || !Number.isFinite(v[0]) || !Number.isFinite(v[1])) return null;
    return v;
  } catch { return null; }
}

const angOk = (x, a, t) => Math.abs((((x - a) % 360) + 540) % 360 - 180) <= t;
// The probability course allows half a percent where a question says 2% (its own rule, "tolOf").
const tolOf = (q, a, course) => { const r = Math.abs(a); return course === 'prob' && r > 0 && Math.abs(q.tol - 0.02 * r) <= 1e-9 + 1e-6 * r ? Math.max(0.005 * r, 0.001) : q.tol; };

/** { ok, why } for a numeric question. `angle` is the second field of a polar question. */
export function checkAnswer(q, raw, angle = '', course = '') {
  const z = evalAnswer(raw);
  if (!z) return { ok: false, why: 'unread' };
  const tol = Number(q.tol) || 1e-6;
  if (q.polar) {
    const w = evalAnswer(angle);
    if (!w) return { ok: false, why: 'unreadAngle' };
    return { ok: q.ans.some(([r, a]) => Math.abs(z[0] - r) <= tol && angOk(w[0], a, Number(q.atol) || 1)) };
  }
  if (q.cx) return { ok: q.ans.some((a) => (Array.isArray(a) ? Math.hypot(z[0] - a[0], z[1] - a[1]) : Math.hypot(z[0] - a, z[1])) <= tol) };
  if (Array.isArray(q.ans?.[0])) { // a phasor given as [magnitude, angle in degrees]; typed as a complex number
    return { ok: q.ans.some(([r, a]) => { const t = (a * Math.PI) / 180; return Math.hypot(z[0] - r * Math.cos(t), z[1] - r * Math.sin(t)) <= Math.max(tol, Math.abs(r) * 0.02); }) };
  }
  if (Math.abs(z[1]) > Math.max(tol, 1e-9)) return { ok: false, why: 'complex' };
  if (q.deg) return { ok: q.ans.some((a) => angOk(z[0], a, Math.max(tol, 0.5))) };
  return { ok: (q.ans || []).some((a) => Math.abs(z[0] - a) <= tolOf(q, a, course)) };
}
