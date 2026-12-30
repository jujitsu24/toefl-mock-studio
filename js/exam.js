import { S, putRec } from './store.js';
import * as A from './speech.js';
import { repeatScore, interviewLocal, normWords } from './score.js';
export const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuf = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const mmss = s => { s = Math.max(0, Math.ceil(s)); return (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0'); };
export const SEC = { R: 'Reading', L: 'Listening', W: 'Writing', S: 'Speaking' };
export const TASK = { ctw: 'Complete the Words', daily: 'Read in Daily Life', academic: 'Read an Academic Passage', lcr: 'Listen and Choose a Response', conv: 'Listen to a Conversation', ann: 'Listen to an Announcement', talk: 'Listen to an Academic Talk', bs: 'Build a Sentence', email: 'Write an Email', disc: 'Write for an Academic Discussion', lr: 'Listen and Repeat', iv: 'Take an Interview' };
export const TIME = { R: { router: 20 * 60, module: 9 * 60 }, bs: 6 * 60, email: 7 * 60, disc: 10 * 60, iv: 45, q: { lcr: 20, conv: 25, ann: 25, talk: 30 } };
export const lrWin = t => Math.round(Math.max(8, Math.min(12, 8 + (normWords(t).length - 4) * .45)));
export function ctwBuild(text) {
  const m = text.match(/^(.+?[.!?])\s+([\s\S]+)$/), parts = []; let flag = false, n = 0;
  for (const tk of m[2].split(/(\s+)/)) { if (/^\s*$/.test(tk)) { parts.push({ s: tk }); continue; } const x = tk.match(/^([^A-Za-z]*)([A-Za-z]+)([^A-Za-z]*)$/), ok = x && x[2].length >= 2 && n < 10;
    if (flag && ok) { const w = x[2], k = Math.floor(w.length / 2); parts.push({ pre: x[1], keep: w.slice(0, k), miss: w.slice(k), post: x[3], w }); n++; flag = false; } else { parts.push({ s: tk }); flag = true; } }
  return { first: m[1], parts, blanks: parts.filter(p => p.miss) };
}
export const wordCount = s => (s.trim().match(/[A-Za-z0-9'’-]+/g) || []).length;

export class Quit extends Error {}
export class Exam {
  constructor(bank, host) { this.b = bank; this.host = host; this.pool = {}; for (const s of ['reading', 'listening', 'writing', 'speaking']) for (const l of Object.values(bank[s])) for (const x of l) this.pool[x.id] = x; this.q = new Promise((_, no) => { this.kill = () => { this.dead = true; clearInterval(this.iv); A.stopAudio(); no(new Quit()); }; }); this.q.catch(() => {}); }
  w(p) { return Promise.race([p, this.q]); }
  shell(title, sub = '') { this.host.innerHTML = `<div class="exam"><div class="ebar"><div><div class="small mute">${esc(title)}</div><strong id="sub">${esc(sub)}</strong></div><span class="sp"></span><span class="small mute" id="pos"></span><span class="timer" id="tm" aria-live="off"></span><button id="quit">Quitter</button></div><div id="pg"></div></div>`;
    const b = $('#quit'); b.onclick = () => { if (b.dataset.c) { this.kill(); location.hash = '#/'; dispatchEvent(new Event('hashchange')); } else { b.dataset.c = 1; b.textContent = 'Confirmer : quitter cette section'; setTimeout(() => { if (b.isConnected) { delete b.dataset.c; b.textContent = 'Quitter'; } }, 4000); } }; window.scrollTo(0, 0); }
  timer(sec, end) { clearInterval(this.iv); const e = Date.now() + sec * 1000, f = () => { const l = (e - Date.now()) / 1000, t = $('#tm'); if (t) { t.textContent = mmss(l); t.classList.toggle('low', l < 11); } if (l <= 0) { clearInterval(this.iv); end?.(); } }; f(); this.iv = setInterval(f, 200); }
  stop() { clearInterval(this.iv); const t = $('#tm'); if (t) t.textContent = ''; }
  timeout(sec) { return new Promise(r => this.timer(sec, () => r('time'))); }
  click(sel) { return this.w(new Promise(r => { const b = $(sel); b.onclick = () => r('ok'); b.focus({ preventScroll: true }); })); }
  async intro(sec, title, html, btn = 'Start') { this.shell(sec, title); $('#pg').innerHTML = `<div class="center"><h1>${esc(title)}</h1>${html}<button class="pri" id="go">${esc(btn)}</button></div>`; await this.click('#go'); }

  /* ---------- Reading : retour possible dans un module, pas entre modules ---------- */
  pagesR(b) { const p = []; for (const t of ['ctw', 'daily', 'academic']) for (const id of b[t === 'academic' ? 'acad' : t] || []) { const it = this.pool[id]; if (t === 'ctw') p.push({ t, id, it, b: ctwBuild(it.t), v: [] }); else it.qs.forEach((q, qi) => p.push({ t, id, it, q, qi, ord: shuf([0, 1, 2, 3]), v: null })); } return p; }
  async moduleR(pages, sec, label) {
    this.shell(label); let i = 0; const time = this.timeout(sec); time.then(() => this.tEnd = 1);
    for (;;) {
      const p = pages[i]; $('#sub').textContent = TASK[p.t]; $('#pos').textContent = `${i + 1} / ${pages.length}`;
      const body = p.t === 'ctw' ? this.ctwHTML(p) : `<div class="split"><div><div class="small mute">${esc(p.it.kind || p.it.title || '')}</div><div class="text">${esc(p.it.t)}</div></div><div id="qh">${this.mcqHTML(p)}</div></div>`;
      $('#pg').innerHTML = body + `<div class="row" style="margin-top:28px"><button id="bk" ${i ? '' : 'disabled'}>Back</button><span class="sp"></span><button class="pri" id="nx">${i === pages.length - 1 ? 'Finish module' : 'Next'}</button></div>`;
      p.t === 'ctw' ? this.ctwBind(p) : this.mcqBind(p);
      const a = await this.w(Promise.race([time, new Promise(r => { $('#bk').onclick = () => r('b'); $('#nx').onclick = () => r('n'); })]));
      if (a === 'time') break; if (a === 'b') i--; else if (i < pages.length - 1) i++;
      else { const miss = pages.filter(p => p.t === 'ctw' ? p.b.blanks.some((_, k) => !p.v[k]) : p.v == null).length; if (!miss) break;
        $('#pg').innerHTML = `<div class="center"><h2>${miss} page${miss > 1 ? 's have' : ' has'} unanswered questions</h2><p class="mute">You can still go back. After this point the module is closed.</p><div class="row" style="justify-content:center"><button id="bk">Go back</button><button class="pri" id="nx">Finish anyway</button></div></div>`;
        const c = await this.w(Promise.race([time, new Promise(r => { $('#bk').onclick = () => r('b'); $('#nx').onclick = () => r('n'); })])); if (c !== 'b') break; }
    }
    this.stop(); return pages.map(p => p.t === 'ctw' ? { t: p.t, id: p.id, v: p.b.blanks.map((_, k) => p.v[k] || ''), ok: p.b.blanks.filter((x, k) => (p.v[k] || '').toLowerCase() === x.miss.toLowerCase()).length, n: 10 } : { t: p.t, id: p.id, qi: p.qi, v: p.v, ok: p.v === p.q.a ? 1 : 0, n: 1 });
  }
  ctwHTML(p) { let k = 0; return `<p class="mute">Fill in the missing letters in the paragraph.</p><div class="text ctw">${esc(p.b.first)} ${p.b.parts.map(x => x.miss ? `${esc(x.pre)}${esc(x.keep)}<input data-k="${k}" value="${esc(p.v[k++] || '')}" maxlength="${x.miss.length}" style="width:${x.miss.length * .68 + .5}em" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="missing letters after ${esc(x.keep)}">${esc(x.post)}` : esc(x.s)).join('')}</div>`; }
  ctwBind(p) { const I = $$('.ctw input'); I.forEach((n, i) => { n.oninput = () => { p.v[i] = n.value.trim(); if (n.value.length >= n.maxLength) I[i + 1]?.focus(); }; n.onkeydown = e => { if (e.key === 'Backspace' && !n.value) { I[i - 1]?.focus(); } }; }); I[0]?.focus(); }
  mcqHTML(p) { return `<p class="q" id="qt">${esc(p.q.q)}</p><div role="radiogroup" aria-labelledby="qt">${p.ord.map(o => `<button class="opt" role="radio" aria-checked="${p.v === o}" data-o="${o}"><i></i>${esc(p.q.o[o])}</button>`).join('')}</div>`; }
  mcqBind(p, cb) { const O = $$('.opt'); O.forEach(b => b.onclick = () => { p.v = +b.dataset.o; O.forEach(x => x.setAttribute('aria-checked', x === b)); cb?.(); }); }
  async R(m) {
    const n = b => b.reduce((a, x) => a + x.n, 0), ok = b => b.reduce((a, x) => a + x.ok, 0);
    await this.intro('Reading', 'Reading', '<p>Two modules, 50 questions, about 29 minutes. Within a module you can use <b>Back</b> and <b>Next</b>. Once you start Module 2, you cannot return to Module 1.</p>');
    const a = await this.moduleR(this.pagesR(m.R.router), TIME.R.router, 'Reading, Module 1'), hard = 100 * ok(a) / n(a) >= S.set.route;
    await this.intro('Reading', 'Module 2', '<p>Module 1 is closed. The next module lasts 9 minutes.</p>', 'Continue');
    const b = await this.moduleR(this.pagesR(hard ? m.R.hard : m.R.easy), TIME.R.module, 'Reading, Module 2');
    return { hard, items: [...a, ...b] };
  }

  /* ---------- Listening : une écoute, pas de retour ---------- */
  async moduleL(b, label) {
    this.shell(label); const out = [], L = []; for (const t of ['lcr', 'conv', 'ann', 'talk']) for (const id of b[t] || []) L.push([t, id]);
    for (let i = 0; i < L.length; i++) {
      const [t, id] = L[i], it = this.pool[id]; this.stop(); $('#sub').textContent = TASK[t]; $('#pos').textContent = `${i + 1} / ${L.length}`;
      $('#pg').innerHTML = `<div class="center"><h2>Listen</h2><p class="mute">${t === 'talk' ? esc(it.title.split(':')[0]) + ' class' : 'The audio plays once.'}</p><div class="prog"><i style="width:100%"></i></div></div>`;
      await this.w(new Promise(r => setTimeout(r, 700))); await this.listen(id);
      const qs = it.qs || [{ q: 'Choose the best response.', o: it.o, a: it.a }];
      for (let k = 0; k < qs.length; k++) { const p = { q: qs[k], ord: shuf([0, 1, 2, 3]), v: null };
        $('#pg').innerHTML = `<div style="max-width:720px;margin:auto">${this.mcqHTML(p)}<div class="row" style="margin-top:20px"><span class="sp"></span><button class="pri" id="nx" disabled>Next</button></div></div>`; this.mcqBind(p, () => $('#nx').disabled = false);
        await this.w(Promise.race([this.timeout(TIME.q[t]), new Promise(r => $('#nx').onclick = r)])); out.push({ t, id, qi: k, v: p.v, ok: p.v === p.q.a ? 1 : 0, n: 1 }); }
    }
    this.stop(); return out;
  }
  async listen(id) { for (;;) { try { await this.w(A.play(A.clip(id))); return; } catch (e) { if (e instanceof Quit) throw e; $('#pg').insertAdjacentHTML('beforeend', `<div class="note bg-b" id="ae"><p>L’audio ne s’est pas chargé. Vérifie ta connexion.</p><button id="re">Relancer l’audio</button></div>`); await this.click('#re'); $('#ae')?.remove(); } } }
  async L(m) {
    await this.intro('Listening', 'Listening', '<p>Two modules, 47 questions, about 29 minutes. You hear each recording <b>once</b> and you cannot return to earlier questions. Set your volume now.</p>');
    const a = await this.moduleL(m.L.router, 'Listening, Module 1'), hard = 100 * a.filter(x => x.ok).length / a.length >= S.set.route;
    await this.intro('Listening', 'Module 2', '<p>Module 1 is closed.</p>', 'Continue');
    return { hard, items: [...a, ...await this.moduleL(hard ? m.L.hard : m.L.easy, 'Listening, Module 2')] };
  }

  /* ---------- Writing ---------- */
  async bs(ids) {
    this.shell('Writing', TASK.bs); const out = []; const time = this.timeout(TIME.bs); let up = false; time.then(() => up = true);
    for (let i = 0; i < ids.length; i++) { const it = this.pool[ids[i]]; let P = []; $('#pos').textContent = `${i + 1} / ${ids.length}`;
      const lf = (c, f) => { const l = /^I(\b|')/.test(c) ? c : c[0].toLowerCase() + c.slice(1); return f ? l[0].toUpperCase() + l.slice(1) : l; };
      const pool = shuf([...it.c.map((c, j) => ({ c, j })), ...(it.x ? [{ c: it.x, j: -1 }] : [])]);
      if (!up) { $('#pg').innerHTML = `<div style="max-width:760px;margin:auto"><p class="mute">Move the words to create a grammatical sentence that answers the message.${it.x ? ' One block is not needed.' : ''}</p><div class="soft"><b>${esc(it.ctx)}</b></div><div class="chips slot" id="an" aria-label="Your sentence"></div><div class="chips" id="po"></div><div class="row" style="margin-top:18px"><button id="cl">Clear</button><span class="sp"></span><button class="pri" id="nx" disabled>Next</button></div></div>`;
        const dr = () => { $('#an').innerHTML = P.map((p, k) => `<button data-k="${k}">${esc(lf(p.c, !k))}</button>`).join(''); $('#po').innerHTML = pool.map((p, k) => P.includes(p) ? '' : `<button data-k="${k}">${esc(lf(p.c))}</button>`).join(''); $$('#an button').forEach(b => b.onclick = () => { P.splice(+b.dataset.k, 1); dr(); }); $$('#po button').forEach(b => b.onclick = () => { P.push(pool[+b.dataset.k]); dr(); }); $('#nx').disabled = P.length < it.c.length; }; dr(); $('#cl').onclick = () => { P = []; dr(); };
        await this.w(Promise.race([time, new Promise(r => $('#nx').onclick = r)])); }
      const said = P.map(p => p.c), ok = said.length === it.c.length && lcEq(said, it.c); out.push({ t: 'bs', id: it.id, v: said.join(' '), ok: ok ? 1 : 0, n: 1 }); }
    this.stop(); return out;
  }
  async write(kind, id) {
    const it = this.pool[id]; this.shell('Writing', TASK[kind]);
    const st = kind === 'email' ? `<p>${esc(it.sc)}</p><p><b>In your email, do the following:</b></p><ul>${it.tasks.map(t => `<li>${esc(t)}</li>`).join('')}</ul><p class="mute">Write as much as you can and in complete sentences.</p><p><b>To:</b> ${esc(it.to)}</p>`
      : `<p class="mute">Your professor is teaching a class. Write a post responding to the professor’s question. Express and support your opinion, and make a contribution to the discussion in your own words. An effective response contains at least 100 words.</p><p><b>${esc(it.prof)}</b><br>${esc(it.q)}</p>${it.posts.map(([n, t]) => `<p><b>${esc(n)}</b><br>${esc(t)}</p>`).join('')}`;
    $('#pg').innerHTML = `<div class="split"><div class="card">${st}</div><div><textarea id="tx" spellcheck="false" autocorrect="off" autocapitalize="off" aria-label="Your response" placeholder="Type your response here."></textarea><div class="row"><span class="mute num" id="wc">0 words</span><span class="sp"></span><button class="pri" id="nx">Submit</button></div></div></div>`;
    const x = $('#tx'); x.focus(); x.onpaste = e => e.preventDefault(); x.oninput = () => $('#wc').textContent = wordCount(x.value) + ' words'; const t0 = Date.now();
    await this.w(Promise.race([this.timeout(TIME[kind]), new Promise(r => $('#nx').onclick = r)])); this.stop(); return { id, text: x.value, used: Math.round((Date.now() - t0) / 1000), words: wordCount(x.value) };
  }
  async W(m) {
    await this.intro('Writing', 'Writing', '<p>Three tasks, about 23 minutes: Build a Sentence, Write an Email, Write for an Academic Discussion.</p>'); const bs = await this.bs(m.W.bs);
    await this.intro('Writing', TASK.email, '<p>You will read a situation and write an email. You have <b>7 minutes</b>.</p>'); const email = await this.write('email', m.W.email);
    await this.intro('Writing', TASK.disc, '<p>You will respond to an online class discussion. You have <b>10 minutes</b>.</p>'); return { items: bs, email, disc: await this.write('disc', m.W.disc) };
  }

  /* ---------- Speaking ---------- */
  async capture(sec, early) {
    $('#cap').innerHTML = `<div class="rec">Recording</div><div class="meter" style="margin:16px 0"><i id="lv"></i></div>${early ? '<button id="st">J’ai terminé</button>' : ''}`; const r = A.record(); let on = true, pk = 0; const lv = () => { if (!on) return; const l = A.level(); pk = Math.max(pk, l); const e = $('#lv'); if (e) e.style.width = Math.min(100, l * 140) + '%'; requestAnimationFrame(lv); }; lv();
    try { await this.w(Promise.race([this.timeout(sec), ...(early ? [new Promise(o => $('#st').onclick = o)] : [])])); } finally { on = false; this.stop(); } const blob = await r.stop(); $('#cap').innerHTML = ''; return blob;
  }
  beep() { try { const c = this.ac ||= new AudioContext(), o = c.createOscillator(), g = c.createGain(); o.frequency.value = 660; g.gain.value = .12 * S.set.vol; o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + .18); } catch {} return this.w(new Promise(r => setTimeout(r, 260))); }
  job(o, target) { // analyse en arrière-plan pendant que l'épreuve continue
    o.pend = A.analyse(o.blob, o.t === 'lr' ? target : undefined).then(async r => { await putRec(o.rec, o.blob); await putRec('r:' + o.rec, r); return { ...o, blob: undefined, pend: undefined, ...digest(o.t, target, r) }; }); return o; }
  async lr(set, uid, one) { const out = []; for (let j = 0; j < 7; j++) { $('#sub').textContent = TASK.lr; $('#pos').textContent = `${j + 1} / 7`; $('#pg').innerHTML = `<div class="center"><p class="mute">${esc(set.sc)}</p><h2 id="hd">Listen</h2><div id="cap"></div></div>`; await this.listen(`${set.id}_${j}`); await this.beep(); $('#hd').textContent = 'Repeat the sentence'; const blob = await this.capture(lrWin(set.s[j])); out.push(this.job({ t: 'lr', id: set.id, j, rec: `${uid}-lr${j}`, blob }, set.s[j])); } return out; }
  async ivw(set, uid) { const out = []; $('#sub').textContent = TASK.iv; $('#pg').innerHTML = `<div class="center"><h2>Listen to the interviewer</h2></div>`; await this.listen(set.id + '_i'); for (let j = 0; j < set.q.length; j++) { $('#pos').textContent = `${j + 1} / 4`; $('#pg').innerHTML = `<div class="center"><h2 id="hd">Listen to the question</h2><div id="cap"></div></div>`; await this.listen(`${set.id}_${j}`); await this.beep(); $('#hd').textContent = 'Answer the question'; const blob = await this.capture(TIME.iv); out.push(this.job({ t: 'iv', id: set.id, j, rec: `${uid}-iv${j}`, blob }, set.q[j])); } return out; }
  async S(m, uid) {
    await this.intro('Speaking', 'Speaking', '<p>Two tasks, about 8 minutes, with <b>no preparation time</b>. Speak after the tone. Recording stops by itself.</p><p class="mute">Your answers are analyzed on this computer while you continue.</p>');
    this.shell('Speaking'); const a = await this.lr(this.pool[m.S.lr], uid);
    await this.intro('Speaking', TASK.iv, '<p>An interviewer asks four questions. You have <b>45 seconds</b> for each answer.</p>'); this.shell('Speaking'); const b = await this.ivw(this.pool[m.S.iv], uid);
    this.shell('Speaking', 'Analysis'); const all = [...a, ...b], out = []; for (let i = 0; i < all.length; i++) { $('#pg').innerHTML = `<div class="center"><h2>Analyse de tes réponses</h2><p class="mute">${i} sur ${all.length} terminées. ${A.E.state === 'loading' ? 'Le moteur vocal finit de se charger.' : 'Cela peut prendre une à deux minutes.'}</p><div class="prog"><i style="width:${100 * i / all.length}%"></i></div></div>`; out.push(await this.w(all[i].pend)); }
    return { items: out };
  }
}
const lcEq = (a, b) => a.join(' ').toLowerCase() === b.join(' ').toLowerCase();
export function digest(t, target, r) {
  const d = { text: r.text, err: r.error || undefined, silent: r.silent, pron: r.pron?.score ?? null, flu: r.pros?.fluency ?? null, into: r.pros?.intonation ?? null, stress: r.pros?.stressScore ?? null, wpm: r.pros?.wpm ?? null, pauses: r.pros?.pauses ?? null, long: r.pros?.long ?? null, range: r.pros?.range ?? null };
  if (r.error) d.s = null; else if (t === 'lr') d.s = repeatScore(target, r.text, d.pron).s; else d.s = interviewLocal(r.text, r).s; if (t === 'iv') d.by = 'local'; return d;
}
