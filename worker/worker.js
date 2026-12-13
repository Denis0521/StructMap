// StructMap 雲端備份 Worker（與血壓 bp-backup 分開，資料互不干擾）
// KV binding: BACKUP
// POST   /backup           {code, data}        上傳備份（保留最近 7 個舊版本）
// GET    /backup?code=xxx                      下載最新備份
// GET    /backup/versions?code=xxx             列出舊版本時間
// POST   /backup/restore   {code, index}       還原某個舊版本（index 0 = 最近的舊版本）
// DELETE /backup           {code}              刪除備份
const ALLOW = ['https://denis0521.github.io'];
const MAX_BYTES = 2 * 1024 * 1024;
function cors(req) {
  const o = req.headers.get('Origin') || '';
  return {
    'Access-Control-Allow-Origin': ALLOW.includes(o) ? o : ALLOW[0],
    'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  };
}
const json = (req, obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', ...cors(req) } });
async function keyOf(code) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('structmap:' + code));
  return 'sm:' + [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
const validCode = c => typeof c === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(c);
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors(req) });
    if (url.pathname === '/' ) return json(req, { ok: true, service: 'structmap-backup' });
    if (!url.pathname.startsWith('/backup')) return json(req, { error: 'not found' }, 404);
    try {
      if (req.method === 'GET') {
        const code = url.searchParams.get('code') || '';
        if (!validCode(code)) return json(req, { error: 'invalid code' }, 400);
        const raw = await env.BACKUP.get(await keyOf(code), { cacheTtl: 30 });
        if (!raw) return json(req, { error: 'no backup' }, 404);
        const rec = JSON.parse(raw);
        if (url.pathname === '/backup/versions')
          return json(req, { updatedAt: rec.updatedAt, versions: (rec.versions || []).map(v => v.updatedAt) });
        return json(req, { updatedAt: rec.updatedAt, data: rec.data });
      }
      const body = await req.json().catch(() => null);
      if (!body || !validCode(body.code)) return json(req, { error: 'invalid code' }, 400);
      const key = await keyOf(body.code);
      if (req.method === 'DELETE') { await env.BACKUP.delete(key); return json(req, { ok: true }); }
      if (req.method !== 'POST') return json(req, { error: 'method not allowed' }, 405);
      if (url.pathname === '/backup/restore') {
        const raw = await env.BACKUP.get(key, { cacheTtl: 30 });
        if (!raw) return json(req, { error: 'no backup' }, 404);
        const rec = JSON.parse(raw), v = (rec.versions || [])[body.index | 0];
        if (!v) return json(req, { error: 'no such version' }, 404);
        return json(req, { updatedAt: v.updatedAt, data: v.data });
      }
      if (!body.data || typeof body.data !== 'object') return json(req, { error: 'invalid data' }, 400);
      if (JSON.stringify(body.data).length > MAX_BYTES) return json(req, { error: 'too large' }, 413);
      const prevRaw = await env.BACKUP.get(key, { cacheTtl: 30 });
      const versions = [];
      if (prevRaw) {
        const prev = JSON.parse(prevRaw);
        versions.push({ updatedAt: prev.updatedAt, data: prev.data }, ...(prev.versions || []));
      }
      const rec = { updatedAt: new Date().toISOString(), data: body.data, versions: versions.slice(0, 7) };
      // 總量太大時逐步丟棄最舊版本，避免超過 KV 單值上限
      while (JSON.stringify(rec).length > 8 * 1024 * 1024 && rec.versions.length) rec.versions.pop();
      await env.BACKUP.put(key, JSON.stringify(rec), { expirationTtl: 300 * 24 * 3600 });
      return json(req, { ok: true, updatedAt: rec.updatedAt });
    } catch (e) {
      return json(req, { error: 'server error' }, 500);
    }
  },
};
