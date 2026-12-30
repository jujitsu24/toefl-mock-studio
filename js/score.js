// Notation acoustique et prosodique. Fonctions pures, testables hors navigateur.
export const FR = 0.01; // pas d'analyse : 10 ms
const VOW = new Set(['AA','AE','AH','AO','AW','AY','EH','ER','EY','IH','IY','OW','OY','UH','UW']);
export const isVowel = p => VOW.has(p.replace(/\d/, ''));
const WEAK = new Set('a an the to of and or for from at as than that but in on is are was were be been am do does can could would should will have has had you your he him his her she it its we us our them they their there some i if so with by'.split(' '));
// Réalisations acceptées comme correctes (accents US, GB, AU, formes réduites)
const EQ = { AA:['AO','AH'], AO:['AA','OW'], T:['D'], D:['T'], AH:['IH','UH','EH','AA'], IH:['AH','IY'], IY:['IH'], ER:['AH','R'], UH:['AH','UW'], UW:['UH'], Z:['S'], S:['Z'], HH:[], AE:['EH'], EH:['AH','IH'], OW:['AO','AH'], EY:['EH'], R:['ER'], N:['NG'], ZH:['JH','SH'], JH:['CH'], CH:['JH'] };
// Pour les voyelles accentuées des mots pleins, on est plus strict : IH/IY et T/D portent un contraste de sens
const STRICT = { IH:['AH'], IY:[], AE:[], AH:['UH','AA'], EH:[], OW:['AO'], EY:[], UW:[], UH:['AH'] };

