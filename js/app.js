import { S, save, replace, getRec, delRec } from './store.js';
import * as A from './speech.js';
import { Exam, Quit, $, $$, esc, SEC, TASK, TIME, ctwBuild, digest, lrWin, wordCount } from './exam.js';
import { repeatScore, weakSounds, TIPS, isVowel } from './score.js';
import { prompt, parse, gemini } from './ai.js';

const app = $('#app'); let B, X = null; const pool = {};
const TABLE = [[95, 6], [88, 5.5], [80, 5], [72, 4.5], [63, 4], [53, 3.5], [43, 3], [33, 2.5], [23, 2], [13, 1.5], [0, 1]];
const COMP = { 6: 114, 5.5: 107, 5: 95, 4.5: 86, 4: 72, 3.5: 58, 3: 44, 2.5: 34, 2: 24, 1.5: 12, 1: 0 };
const fr = n => n == null ? '–' : String(n).replace('.', ','), cl = v => v == null ? '' : v >= 75 ? 'g' : v >= 55 ? 'm' : 'b';
const cefr = b => b >= 6 ? 'C2' : b >= 5 ? 'C1' : b >= 4 ? 'B2' : b >= 3 ? 'B1' : 'A2';
const date = d => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const toast = t => { $('.toast')?.remove(); const e = document.createElement('div'); e.className = 'toast'; e.setAttribute('role', 'status'); e.textContent = t; document.body.append(e); setTimeout(() => e.remove(), 4000); };
const keep = () => { if (!save()) toast('Stockage du navigateur plein : exporte tes résultats dans les réglages.'); };

/* ---------- Scores ---------- */
export function secScore(k, r) {
  if (!r) return null;
  if (k === 'R' || k === 'L') { const raw = r.items.reduce((a, x) => a + x.ok, 0), n = r.items.reduce((a, x) => a + x.n, 0); let b = band(100 * raw / n); if (!r.hard) b = Math.min(b, 4.5); return { b, raw, n }; }
  if (k === 'W') { const e = r.email.score, d = r.disc.score, bs = r.items.reduce((a, x) => a + x.ok, 0); if (e == null || d == null) return { b: null, raw: bs, n: 20, pend: 1 }; return { b: band((bs + e + d) * 5), raw: bs + e + d, n: 20 }; }
  const v = r.items.map(x => x.s); if (v.some(x => x == null)) return { b: null, raw: v.reduce((a, x) => a + (x || 0), 0), n: 55, pend: 1 }; const raw = v.reduce((a, x) => a + x, 0); return { b: band(100 * raw / 55), raw, n: 55, prov: r.items.some(x => x.by === 'local') };
}
const band = p => TABLE.find(([t]) => p >= t - 1e-9)[1];
export function overall(a) { const s = Object.keys(SEC).map(k => secScore(k, a.done[k])); if (s.some(x => !x || x.b == null)) return null; const sum = s.reduce((x, y) => x + y.b, 0); return { sum, o: Math.floor(sum / 4 * 2 + .5) / 2 }; }

