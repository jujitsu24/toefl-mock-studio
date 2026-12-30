// Reconnaissance (Whisper) et phonétique (wav2vec2, charsiu). Tout reste sur l'ordinateur.
import * as ort from '../vendor/ort/ort.wasm.min.mjs';
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.4.0/dist/transformers.min.js';
import { G2p } from '../vendor/g2p/g2p.js';
import { PhonemizerEn } from '../vendor/g2p/phonemize-en.js';
import { normalizeWave, softmax, phoneScores, prosody, heardTarget } from './score.js';
const here = p => new URL(p, import.meta.url).href;
const ASR = 'onnx-community/whisper-base.en';
const PHONE = 'https://huggingface.co/mnaoizyyy/charsiu-js-models/resolve/d22b7e9b99d5fb2bed3e10fa8014917c2a4403dd/en_w2v2_fc_10ms/model_quantized.onnx';
ort.env.wasm.wasmPaths = here('../vendor/ort/');
env.allowLocalModels = false; env.backends.onnx.wasm.wasmPaths = here('../vendor/hf/');
const threads = self.crossOriginIsolated ? Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)) : 1;
ort.env.wasm.numThreads = threads; env.backends.onnx.wasm.numThreads = threads;
let asr, sess, phon, vocab, ready;
const post = (type, d = {}) => postMessage({ type, ...d });

async function cached(url, label) {
  const c = await caches.open('mock-models-v1'); let r = await c.match(url);
  if (!r) {
    const res = await fetch(url); if (!res.ok) throw new Error(`${label} : HTTP ${res.status}`);
    const tot = +res.headers.get('content-length') || 123e6, rd = res.body.getReader(), ch = []; let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); n += value.length; post('progress', { k: 'phone', n, tot }); }
    const blob = new Blob(ch); try { await c.put(url, new Response(blob)); } catch {} return new Uint8Array(await blob.arrayBuffer());
  }
  return new Uint8Array(await r.arrayBuffer());
}
async function load(cfg) {
  const j = f => fetch(here('../vendor/g2p/' + f)).then(r => r.json());
  const [cmudict, homographs, gv, manifest, bin, ve] = await Promise.all([j('cmudict.json'), j('homographs.json'), j('g2p_vocab.json'), j('g2p_gru.json'), fetch(here('../vendor/g2p/g2p_gru.bin')).then(r => r.arrayBuffer()), j('vocab_en.json')]);
  vocab = ve; phon = new PhonemizerEn(new G2p({ cmudict, homographs, vocab: gv, gru: { manifest, data: new Float32Array(bin) } }), ve);
  const files = {};
  const gpu = cfg.gpu && navigator.gpu && await navigator.gpu.requestAdapter().catch(() => null);
  const opt = d => ({ device: d, dtype: d === 'webgpu' ? { encoder_model: 'fp32', decoder_model_merged: 'q4' } : 'q8', revision: '51eefc0af78b103839eda9e7e4f4186acc6517fe', progress_callback: p => { if (p.status === 'progress') { files[p.file] = [p.loaded, p.total]; const v = Object.values(files); post('progress', { k: 'asr', n: v.reduce((a, b) => a + b[0], 0), tot: v.reduce((a, b) => a + b[1], 0) }); } } });
  const a = pipeline('automatic-speech-recognition', cfg.asr || ASR, opt(gpu ? 'webgpu' : 'wasm')).catch(e => gpu ? pipeline('automatic-speech-recognition', cfg.asr || ASR, opt('wasm')) : Promise.reject(e));
  const m = cached(cfg.phone || PHONE, 'Modèle phonétique').then(b => ort.InferenceSession.create(b, { executionProviders: ['wasm'] }));
  [asr, sess] = await Promise.all([a, m]);
  post('ready', { threads, gpu: !!gpu });
}
const clean = t => t.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
async function analyse({ id, wave, target }) {
  const t = performance.now(); let peak = 0; for (const v of wave) peak = Math.max(peak, Math.abs(v));
  if (peak < .012 || wave.length < 8000) return post('result', { id, r: { text: '', silent: true } });
  const o = await asr(wave, { chunk_length_s: 30, stride_length_s: 5 }); let text = clean(o.text || '');
  // Whisper invente parfois ces formules sur du quasi-silence
  if (/^(you|thank you\.?|thanks for watching[.!]?|bye\.?|\.)$/i.test(text) && peak < .05) text = '';
  if (!text) return post('result', { id, r: { text: '', silent: true } });
  const r = { text }; const { groups, words } = phon.getPhonesAndWords(target && heardTarget(target, text) || text);
  if (words.length) {
    const inp = normalizeWave(wave), { logits } = await sess.run({ [sess.inputNames[0]]: new ort.Tensor('float32', inp, [1, inp.length]) });
    const [, F, V] = logits.dims, P = softmax(logits.data, F, V);
    r.pron = phoneScores(P, F, V, words.map((w, i) => ({ w, ph: groups[i].filter(p => vocab[p.replace(/\d/, '')] !== undefined) })).filter(w => w.ph.length), vocab);
    r.pros = prosody(wave, r.pron);
  }
  r.ms = Math.round(performance.now() - t); post('result', { id, r });
}
let q = Promise.resolve();
onmessage = ({ data: d }) => {
  if (d.type === 'load') { ready = load(d.cfg); ready.catch(e => post('error', { msg: String(e && e.message || e) })); }
  if (d.type === 'analyse') q = q.then(() => ready).then(() => analyse(d)).catch(e => post('result', { id: d.id, r: { text: '', error: String(e && e.message || e) } }));
};
