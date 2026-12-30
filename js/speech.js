import { S, save } from './store.js';
export const E = { state: 'off', prog: {}, err: '', info: null }; const subs = new Set();
export const onEngine = f => { subs.add(f); return () => subs.delete(f); }; const tell = () => subs.forEach(f => f());
let W, n = 0; const wait = new Map();
export function loadEngine() {
  if (E.state === 'loading' || E.state === 'ready') return;
  E.state = 'loading'; E.err = ''; E.prog = {}; W?.terminate(); W = new Worker(new URL('./speech-worker.js', import.meta.url), { type: 'module' });
  W.onmessage = ({ data: d }) => {
    if (d.type === 'progress') E.prog[d.k] = [d.n, d.tot];
    if (d.type === 'ready') { E.state = 'ready'; E.info = d; try { localStorage.setItem('mockstudio.engine', '1'); } catch {} }
    if (d.type === 'error') { E.state = 'error'; E.err = d.msg; for (const [, f] of wait) f({ text: '', error: d.msg }); wait.clear(); }
    if (d.type === 'result') { wait.get(d.id)?.(d.r); wait.delete(d.id); }
    tell();
  };
  W.onerror = e => { E.state = 'error'; E.err = e.message || 'Le module vocal n’a pas pu démarrer.'; for (const [, f] of wait) f({ text: '', error: E.err }); wait.clear(); tell(); };
  W.postMessage({ type: 'load', cfg: { gpu: S.set.gpu, ...(window.MOCK_CFG || {}) } }); tell();
}
export async function analyse(blob, target) {
  if (E.state === 'off' || E.state === 'error') loadEngine();
  let wave; try { wave = await to16k(blob); } catch { return { text: '', silent: true }; }
  const id = ++n; return new Promise(ok => { wait.set(id, ok); W.postMessage({ type: 'analyse', id, wave, target }, [wave.buffer]); });
}
export async function to16k(blob) {
  const c = new OfflineAudioContext(1, 16000, 16000), b = await c.decodeAudioData(await blob.arrayBuffer());
  if (b.numberOfChannels === 1) return b.getChannelData(0).slice();
  const o = new OfflineAudioContext(1, b.length, 16000), s = o.createBufferSource(); s.buffer = b; s.connect(o.destination); s.start(); return (await o.startRendering()).getChannelData(0).slice();
}
export async function wavB64(blob) {
  const x = await to16k(blob), v = new DataView(new ArrayBuffer(44 + x.length * 2)), w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + x.length * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, x.length * 2, true);
  x.forEach((s, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true)); const u = new Uint8Array(v.buffer); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s);
}
/* Micro */
let stream, ctx, an;
export async function openMic() {
  if (stream?.getAudioTracks()[0]?.readyState === 'live') return true;
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Ce navigateur ne donne pas accès au micro. Utilise Chrome ou Edge à jour.');
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) { throw new Error(e.name === 'NotAllowedError' ? 'Micro refusé. Clique sur l’icône à gauche de l’adresse du site, autorise le micro, puis réessaie.' : e.name === 'NotFoundError' ? 'Aucun micro détecté. Branche ou active un micro, puis réessaie.' : 'Micro indisponible (' + e.name + '). Ferme les autres applications qui l’utilisent.'); }
  ctx ||= new AudioContext(); await ctx.resume(); an = ctx.createAnalyser(); an.fftSize = 1024; ctx.createMediaStreamSource(stream).connect(an); return true;
}
export const closeMic = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; };
export function level() { if (!an) return 0; const b = new Float32Array(an.fftSize); an.getFloatTimeDomainData(b); let m = 0; for (const v of b) m = Math.max(m, Math.abs(v)); return m; }
export function record() {
  const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(m => MediaRecorder.isTypeSupported(m)), r = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : {}), ch = [];
  r.ondataavailable = e => e.data.size && ch.push(e.data); r.start(250);
  return { stop: () => new Promise(ok => { r.onstop = () => ok(new Blob(ch, { type: r.mimeType })); r.state === 'inactive' ? ok(new Blob(ch, { type: r.mimeType })) : r.stop(); }) };
}
/* Lecture */
let cur;
export const stopAudio = () => { if (cur) { cur.pause(); cur.done?.(); cur = null; } };
export function play(src, { from = 0, to = 0 } = {}) {
  stopAudio(); const url = src instanceof Blob ? URL.createObjectURL(src) : src, a = new Audio(url); cur = a; a.volume = S.set.vol;
  return new Promise((ok, no) => { let iv; a.done = () => { clearInterval(iv); src instanceof Blob && URL.revokeObjectURL(url); ok(); }; a.onended = a.done; a.onerror = () => { clearInterval(iv); no(new Error('Audio introuvable')); };
    const go = () => { if (from) a.currentTime = from; a.play().catch(no); if (to) iv = setInterval(() => { if (a.currentTime >= to) { a.pause(); a.done(); } }, 15); };
    a.readyState >= 1 ? go() : (a.onloadedmetadata = go); });
}
export const clip = id => `audio/${id}.mp3`;
export function sayWord(w) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(w); u.lang = 'en-US'; u.voice = speechSynthesis.getVoices().find(v => v.lang === 'en-US') || null; u.rate = .85; speechSynthesis.speak(u); return new Promise(r => { u.onend = u.onerror = r; }); } catch { return Promise.resolve(); } }
