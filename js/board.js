// 排行榜：localStorage 前 10 + 在线前 50（§10）
const LKEY = 'skydash.local.v1', BKEY = 'skydash.best', NKEY = 'skydash.name';

export function apiBase() {
  const q = new URLSearchParams(location.search).get('api');
  return q || '/api/skydash/';
}
export const getName = () => localStorage.getItem(NKEY) || '';
export const setName = (n) => localStorage.setItem(NKEY, n);
export function getBest() { return +(localStorage.getItem(BKEY) || 0); }
export function getLocal() { try { const a = JSON.parse(localStorage.getItem(LKEY) || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } }
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
/** 记录一局到本地，返回 { best, isNew, localRank } */
export function addLocal(score, level, durationMs) {
  const prevBest = getBest();
  const list = getLocal();
  const entry = { score, level, date: today(), t: Date.now(), durationMs: Math.round(durationMs) };
  list.push(entry);
  list.sort((a, b) => b.score - a.score || a.t - b.t);
  const top = list.slice(0, 10);
  localStorage.setItem(LKEY, JSON.stringify(top));
  const best = Math.max(prevBest, score);
  localStorage.setItem(BKEY, String(best));
  return { best, isNew: score > prevBest && score > 0, entryT: entry.t, localRank: top.indexOf(entry) + 1 };
}
export function cleanName(s) { return String(s || '').replace(/<[^>]*>/g, '').replace(/[<>&"'\u0000-\u001f]/g, '').trim(); }

async function fetchJSON(url, opts = {}, ms = 6000) {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { ...opts, signal: ac.signal, cache: 'no-store' });
    let j = null; try { j = await r.json(); } catch {}
    return { ok: r.ok, status: r.status, j };
  } finally { clearTimeout(t); }
}
export async function submitOnline(payload) { return fetchJSON(apiBase() + 'score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }); }
export async function fetchTop(limit = 50) { return fetchJSON(apiBase() + 'top?limit=' + limit); }