/* ---------- Navigation ---------- */
const R = { '': home, mock: mockV, exam: examV, report: reportV, lab: labV, set: labSet, writing: writingV, history: historyV, settings: settingsV };
function head(on) { $('#top').innerHTML = `<div class="bar"><a class="brand" href="#/">TOEFL Mock Studio</a><nav>${[['', 'Mocks'], ['lab', 'Oral'], ['writing', 'Écrit'], ['history', 'Résultats'], ['settings', 'Réglages']].map(([h, t]) => `<a href="#/${h}" ${on === h ? 'aria-current="page"' : ''}>${t}</a>`).join('')}</nav></div>`; }
async function route() {
  if (X && !X.dead) X.kill(); X = null; A.stopAudio(); offs.splice(0).forEach(f => f()); const [v, ...p] = location.hash.replace(/^#\/?/, '').split('/'); head(v === 'set' ? 'lab' : v === 'report' ? 'history' : v); $('#top').hidden = v === 'exam';
  if (v !== 'exam' && v !== 'set' && v !== 'mock') A.closeMic(); window.scrollTo(0, 0); await (R[v] || home)(...p);
}
const offs = [];
addEventListener('hashchange', route); addEventListener('beforeunload', e => { if (X && !X.dead) e.preventDefault(); });

/* ---------- Accueil ---------- */
function home() {
  const left = Math.ceil((new Date(S.set.exam + 'T00:00') - new Date()) / 864e5), open = S.attempts.find(a => !a.end), last = S.attempts.filter(a => overall(a)).at(-1);
  app.innerHTML = `<div class="row" style="align-items:flex-end;margin-bottom:28px"><div><h1>Passe un mock dans les conditions du test</h1><p class="mute" style="max-width:62ch;margin:0">Format TOEFL iBT 2026 : quatre sections, deux modules adaptatifs en Reading et Listening, 90 minutes environ. Ta voix est enregistrée, réécoutable et analysée sur cet ordinateur.</p></div><span class="sp"></span>${left >= 0 ? `<div class="soft num"><b style="font-size:26px">${left}</b> jour${left > 1 ? 's' : ''} avant le ${date(S.set.exam + 'T12:00')}</div>` : ''}</div>
  ${open ? `<div class="note bg-m row"><span>Mock ${esc(open.mock.slice(1))} en cours, commencé le ${date(open.d)}.</span><span class="sp"></span><a class="btn" href="#/mock/${open.id}">Reprendre</a></div>` : ''}
  <div class="grid">${B.mocks.map((m, i) => { const a = S.attempts.filter(x => x.mock === m.id && !x.part && overall(x)).at(-1), o = a && overall(a); return `<section class="card"><div class="row"><h2 style="margin:0">Mock ${i + 1}</h2><span class="sp"></span>${o ? `<span class="pill bg-g">${fr(o.o)} obtenu</span>` : '<span class="pill">Jamais passé</span>'}</div><p class="mute">120 questions et réponses, aucun contenu commun avec les autres mocks.</p><button class="pri" data-m="${m.id}">Commencer le mock</button><details><summary>Une seule section</summary><div class="row" style="margin-top:10px">${Object.entries(SEC).map(([k, n]) => `<button data-m="${m.id}" data-s="${k}">${n}</button>`).join('')}</div></details></section>`; }).join('')}</div>
  <div class="sec grid"><section class="card" id="eng"></section><section class="card"><h2>Travaille l’oral</h2><p>Dix séries de phrases à répéter et dix interviews, avec correction immédiate : mots mal prononcés, accent tonique, intonation, débit.</p><a class="btn" href="#/lab">Ouvrir l’entraînement oral</a></section>${last ? `<section class="card"><h2>Dernier résultat</h2>${bands(last)}<a class="btn" href="#/report/${last.id}">Voir le rapport</a></section>` : ''}</div>`;
  $$('[data-m]').forEach(b => b.onclick = () => { const a = { id: 'a' + Date.now().toString(36), d: Date.now(), mock: b.dataset.m, part: b.dataset.s || undefined, done: {} }; S.attempts.push(a); keep(); location.hash = '#/mock/' + a.id; });
  engine($('#eng'));
}
function bands(a) { const o = overall(a); return `<div class="kv num">${Object.entries(SEC).filter(([k]) => a.done[k]).map(([k, n]) => { const s = secScore(k, a.done[k]); return `<div><b>${s.b == null ? '–' : fr(s.b)}</b><span class="mute small">${n}</span></div>`; }).join('')}${o ? `<div><b>${fr(o.o)}</b><span class="mute small">Overall</span></div>` : ''}</div><p></p>`; }
function engine(el) {
  const d = () => { if (!el.isConnected) return; const E = A.E, p = Object.values(E.prog), n = p.reduce((a, x) => a + x[0], 0), t = p.reduce((a, x) => a + x[1], 0);
    el.innerHTML = `<h2>Moteur vocal</h2>${E.state === 'ready' ? `<p class="g"><b>Prêt.</b></p><p class="mute">Transcription et analyse phonétique tournent sur cet ordinateur. Aucun enregistrement n’est envoyé sur Internet.</p>` : E.state === 'loading' ? `<p>Chargement${t ? ` : ${n / 1e6 | 0} Mo sur ${t / 1e6 | 0} Mo` : ''}…</p><div class="prog"><i style="width:${t ? 100 * n / t : 3}%"></i></div><p class="mute small">Le premier chargement est long. Les suivants utilisent la copie gardée par le navigateur.</p>` : E.state === 'error' ? `<div class="note bg-b">Le moteur ne s’est pas chargé : ${esc(E.err)}</div><button id="le">Réessayer</button>` : `<p>Il transcrit ta voix et note ta prononciation. Le premier téléchargement pèse environ 220 Mo, une seule fois.</p><button id="le">Charger le moteur</button>`}`;
    const b = $('#le', el); if (b) b.onclick = A.loadEngine; };
  d(); offs.push(A.onEngine(d));
}

/* ---------- Mock : préparation et enchaînement ---------- */
const find = id => S.attempts.find(a => a.id === id);
function mockV(id) {
  const a = find(id); if (!a) return home(); const secs = a.part ? [a.part] : Object.keys(SEC), next = secs.find(k => !a.done[k]); if (!next) return void (location.hash = '#/report/' + id);
  const needMic = secs.includes('S') && !a.done.S, T = { R: '50 questions, environ 29 min', L: '47 questions, environ 29 min', W: '12 tâches, 23 min', S: '11 réponses, environ 8 min' };
  app.innerHTML = `<h1>${a.part ? SEC[a.part] + ', ' : ''}Mock ${a.mock.slice(1)}</h1><div class="grid"><section class="card"><h2>Déroulé</h2><table>${secs.map(k => `<tr><td><b>${SEC[k]}</b></td><td class="mute">${T[k]}</td><td>${a.done[k] ? '<span class="pill bg-g">Terminé</span>' : k === next ? '<span class="pill">Suivant</span>' : ''}</td></tr>`).join('')}</table><p class="mute small">Une section terminée est sauvegardée. Si tu quittes en cours de section, cette section recommence au début.</p></section>
  <section class="card"><h2>Vérifications</h2><p><button id="snd">Tester le son</button> <span id="sr" class="mute small"></span></p>${needMic ? '<p><button id="mic">Tester le micro</button></p><div class="meter"><i id="lv"></i></div><p id="mr" class="small mute" aria-live="polite">Parle normalement pendant 4 secondes après avoir cliqué.</p>' : ''}<p class="mute small">Le test à domicile se passe sur haut-parleurs, sans casque. Entraîne-toi dans les mêmes conditions.</p></section>${needMic ? '<section class="card" id="eng"></section>' : ''}</div>
  <div class="row" style="margin-top:28px"><button class="pri" id="go">${Object.keys(a.done).length ? 'Continuer avec ' + SEC[next] : 'Commencer'}</button><button class="link" id="del">Supprimer cette tentative</button></div><div id="msg"></div>`;
  $('#snd').onclick = async () => { $('#sr').textContent = 'Lecture…'; try { await A.play(A.clip('r01_0')); $('#sr').textContent = 'Tu dois avoir entendu une phrase en anglais.'; } catch { $('#sr').textContent = 'Le son n’a pas pu être lu.'; } };
  if (needMic) { engine($('#eng')); if (A.E.state === 'off') A.loadEngine(); $('#mic').onclick = () => micTest($('#mr'), $('#lv')); }
  $('#del').onclick = () => { S.attempts = S.attempts.filter(x => x.id !== id); keep(); location.hash = '#/'; };
  $('#go').onclick = async () => { if (needMic) try { await A.openMic(); } catch (e) { $('#msg').innerHTML = `<div class="note bg-b">${esc(e.message)}</div>`; return; } if (!a.part) document.documentElement.requestFullscreen?.().catch(() => {}); location.hash = '#/exam/' + id; };
}
async function micTest(out, bar) {
  try { await A.openMic(); } catch (e) { out.innerHTML = `<span class="b">${esc(e.message)}</span>`; return; }
  out.textContent = 'Parle maintenant…'; const r = A.record(), t0 = Date.now(); let pk = 0; await new Promise(ok => { const f = () => { const l = A.level(); pk = Math.max(pk, l); if (bar.isConnected) bar.style.width = Math.min(100, l * 140) + '%'; Date.now() - t0 < 4000 && bar.isConnected ? requestAnimationFrame(f) : ok(); }; f(); });
  const b = await r.stop(); if (!out.isConnected) return; bar.style.width = 0; out.innerHTML = pk < .03 ? '<span class="b">Signal trop faible. Vérifie le micro choisi dans le navigateur et rapproche-toi.</span>' : `<span class="g">Micro correct${pk > .98 ? ', mais un peu fort : éloigne-toi légèrement' : ''}. Réécoute :</span>`; if (pk >= .03) A.play(b).catch(() => {});
}
async function examV(id) {
  const a = find(id); if (!a) return void (location.hash = '#/'); const m = B.mocks.find(x => x.id === a.mock), secs = a.part ? [a.part] : Object.keys(SEC);
  X = new Exam(B, app); const me = X;
  try { for (const k of secs) { if (a.done[k]) continue; if (k === 'S') { try { await A.openMic(); } catch (e) { X.kill(); toast(e.message); location.hash = '#/mock/' + id; return; } } a.done[k] = await me[k](m, a.id); keep(); } a.end = Date.now(); keep(); me.dead = true; X = null; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); location.hash = '#/report/' + id; }
  catch (e) { if (!(e instanceof Quit)) { console.error(e); me.kill(); app.innerHTML = `<div class="center"><h2>La section s’est interrompue</h2><p>${esc(e.message)}</p><a class="btn" href="#/mock/${id}">Reprendre le mock</a></div>`; } if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
}

/* ---------- Rapport ---------- */
const taskOf = { email: x => { const i = pool[x.id]; return i.sc + '\nRequired actions: ' + i.tasks.join('; ') + '\nTo: ' + i.to; }, disc: x => { const i = pool[x.id]; return i.prof + ': ' + i.q + '\n' + i.posts.map(p => p.join(': ')).join('\n'); }, iv: x => pool[x.id].q[x.j] };
function aiItems(a) { const o = []; for (const k of ['email', 'disc']) if (a.done.W?.[k]) o.push({ ref: a.done.W[k], id: k, kind: k }); (a.done.S?.items || []).filter(x => x.t === 'iv').forEach(x => o.push({ ref: x, id: 'iv' + (x.j + 1), kind: 'iv' })); return o.map(i => ({ ...i, task: taskOf[i.kind](i.ref), text: i.ref.text, extra: i.kind === 'iv' && i.ref.wpm ? `${i.ref.wpm} words per minute, ${i.ref.long} pauses over 1 s, automatic pronunciation score ${i.ref.pron}/100` : i.kind !== 'iv' ? `${i.ref.words} words, ${Math.round(i.ref.used / 60)} min used` : '' })); }
const setAI = (ref, r, by) => { ref.s !== undefined || ref.j !== undefined ? ref.s = r.score : 0; ref.score = r.score; ref.ai = { summary: r.summary, fixes: r.fixes, improved: r.improved }; ref.by = by; };
function graderHTML(items) { const need = items.filter(i => !i.ref.ai); if (!need.length) return ''; return `<section class="card sec" id="grader"><h2>Faire noter ${need.some(i => i.kind !== 'iv') ? 'tes écrits' : ''}${need.some(i => i.kind !== 'iv') && need.some(i => i.kind === 'iv') ? ' et ' : ''}${need.some(i => i.kind === 'iv') ? 'tes interviews' : ''}</h2>
  ${S.set.key ? `<p>Gemini note ${need.length} réponse${need.length > 1 ? 's' : ''} avec les rubriques du test${need.some(i => i.kind === 'iv') ? ' et écoute tes enregistrements' : ''}. Tes réponses sont envoyées à Google.</p><button class="pri" id="gem">Noter avec Gemini</button><p id="gs" class="small" aria-live="polite"></p>` : `<ol><li>Copie la demande de correction.</li><li>Colle-la dans une conversation avec Claude.</li><li>Colle la réponse ci-dessous.</li></ol><button class="pri" id="cp">Copier la demande</button><p><label for="js" class="small mute" style="margin-top:12px">Réponse de Claude</label><textarea id="js" style="min-height:90px"></textarea></p><div class="row"><button id="ap">Enregistrer les notes</button><span id="gs" class="small" aria-live="polite"></span></div><p class="small mute">Pour une notation en un clic, avec écoute de ta voix, ajoute une clé Gemini gratuite dans les <a href="#/settings">réglages</a>.</p>`}</section>`; }
function bindGrader(items, done) {
  const need = items.filter(i => !i.ref.ai), gs = $('#gs');
  $('#cp') && ($('#cp').onclick = async () => { const t = prompt(need, false); try { await navigator.clipboard.writeText(t); gs.textContent = 'Demande copiée.'; } catch { $('#js').value = t; $('#js').select(); gs.textContent = 'Copie automatique bloquée : copie le texte affiché.'; } });
  $('#ap') && ($('#ap').onclick = () => { try { const r = parse($('#js').value); let n = 0; for (const x of r) { const i = need.find(y => y.id === x.id); if (i) { setAI(i.ref, x, 'Claude'); n++; } } if (!n) throw new Error('Aucune note ne correspond à ces réponses.'); keep(); done(); } catch (e) { gs.innerHTML = `<span class="b">${esc(e.message)}</span>`; } });
  $('#gem') && ($('#gem').onclick = async () => { $('#gem').disabled = true; try { let n = 0; for (const i of need) { gs.textContent = `Réponse ${++n} sur ${need.length}…`; const r = await gemini(i, i.kind === 'iv' ? await getRec(i.ref.rec) : null); if (!r) throw new Error('Réponse vide de Gemini. Réessaie.'); setAI(i.ref, r, 'Gemini'); keep(); } done(); } catch (e) { if (gs.isConnected) { gs.innerHTML = `<span class="b">${esc(e.message)}</span>`; $('#gem').disabled = false; } } });
}
async function reportV(id) {
  const a = find(id); if (!a) return historyV(); const o = overall(a), items = aiItems(a), again = () => reportV(id);
  const T = {}; for (const k of 'RLW') for (const x of a.done[k]?.items || []) { (T[x.t] ||= [0, 0]); T[x.t][0] += x.ok; T[x.t][1] += x.n; }
  app.innerHTML = `<div class="row"><h1>Rapport, ${a.part ? SEC[a.part] + ', ' : ''}Mock ${a.mock.slice(1)}</h1><span class="sp"></span><span class="mute">${date(a.d)}</span></div>
  <div class="card row" style="gap:36px">${o ? `<div><div class="band num">${fr(o.o)}</div><div class="mute small">Overall sur 6, ${cefr(o.o)}</div></div><div class="kv num sp">${Object.entries(SEC).map(([k, n]) => `<div><b>${fr(secScore(k, a.done[k]).b)}</b><span class="mute small">${n}</span></div>`).join('')}<div><b>${COMP[o.o]}+</b><span class="mute small">Équivalent sur 120</span></div></div>` : `<div class="kv num sp">${Object.entries(SEC).filter(([k]) => a.done[k]).map(([k, n]) => { const s = secScore(k, a.done[k]); return `<div><b>${s.b == null ? 'À noter' : fr(s.b)}</b><span class="mute small">${n}</span></div>`; }).join('')}</div>`}</div>
  ${o ? `<div class="note ${o.sum >= 19 ? 'bg-g' : 'bg-m'}">${o.sum >= 21 ? 'Tu es au niveau 5,5, au-dessus de l’objectif de 5,0.' : o.sum >= 19 ? 'Tu atteins l’objectif : overall 5,0, niveau C1.' : `Il te manque ${fr(19 - o.sum)} point${19 - o.sum > 1 ? 's' : ''} de section au total pour atteindre l’overall 5,0.`}</div>` : ''}
  <p class="small mute">Notes estimées : ETS ne publie pas sa table de conversion.${['R', 'L'].filter(k => a.done[k]).map(k => ` ${SEC[k]} : module 2 ${a.done[k].hard ? 'difficile' : 'facile, note plafonnée à 4,5'}.`).join('')}${a.done.S && secScore('S', a.done.S).prov ? ' Interview : note provisoire calculée sur la longueur, le débit et la prononciation, sans juger le contenu.' : ''}</p>
  ${graderHTML(items)}
  ${Object.keys(T).length ? `<section class="sec"><h2>Réussite par tâche</h2><table>${Object.entries(T).map(([t, [x, n]]) => `<tr><td>${TASK[t]}</td><td class="num">${x} / ${n}</td><td style="width:45%"><div class="prog" style="margin-top:8px"><i style="width:${100 * x / n}%"></i></div></td></tr>`).join('')}</table></section>` : ''}
  ${a.done.S ? '<section class="sec" id="oral"></section>' : ''}
  ${a.done.W ? `<section class="sec"><h2>Writing</h2>${['email', 'disc'].map(k => writeHTML(k, a.done.W[k])).join('')}</section>` : ''}
  ${['R', 'L', 'W'].filter(k => a.done[k]).map(k => `<section class="sec"><h2>Correction ${k === 'W' ? 'de Build a Sentence' : 'du ' + SEC[k]}</h2>${a.done[k].items.map(reviewItem).join('')}</section>`).join('')}`;
  bindGrader(items, again); bindPlay(app); if (a.done.S) await oral($('#oral'), a.done.S.items);
}
function writeHTML(k, w) { const it = pool[w.id]; return `<div class="card" style="margin-bottom:16px"><div class="row"><h3 style="margin:0">${TASK[k]}</h3><span class="sp"></span>${w.score != null ? `<span class="pill bg-${cl(w.score * 20)}">${w.score}/5, ${w.by}</span>` : '<span class="pill">À noter</span>'}<span class="mute small">${w.words} mots</span></div>${aiHTML(w.ai)}<details ${w.ai ? '' : 'open'}><summary>Ta réponse</summary><div class="text">${esc(w.text) || 'Aucun texte.'}</div></details><details><summary>Sujet et modèle de niveau 5</summary><div class="text">${esc(taskOf[k](w))}${it.model ? '\n\n' + esc(it.model) : ''}</div></details></div>`; }
const aiHTML = ai => ai ? `<p>${esc(ai.summary)}</p><ul>${ai.fixes.map(f => `<li>${esc(f)}</li>`).join('')}</ul>${ai.improved ? `<details><summary>Version améliorée</summary><div class="text">${esc(ai.improved)}</div></details>` : ''}` : '';
function reviewItem(x) {
  const it = pool[x.id], good = x.ok === x.n;
  if (x.t === 'ctw') { const b = ctwBuild(it.t); let k = 0; return `<details ${good ? '' : 'open'}><summary>${TASK.ctw} <span class="${good ? 'g' : 'b'}">${x.ok}/10</span></summary><div class="text ctw">${esc(b.first)} ${b.parts.map(p => { if (!p.miss) return esc(p.s); const v = x.v[k++] || '', ok = v.toLowerCase() === p.miss.toLowerCase(); return `${esc(p.pre + p.keep)}<b class="${ok ? 'g' : 'b'}">${esc(p.miss)}</b>${ok ? '' : `<span class="mute small"> (${esc(v) || 'vide'})</span>`}${esc(p.post)}`; }).join('')}</div></details>`; }
  if (x.t === 'bs') return `<details><summary>${esc(it.ctx)} <span class="${good ? 'g' : 'b'}">${good ? 'Correct' : 'Faux'}</span></summary><p>Réponse : <b>${esc(it.c.join(' '))}.</b></p>${good ? '' : `<p class="b">Toi : ${esc(x.v) || 'sans réponse'}</p>`}<p class="mute">${esc(it.e)}</p></details>`;
  const q = it.qs ? it.qs[x.qi] : { q: it.p, o: it.o, a: it.a, e: it.e }, aud = 'lcr conv ann talk'.includes(x.t); return `<details><summary>${esc(q.q)} <span class="${good ? 'g' : 'b'}">${good ? 'Correct' : 'Faux'}</span></summary><p>Réponse : <b>${esc(q.o[q.a])}</b></p>${good ? '' : `<p class="b">Toi : ${x.v == null ? 'sans réponse' : esc(q.o[x.v])}</p>`}<p class="mute">${esc(q.e)}</p>${aud ? `<button data-clip="${x.id}">Réécouter</button><div class="text" style="margin-top:10px">${esc(it.lines ? it.lines.map(l => (l[0] === 'W' ? 'Woman: ' : 'Man: ') + l[1]).join('\n') : it.t || it.p)}</div>` : `<details><summary>Relire le texte</summary><div class="text">${esc(it.t)}</div></details>`}</details>`;
}
function bindPlay(r) { $$('[data-clip]', r).forEach(b => b.onclick = () => A.play(A.clip(b.dataset.clip)).catch(e => toast(e.message))); }

/* ---------- Oral : correction détaillée ---------- */
async function oral(el, items) {
  const full = await Promise.all(items.map(x => getRec('r:' + x.rec))); if (!el.isConnected) return; const avg = k => { const v = items.map(x => x[k]).filter(x => x != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
  const iv = items.filter(x => x.t === 'iv'), wk = weakSounds(full.map(r => r?.pron));
  const M = [['Prononciation', avg('pron')], ['Accent tonique', avg('stress')], ['Intonation', avg('into')], ['Fluidité', iv.length ? Math.round(iv.reduce((a, x) => a + (x.flu || 0), 0) / iv.length) : avg('flu')]];
  el.innerHTML = `<h2>Speaking</h2><div class="card kv num">${M.map(([n, v]) => `<div><b class="${cl(v)}">${v ?? '–'}</b><span class="mute small">${n} sur 100</span></div>`).join('')}</div>${wk.length ? `<h3 class="sec" style="margin-top:24px">Sons à travailler</h3><table>${wk.map(w => `<tr><td style="width:45%"><b>${esc((TIPS[w.p] || w.p).split(':')[0])}</b><br><span class="mute small">${esc((TIPS[w.p] || '').split(':').slice(1).join(':'))}</span></td><td>${[...new Set(w.bad.map(b => b.w.toLowerCase()))].slice(0, 6).map(x => `<button class="link" data-say="${esc(x)}">${esc(x)}</button>`).join(' ')}</td></tr>`).join('')}</table>` : ''}<div id="ans" style="margin-top:20px"></div>`;
  $$('[data-say]', el).forEach(b => b.onclick = () => A.sayWord(b.dataset.say));
  for (let i = 0; i < items.length; i++) { const d = document.createElement('div'); d.className = 'card'; d.style.marginBottom = '16px'; $('#ans', el).append(d); answer(d, items[i], full[i]); }
}
function answer(el, x, r) {
  const set = pool[x.id], tgt = x.t === 'lr' ? set.s[x.j] : set.q[x.j], p = r?.pron, st = r?.pros;
  el.innerHTML = `<div class="row"><h3 style="margin:0">${x.t === 'lr' ? 'Phrase' : 'Question'} ${x.j + 1}</h3><span class="sp"></span>${x.s != null ? `<span class="pill bg-${cl(x.s * 20)}">${x.s}/5${x.by === 'local' ? ', provisoire' : x.by ? ', ' + esc(x.by) : ''}</span>` : ''}</div><p><b>${esc(tgt)}</b></p>
  ${x.err ? `<div class="note bg-b">L’analyse n’a pas abouti : ${esc(x.err)}. <button class="link" data-re>Relancer l’analyse</button></div>` : x.silent ? '<div class="note bg-m">Aucune parole détectée.</div>' : ''}
  ${x.t === 'lr' && x.text ? `<p class="words">${repeatScore(tgt, x.text, x.pron).ops.map(o => `<span class="d-${o.o}">${o.o === 's' ? `${esc(o.a)} <span class="small">(entendu : ${esc(o.b)})</span>` : o.o === 'i' ? '+' + esc(o.b) : esc(o.a)}</span>`).join(' ')}</p>` : ''}
  <div class="row"><button data-me>Écouter ma réponse</button><button data-ref>Écouter le modèle</button>${x.t === 'lr' ? '<button data-both>Comparer</button>' : ''}</div>
  ${p ? `<details ${x.t === 'lr' ? 'open' : ''}><summary>Mot par mot</summary><p class="small mute">Clique un mot pour l’entendre dans ta voix, puis en modèle. Souligné ondulé : accent tonique mal placé.</p><p class="words">${p.words.map((w, i) => `<button data-w="${i}" class="bg-${cl(w.s + (w.weak ? 10 : 0))} ${w.stressOk === false ? 'st' : ''}">${esc(w.w)}</button>`).join(' ')}</p><div data-tip class="soft" hidden aria-live="polite"></div></details>` : ''}
  ${st ? `<div class="kv num small" style="margin-top:12px"><div><b class="${cl(x.pron)}">${x.pron}</b>Prononciation</div><div><b class="${cl(x.stress)}">${x.stress ?? '–'}</b>Accent tonique</div><div><b class="${cl(x.into)}">${x.into}</b>Intonation</div><div><b>${x.wpm}</b>Mots par minute</div>${x.t === 'iv' ? `<div><b>${x.long}</b>Pauses de plus de 1 s</div>` : ''}</div>${x.t === 'lr' ? '<div data-curve style="margin-top:14px"></div>' : ''}` : ''}${x.t === 'iv' ? aiHTML(x.ai) : ''}`;
  const rec = () => getRec(x.rec), clipId = `${x.id}_${x.j}`, say = f => f().catch(e => toast(e?.message || 'Lecture impossible'));
  $('[data-me]', el).onclick = () => say(async () => { const b = await rec(); if (!b) throw new Error('Enregistrement supprimé'); await A.play(b); }); $('[data-ref]', el).onclick = () => say(() => A.play(A.clip(clipId))); if (x.t === 'iv') $('[data-ref]', el).textContent = 'Écouter la question';
  $('[data-both]', el) && ($('[data-both]', el).onclick = () => say(async () => { await A.play(A.clip(clipId)); await A.play(await rec()); }));
  $('[data-re]', el) && ($('[data-re]', el).onclick = async e => { e.target.textContent = 'Analyse en cours…'; const n = await A.analyse(await rec(), x.t === 'lr' ? tgt : undefined); Object.assign(x, { err: undefined, silent: undefined }, digest(x.t, tgt, n)); (await import('./store.js')).putRec('r:' + x.rec, n); keep(); answer(el, x, n); });
  $$('[data-w]', el).forEach(b => b.onclick = () => { const w = p.words[+b.dataset.w], t = $('[data-tip]', el), bad = w.ph.filter(q => q.q < .5 && TIPS[q.p.replace(/\d/, '')]).sort((a, c) => a.q - c.q).slice(0, 2); t.hidden = false;
    const s = w.stressOk === false && st.stress.find(q => q.w === w.w && !q.ok); t.innerHTML = `<b>${esc(w.w)}</b>, ${w.s} sur 100. ${bad.map(q => esc(TIPS[q.p.replace(/\d/, '')])).join(' ')}${s ? ` Accent attendu sur la syllabe ${s.exp}, entendu sur la syllabe ${s.got}.` : ''}${!bad.length && !s ? 'Son clair, rien à corriger.' : ''}`;
    say(async () => { const v = await rec(); if (v) await A.play(v, { from: Math.max(0, w.t0 - .06), to: w.t1 + .08 }); await A.sayWord(w.w); }); });
  const c = $('[data-curve]', el); if (c && st) curve(c, r, clipId);
}
const refCache = {};
async function curve(el, r, id) {
  if (!('IntersectionObserver' in window)) return; const io = new IntersectionObserver(async e => { if (!e[0].isIntersecting) return; io.disconnect(); let ref; try { ref = refCache[id] ||= await (async () => { const { pitch } = await import('./score.js'), w = await A.to16k(await (await fetch(A.clip(id))).blob()), f = pitch(w).f0, v = [...f].filter(Boolean).sort((a, b) => a - b), m = v[v.length >> 1]; return [...f].map(x => x ? 12 * Math.log2(x / m) : null); })(); } catch { return; }
    const W = 640, H = 120, trim = c => { let a = c.findIndex(v => v != null), b = c.length - 1; while (b > a && c[b] == null) b--; return c.slice(a, b + 1); }, path = c => { c = trim(c); let d = '', on = 0; c.forEach((v, i) => { if (v == null) { on = 0; return; } d += `${on ? 'L' : 'M'}${(i / c.length * W).toFixed(1)} ${(H / 2 - Math.max(-10, Math.min(10, v)) * 5.4).toFixed(1)}`; on = 1; }); return d; };
    el.innerHTML = `<div class="small mute">Intonation : <b style="color:var(--mute)">modèle en pointillé</b>, <b style="color:var(--pine)">ta voix en trait plein</b>. Les durées sont ramenées à la même largeur.</div><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Courbe d’intonation comparée"><path d="M0 60H640" stroke="var(--line)"/><path d="${path(ref)}" fill="none" stroke="var(--mute)" stroke-width="2.5" stroke-dasharray="2 5" stroke-linecap="round"/><path d="${path(r.pros.curve)}" fill="none" stroke="var(--pine)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`; }); io.observe(el);
}

/* ---------- Entraînement oral ---------- */
function labV() {
  const best = (id) => { const v = S.lab.filter(l => l.id === id).map(l => l.avg); return v.length ? `<span class="pill bg-${cl(Math.max(...v) * 20)}">${fr(Math.max(...v).toFixed(1))}/5</span>` : ''; }, L = (l, t) => `<table>${l.map(x => `<tr><td><b>${esc(x.sc || x.th)}</b></td><td>${best(x.id)}</td><td style="text-align:right"><a class="btn" href="#/set/${x.id}">S’entraîner</a></td></tr>`).join('')}</table>`;
  app.innerHTML = `<h1>Entraînement oral</h1><p class="mute">Correction après chaque réponse, et autant d’essais que tu veux. Les séries 1 à 3 servent aussi dans les mocks : garde-les pour après.</p><div class="grid"><section class="card"><h2>${TASK.lr}</h2>${L(B.speaking.lr)}</section><section class="card"><h2>${TASK.iv}</h2>${L(B.speaking.iv)}</section><section class="card" id="eng"></section></div>`; engine($('#eng'));
}
async function labSet(id) {
  const set = pool[id]; if (!set) return labV(); const lr = !!set.s, N = lr ? set.s : set.q, res = []; let j = 0; if (A.E.state === 'off') A.loadEngine();
  X = null; const uid = 'L' + Date.now().toString(36), ex = new Exam(B, app); ex.shell = () => {}; offs.push(() => ex.kill());
  const draw = () => { app.innerHTML = `<div class="exam"><div class="ebar"><div><div class="small mute">${lr ? TASK.lr : TASK.iv}</div><strong>${esc(set.sc || set.th)}</strong></div><span class="sp"></span><span class="mute num">${j + 1} / ${N.length}</span><span class="timer" id="tm"></span></div><div id="pg"><div class="center" style="margin:4vh auto"><p class="mute">${lr ? 'Écoute, puis répète exactement la phrase.' : 'Écoute la question, puis réponds pendant 45 secondes.'}</p><button class="pri" id="go">${lr ? 'Écouter puis répéter' : 'Écouter puis répondre'}</button><div id="cap" style="margin-top:20px"></div></div><div id="fb"></div></div></div>`; $('#go').onclick = take; if (res[j]) show(); };
  const show = () => { $('#fb').innerHTML = `<div class="card" id="an"></div><div id="gr"></div><div class="row" style="margin-top:18px"><button id="ag">Refaire</button><span class="sp"></span><button class="pri" id="nx">${j < N.length - 1 ? 'Suivant' : 'Terminer'}</button></div>`; answer($('#an'), res[j].x, res[j].r); if (!lr) { const x = res[j].x, it = [{ ref: x, id: 'iv' + (j + 1), kind: 'iv', task: set.q[j], text: x.text, extra: '' }]; $('#gr').innerHTML = x.text ? graderHTML(it) : ''; bindGrader(it, draw); } $('#ag').onclick = take; $('#nx').onclick = next; };
  const next = () => { if (j < N.length - 1) { j++; draw(); return; } const v = res.filter(Boolean).map(o => o.x.s).filter(s => s != null); if (v.length) { S.lab.push({ id, d: Date.now(), avg: v.reduce((a, b) => a + b, 0) / v.length }); S.lab = S.lab.slice(-300); keep(); } res.forEach(o => { if (o) { delRec(o.x.rec); delRec('r:' + o.x.rec); } }); location.hash = '#/lab'; };
  const take = async () => { try { await A.openMic(); } catch (e) { $('#cap').innerHTML = `<div class="note bg-b">${esc(e.message)}</div>`; return; } $('#go').disabled = true; $('#fb').innerHTML = ''; try { await ex.listen(`${id}_${j}`); await ex.beep(); const blob = await ex.capture(lr ? lrWin(set.s[j]) : TIME.iv, true); $('#cap').innerHTML = `<p aria-live="polite">${A.E.state === 'loading' ? 'Le moteur vocal se charge, la correction arrive ensuite.' : 'Analyse en cours…'}</p>`; const x = await ex.w(ex.job({ t: lr ? 'lr' : 'iv', id, j, rec: `${uid}-${j}`, blob }, N[j]).pend), r = await ex.w(getRec('r:' + x.rec)); res[j] = { x, r }; draw(); } catch (e) { if (!(e instanceof Quit)) { console.error(e); $('#cap').innerHTML = `<div class="note bg-b">${esc(e.message)}</div>`; $('#go').disabled = false; } } };
  draw();
}

/* ---------- Entraînement écrit ---------- */
function writingV(kind, id) {
  if (kind && pool[id]) { X = new Exam(B, app); const me = X; me.write(kind, id).then(w => { me.dead = true; X = null; const show = () => { app.innerHTML = `<h1>${TASK[kind]}</h1>${writeHTML(kind, w)}${graderHTML(it)}<p><a class="btn" href="#/writing">Autres sujets</a></p>`; bindGrader(it, show); }, it = [{ ref: w, id: kind, kind, task: taskOf[kind](w), text: w.text, extra: w.words + ' words' }]; show(); }).catch(() => {}); return; }
  const used = B.mocks.flatMap(m => [m.W.email, m.W.disc]), L = (k, l) => `<table>${l.filter(x => !used.includes(x.id)).map(x => `<tr><td>${esc((x.sc || x.q).slice(0, 110))}…</td><td style="text-align:right"><a class="btn" href="#/writing/${k}/${x.id}">Écrire</a></td></tr>`).join('')}</table>`;
  app.innerHTML = `<h1>Entraînement écrit</h1><p class="mute">Sujets absents des trois mocks, avec le chronomètre du test.</p><div class="grid"><section class="card"><h2>${TASK.email}, 7 min</h2>${L('email', B.writing.email)}</section><section class="card"><h2>${TASK.disc}, 10 min</h2>${L('disc', B.writing.disc)}</section></div>`;
}

/* ---------- Résultats et réglages ---------- */
function historyV() {
  const l = S.attempts.filter(a => Object.keys(a.done).length).reverse(); app.innerHTML = `<h1>Résultats</h1>${l.length ? `<div class="scroll"><table><thead><tr><th>Date</th><th>Mock</th>${Object.values(SEC).map(n => `<th>${n}</th>`).join('')}<th>Overall</th><th></th></tr></thead>${l.map(a => { const o = overall(a); return `<tr class="num"><td>${date(a.d)}</td><td>${a.mock.slice(1)}</td>${Object.keys(SEC).map(k => { const s = secScore(k, a.done[k]); return `<td>${!s ? '–' : s.b == null ? 'À noter' : fr(s.b)}</td>`; }).join('')}<td><b>${o ? fr(o.o) : '–'}</b></td><td><a href="#/${a.end ? 'report' : 'mock'}/${a.id}">${a.end ? 'Rapport' : 'Reprendre'}</a></td></tr>`; }).join('')}</table></div>` : '<p>Aucun résultat pour l’instant. Passe un mock ou une seule section pour voir ta première note.</p><a class="btn" href="#/">Choisir un mock</a>'}`;
}
function settingsV() {
  app.innerHTML = `<h1>Réglages</h1><div class="grid"><section class="card"><h2>Date du test</h2><label for="ex" class="small mute">Prochain passage</label><input type="date" id="ex" value="${esc(S.set.exam)}"></section>
  <section class="card"><h2>Notation par Gemini</h2><p>Facultatif et gratuit. Crée une clé sur <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio</a>, sans carte bancaire, puis colle-la ici. Elle reste dans ce navigateur.</p><label for="k" class="small mute">Clé API</label><input type="password" id="k" autocomplete="off" style="width:100%" value="${esc(S.set.key)}"><p class="small mute" style="margin-top:10px">Avec la version gratuite, Google peut utiliser tes réponses et ta voix pour améliorer ses produits.</p></section>
  <section class="card"><h2>Sauvegarde</h2><p>Tes résultats restent dans ce navigateur. Exporte-les avant de changer d’ordinateur. Les enregistrements audio et la clé ne sont pas inclus.</p><div class="row"><button id="xp">Exporter</button><label class="btn" for="im">Importer</label><input type="file" id="im" accept=".json" hidden></div></section>
  <section class="card"><h2>Moteur vocal</h2><label class="row"><input type="checkbox" id="gpu" ${S.set.gpu ? 'checked' : ''}> Utiliser la carte graphique si possible</label><p class="small mute">Option expérimentale, plus rapide sur certains ordinateurs. Recharge la page après l’avoir changée, et décoche si les transcriptions deviennent absurdes.</p></section></div>`;
  $('#ex').onchange = e => { if (e.target.value) S.set.exam = e.target.value; keep(); }; $('#k').onchange = e => { S.set.key = e.target.value.trim(); keep(); toast(S.set.key ? 'Clé enregistrée.' : 'Clé supprimée.'); }; $('#gpu').onchange = e => { S.set.gpu = e.target.checked; keep(); };
  $('#xp').onclick = () => { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([JSON.stringify({ ...S, set: { ...S.set, key: '' } })], { type: 'application/json' })); a.href = u; a.download = 'toefl-mock-studio.json'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1e3); };
  $('#im').onchange = async e => { try { const o = JSON.parse(await e.target.files[0].text()); if (!Array.isArray(o.attempts)) throw 0; replace(o); toast('Résultats importés.'); } catch { toast('Fichier illisible : choisis un export de cette plateforme.'); } };
}

/* ---------- Démarrage ---------- */
(async () => {
  if ('serviceWorker' in navigator && !window.crossOriginIsolated && isSecureContext) try { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; if (!sessionStorage.coi) { sessionStorage.coi = 1; location.reload(); return; } } catch {}
  try { B = await (await fetch('data/bank.json')).json(); } catch { app.innerHTML = '<h1>Le contenu ne s’est pas chargé</h1><p>Vérifie ta connexion, puis recharge la page. Si tu as ouvert le fichier directement, passe par l’adresse du site.</p>'; return; }
  for (const s of ['reading', 'listening', 'writing', 'speaking']) for (const l of Object.values(B[s])) for (const x of l) pool[x.id] = x;
  try { if (localStorage.getItem('mockstudio.engine')) setTimeout(A.loadEngine, 1500); } catch {}
  route();
})();
