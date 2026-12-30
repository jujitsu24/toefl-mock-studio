const K = 'mockstudio.v1';
const D = () => ({ v: 1, attempts: [], lab: [], set: { exam: '2027-01-11', key: '', model: 'gemini-3.8-flash', gpu: false, route: 60, vol: 1 }, mic: null });
export let S = D();
try { const o = JSON.parse(localStorage.getItem(K)); if (o) S = { ...D(), ...o, set: { ...D().set, ...o.set } }; } catch {}
export const save = () => { try { localStorage.setItem(K, JSON.stringify(S)); return true; } catch { return false; } };
export const replace = o => { S = { ...D(), ...o, set: { ...D().set, ...o.set, key: S.set.key } }; save(); };
const db = new Promise((ok, no) => { const r = indexedDB.open('mockstudio', 1); r.onupgradeneeded = () => r.result.createObjectStore('rec'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
db.catch(() => {});
const tx = async (m, f) => { const s = (await db).transaction('rec', m).objectStore('rec'); return new Promise((ok, no) => { const r = f(s); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); };
export const putRec = (id, b) => tx('readwrite', s => s.put(b, id)).catch(() => null);
export const getRec = id => tx('readonly', s => s.get(id)).catch(() => null);
export const delRec = id => tx('readwrite', s => s.delete(id)).catch(() => null);