export function normalizeWave(x) {
  let m = 0; for (const v of x) m += v; m /= x.length;
  let s = 0; for (const v of x) s += (v - m) * (v - m);
  s = Math.sqrt(s / x.length + 1e-7);
  const o = new Float32Array(x.length); for (let i = 0; i < x.length; i++) o[i] = (x[i] - m) / s; return o;
}
export function softmax(l, F, V) {
  const o = new Float32Array(F * V);
  for (let f = 0; f < F; f++) { const b = f * V; let mx = -Infinity; for (let c = 0; c < V; c++) if (l[b + c] > mx) mx = l[b + c];
    let s = 0; for (let c = 0; c < V; c++) s += (o[b + c] = Math.exp(l[b + c] - mx)); for (let c = 0; c < V; c++) o[b + c] /= s; }
  return o;
}
/* words : [{w, ph:['HH','AH0',...]}]. Alignement de Viterbi avec silence facultatif entre les mots. */
export function alignPhones(P, F, V, words, vocab) {
  const SIL = vocab['[SIL]'], st = [];
  st.push({ id: SIL, sil: 1 });
  words.forEach((w, wi) => { w.ph.forEach((p, pi) => st.push({ id: vocab[p.replace(/\d/, '')], w: wi, p: pi })); st.push({ id: SIL, sil: 1 }); });
  const S = st.length; if (F < S) return null;
  let prev = new Float64Array(S).fill(-1e30), cur = new Float64Array(S); const back = new Uint8Array(F * S);
  const lp = (f, s) => Math.log(P[f * V + st[s].id] + 1e-4);
  prev[0] = lp(0, 0); prev[1] = lp(0, 1);
  for (let f = 1; f < F; f++) {
    for (let s = 0; s < S; s++) {
      let b = prev[s], a = 0;
      if (s > 0 && prev[s - 1] > b) { b = prev[s - 1]; a = 1; }
      if (s > 1 && st[s - 1].sil && prev[s - 2] > b) { b = prev[s - 2]; a = 2; }
      cur[s] = b + lp(f, s); back[f * S + s] = a;
    }
    [prev, cur] = [cur, prev];
  }
  let s = prev[S - 1] >= prev[S - 2] ? S - 1 : S - 2; const path = new Int32Array(F);
  for (let f = F - 1; f >= 0; f--) { path[f] = s; s -= back[f * S + s]; }
  const seg = st.map(x => ({ ...x, a: -1, b: -1 }));
  for (let f = 0; f < F; f++) { const g = seg[path[f]]; if (g.a < 0) g.a = f; g.b = f + 1; }
  return seg;
}
export function phoneScores(P, F, V, words, vocab) {
  const seg = alignPhones(P, F, V, words, vocab); if (!seg) return null;
  const inv = Object.entries(vocab).reduce((o, [k, v]) => (o[v] = k, o), {});
  const out = words.map(w => ({ w: w.w, ph: [], a: Infinity, b: 0 }));
  for (const g of seg) {
    if (g.sil || g.a < 0) continue;
    const word = words[g.w], full = word.ph[g.p], base = full.replace(/\d/, ''), weak = WEAK.has(word.w.toLowerCase());
    const unstressed = /0$/.test(full), strict = !weak && !unstressed && STRICT[base];
    const ok = [base, ...(strict || EQ[base] || [])];
    if (weak || unstressed) if (isVowel(base)) ok.push('AH', 'IH', 'UH', 'EH', 'ER');
    const next = word.ph[g.p + 1], last = !next;
    const optional = (base === 'R' && (last || !isVowel(next))) || (weak && base === 'HH') || (last && (base === 'T' || base === 'D')) || (weak && last);
    // tolérance de 1 trame de part et d'autre
    const a = Math.max(0, g.a - 1), b = Math.min(F, g.b + 1), avg = new Float32Array(V);
    let best = 0;
    for (let f = a; f < b; f++) { let s = 0; for (const o of new Set(ok)) s += P[f * V + vocab[o]]; if (s > best) best = s; for (let c = 0; c < V; c++) avg[c] += P[f * V + c]; }
    let tot = 0; for (const o of new Set(ok)) tot += avg[vocab[o]]; tot /= (b - a);
    let q = 0.5 * best + 0.5 * tot;
    if (optional) q = Math.max(q, 0.75);
    let alt = null, av = 0; for (let c = 1; c < 40; c++) if (!ok.includes(inv[c]) && avg[c] / (b - a) > av) { av = avg[c] / (b - a); alt = inv[c]; }
    const wd = out[g.w]; wd.a = Math.min(wd.a, g.a); wd.b = Math.max(wd.b, g.b);
    wd.ph.push({ p: full, q, a: g.a, b: g.b, alt: q < 0.45 && av > 0.3 ? alt : null });
  }
  for (const w of out) { w.weak = WEAK.has(w.w.toLowerCase()); const m = w.ph.reduce((s, x) => s + x.q, 0) / (w.ph.length || 1), mn = Math.min(...w.ph.map(x => x.q));
    w.s = Math.round(100 * Math.min(1, (0.75 * m + 0.25 * mn) * 1.08)); w.t0 = w.a * FR; w.t1 = w.b * FR; }
  const full = out.filter(w => !w.weak), use = full.length ? full : out;
  return { words: out, score: Math.round(use.reduce((s, w) => s + w.s, 0) / (use.length || 1)) };
}
/* F0 par autocorrélation normalisée, 16 kHz */
export function pitch(x, sr = 16000) {
  const hop = sr * FR | 0, W = 640, lo = sr / 400 | 0, hi = sr / 70 | 0, F = Math.max(0, Math.floor((x.length - W - hi) / hop)), f0 = new Float32Array(F), en = new Float32Array(F);
  let pk = 0;
  for (let f = 0; f < F; f++) { let e = 0; for (let i = 0; i < W; i++) { const v = x[f * hop + i]; e += v * v; } en[f] = Math.sqrt(e / W); if (en[f] > pk) pk = en[f]; }
  for (let f = 0; f < F; f++) {
    if (en[f] < pk * 0.06) continue; const o = f * hop; let bl = 0, bv = 0; const r = new Float32Array(hi + 2);
    let e0 = 0; for (let i = 0; i < W; i += 2) e0 += x[o + i] ** 2;
    for (let l = lo; l <= hi; l++) { let c = 0, e1 = 0; for (let i = 0; i < W; i += 2) { const v = x[o + i + l]; c += x[o + i] * v; e1 += v * v; } r[l] = c / Math.sqrt(e0 * e1 + 1e-9); if (r[l] > bv) { bv = r[l]; bl = l; } }
    if (bv < 0.55) continue;
    for (let l = lo + 1; l < bl; l++) if (r[l] > 0.88 * bv && r[l] >= r[l - 1] && r[l] >= r[l + 1]) { bl = l; break; }
    f0[f] = sr / bl;
  }
  // lissage médian
  const g = f0.slice(); for (let i = 2; i < F - 2; i++) if (f0[i]) { const v = [f0[i - 2], f0[i - 1], f0[i], f0[i + 1], f0[i + 2]].filter(Boolean).sort((a, b) => a - b); g[i] = v.length > 2 ? v[v.length >> 1] : 0; }
  return { f0: g, en };
}
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const st = (f, r) => 12 * Math.log2(f / r);
export function prosody(x, pr) {
  const { f0, en } = pitch(x), v = [...f0].filter(Boolean), dur = x.length / 16000, W = pr ? pr.words.filter(w => w.b > w.a) : [];
  const t0 = W.length ? W[0].t0 : 0, t1 = W.length ? W[W.length - 1].t1 : dur;
  const med = v.length ? q(v, .5) : 0, range = v.length > 20 ? st(q(v, .92), q(v, .08)) : 0;
  const pauses = []; for (let i = 1; i < W.length; i++) { const g = W[i].t0 - W[i - 1].t1; if (g > .3) pauses.push(+g.toFixed(2)); }
  const speech = Math.max(.3, t1 - t0), pt = pauses.reduce((a, b) => a + b, 0), long = pauses.filter(p => p > 1).length;
  const syl = W.reduce((s, w) => s + w.ph.filter(p => isVowel(p.p)).length, 0);
  // accent tonique : la voyelle accentuée doit ressortir (durée, énergie, hauteur)
  const stress = [];
  for (const w of W) { const vs = w.ph.filter(p => isVowel(p.p)); if (vs.length < 2 || w.weak) continue; const pi = vs.findIndex(p => /1$/.test(p.p)); if (pi < 0) continue;
    const m = vs.map(p => { let e = 0, f = 0, n = 0, k = 0; for (let i = p.a; i < p.b && i < en.length; i++) { e = Math.max(e, en[i]); k++; if (f0[i]) { f += f0[i]; n++; } } return { d: Math.log(p.b - p.a + 1), e: Math.log(e + 1e-4), f: n ? st(f / n, med || 100) : null }; });
    const pr = (a, b) => .8 * (a.d - b.d) + .9 * (a.e - b.e) + (a.f != null && b.f != null ? .12 * (a.f - b.f) : 0);
    let worst = 0, wi = -1; m.forEach((o, i) => { if (i === pi || /2$/.test(vs[i].p) ) return; const last = i === vs.length - 1; const z = pr(m[pi], o) + (last ? .35 : 0); if (z < worst) { worst = z; wi = i; } });
    w.stressOk = worst > -.75; stress.push({ w: w.w, ok: w.stressOk, exp: pi + 1, got: wi + 1, z: +worst.toFixed(2) }); }
  const sOk = stress.length ? Math.round(100 * stress.filter(s => s.ok).length / stress.length) : null;
  const intonation = Math.round(Math.max(0, Math.min(100, range <= 2 ? range * 15 : range <= 7 ? 30 + (range - 2) * 11 : 85 + (range - 7) * 5)));
  const wpm = Math.round(W.length / speech * 60), art = syl / Math.max(.3, speech - pt);
  let fl = 100; fl -= Math.max(0, 125 - wpm) * .7; fl -= Math.max(0, wpm - 200) * .4; fl -= long * 7; fl -= Math.max(0, pt / speech - .18) * 130;
  return { range: +range.toFixed(1), med: Math.round(med), intonation, wpm, art: +art.toFixed(1), pauses: pauses.length, long, pauseRatio: Math.round(100 * pt / speech), fluency: Math.round(Math.max(0, Math.min(100, fl))), stress, stressScore: sOk, speech: +speech.toFixed(1), onset: +t0.toFixed(2),
    curve: [...f0].map(f => f ? +st(f, med).toFixed(1) : null) };
}
/* Texte : comparaison mot à mot */
const NUMW = { zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,fifteen:15,twenty:20,thirty:30,forty:40,fifty:50,hundred:100 };
const C = { "i'm":'i am',"it's":'it is',"don't":'do not',"doesn't":'does not',"didn't":'did not',"can't":'can not',cannot:'can not',"won't":'will not',"you'll":'you will',"we'll":'we will',"i'll":'i will',"there's":'there is',"let's":'let us',"i'd":'i would',"you're":'you are',"we're":'we are',"they're":'they are',"that's":'that is',"what's":'what is',"isn't":'is not',"aren't":'are not',"you've":'you have',"i've":'i have',"we've":'we have',"haven't":'have not',"here's":'here is',"he's":'he is',"she's":'she is',"wasn't":'was not',"they'll":'they will', resume:'resume','résumé':'resume' };
export const normWords = s => s.toLowerCase().replace(/’/g, "'").replace(/é/g, 'e').replace(/(\d)(st|nd|rd|th)\b/g, '$1').replace(/%/g, ' percent').replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean).flatMap(w => (C[w] || w).split(' ')).map(w => NUMW[w] !== undefined ? String(NUMW[w]) : w.replace(/^'+|'+$/g, '')).filter(Boolean);
export function diff(a, b) {
  const n = a.length, m = b.length, D = [...Array(n + 1)].map(() => Array(m + 1).fill(0));
  for (let i = 0; i <= n; i++) D[i][0] = i; for (let j = 0; j <= m; j++) D[0][j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  const o = []; let i = n, j = m;
  while (i || j) { if (i && j && D[i][j] === D[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) { i--; j--; o.unshift({ o: a[i] === b[j] ? 'm' : 's', a: a[i], b: b[j] }); } else if (i && D[i][j] === D[i - 1][j] + 1) { i--; o.unshift({ o: 'd', a: a[i] }); } else { j--; o.unshift({ o: 'i', b: b[j] }); } }
  return o;
}
export function repeatScore(target, said, pron) {
  const a = normWords(target), b = normWords(said || ''); if (!b.length) return { s: 0, ops: a.map(w => ({ o: 'd', a: w })) };
  const ops = diff(a, b), k = c => ops.filter(x => x.o === c).length, m = k('m'), err = k('s') + k('d'), ins = k('i'), r = m / a.length; let s;
  if (!err && !ins) s = 5; else if (err <= 2 && ins <= 2 && r >= .7) s = 4; else if (r >= .45) s = 3; else if (r >= .2) s = 2; else s = 1;
  // la rubrique exige une réponse pleinement intelligible pour 5
  if (s === 5 && pron != null && pron < 55) s = 4;
  return { s, ops };
}
const FILL = /\b(um+|uh+|erm|er|hmm|you know|i mean)\b/gi;
export const CONN = /\b(because|however|for example|for instance|therefore|so|although|while|on the other hand|in addition|moreover|first|second|finally|as a result|that said|which means|since|whereas|overall|personally|in my opinion|that's why)\b/gi;
export function interviewLocal(text, r) {
  const n = normWords(text).length, con = new Set((text.match(CONN) || []).map(x => x.toLowerCase())).size, fil = (text.match(FILL) || []).length; if (n < 3) return { s: 0, n, con, fil };
  const len = Math.min(1, n / 95), fl = (r?.pros?.fluency ?? 60) / 100, pr = Math.min(1, (r?.pron?.score ?? 65) / 80), li = Math.min(1, con / 4);
  let s = Math.round(5 * (.42 * len + .28 * fl + .2 * pr + .1 * li)); if (n < 25) s = Math.min(s, 2); else if (n < 50) s = Math.min(s, 3);
  return { s: Math.max(1, Math.min(4, s)), n, con, fil };
}
export const TIPS = {
  TH: 'th sourd (think) : pointe de la langue entre les dents, souffle sans voix. Pas s, ni t, ni f.', DH: 'th sonore (this) : pointe de la langue entre les dents, avec la voix. Pas z, ni d.', HH: 'h : expire nettement avant la voyelle (house, how).', R: 'r anglais : langue recourbée, sans toucher le palais, lèvres arrondies. Pas de r de gorge.', ER: 'er (work, first) : voyelle longue, langue relevée, lèvres neutres.',
  IH: 'i court et relâché (ship) : à distinguer de ee (sheep).', IY: 'ee long et tendu (sheep) : étire le son.', AE: 'a ouvert (cat) : bouche grande ouverte, plus avancé que le a français.', AH: 'u court (cup) : son central et bref, ni o, ni eu.', NG: 'ng (sing) : son nasal unique, sans g prononcé à la fin.', AO: 'o ouvert (law).', OW: 'o diphtongué (go) : glisse de o vers ou.', EY: 'ay diphtongué (day) : glisse de é vers i.', UH: 'oo court (book), relâché.', UW: 'oo long (food), lèvres arrondies.', CH: 'ch anglais (church) : t + ch.', JH: 'j anglais (job) : d + j.', T: 't : explosion aspirée en début de mot.', P: 'p : explosion aspirée en début de mot.', K: 'k : explosion aspirée en début de mot.', D: 'd final à faire entendre (terminaison -ed).', S: 's final à faire entendre (pluriel, 3e personne).', Z: 'z : voix active (zoo, is).', L: 'l sombre en fin de syllabe (full).', V: 'v : garde la voix.', W: 'w : lèvres très arrondies (week).', EH: 'e ouvert (bed).', AW: 'ow (now) : glisse de a vers ou.', AY: 'i diphtongué (time) : glisse de a vers i.', AA: 'a long (father, hot en US).', N: 'n articulé, sans nasaliser la voyelle qui précède.', M: 'm articulé, lèvres fermées, sans nasaliser la voyelle qui précède.' };
export function weakSounds(list) {
  const m = {}; for (const r of list) for (const w of r?.words || []) if (!w.weak) for (const p of w.ph) { const k = p.p.replace(/\d/, ''); (m[k] ||= { p: k, n: 0, q: 0, bad: [] }); m[k].n++; m[k].q += p.q; if (p.q < .45) m[k].bad.push({ w: w.w, alt: p.alt }); }
  return Object.values(m).filter(x => x.bad.length).map(x => ({ ...x, q: x.q / x.n })).sort((a, b) => b.bad.length * (1 - b.q) - a.bad.length * (1 - a.q)).slice(0, 5);
}

// Listen and Repeat : si la phrase est reconnue pour l'essentiel, on évalue les mots attendus (sans ceux qui manquent)
export function heardTarget(target, said) {
  const ops = diff(normWords(target), normWords(said)), m = ops.filter(o => o.o === 'm').length, a = ops.filter(o => o.o !== 'i'); if (m / a.length < .6) return null;
  let i = 0; return target.split(/\s+/).filter(t => { const n = normWords(t).length, k = a.slice(i, i + n); i += n; return n && k.some(o => o.o !== 'd'); }).join(' ');
}
