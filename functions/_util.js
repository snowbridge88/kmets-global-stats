// functions/_util.js
import { getStore } from '@netlify/blobs';

/* ===== CORS 共通 ===== */
function resolveAllowedOrigin() {
  // 環境変数: 複数指定可（カンマ区切り）。先頭をAllow-Originに採用
  const env = (process.env.CORS_ORIGIN || '').trim();
  const list = env.split(',').map(s => s.trim()).filter(Boolean);
  return list[0] || 'https://ai-emergency-training.netlify.app'; // ← 訓練アプリURLをデフォルトに
}
function corsHeaders(extra = {}) {
  const origin = resolveAllowedOrigin();
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'content-type, x-api-key, authorization',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
    ...extra,
  };
}
export function withCORS(res) {
  const h = new Headers(res.headers || {});
  for (const [k, v] of Object.entries(corsHeaders())) h.set(k, v);
  return new Response(res.body, { status: res.status, headers: h });
}

/* ===== レスポンス ===== */
export function ok(json = {}, status = 200) {
  return withCORS(
    new Response(JSON.stringify(json), {
      status,
      headers: { 'content-type': 'application/json' },
    })
  );
}
export function bad(msg = 'bad request', code = 400) {
  return ok({ error: msg }, code);
}

/* ===== 認証（v1/v2両対応） ===== */
function readHeader(evtOrReq, name) {
  const h = evtOrReq?.headers;
  if (!h) return '';
  if (typeof h.get === 'function') return h.get(name) || h.get(name.toLowerCase()) || '';
  return h[name] || h[name.toLowerCase()] || '';
}
export function auth(evtOrReq) {
  const raw = readHeader(evtOrReq, 'x-api-key') ||
              (readHeader(evtOrReq, 'authorization') || '').replace(/^Bearer\s+/i, '');
  if (!raw || raw !== process.env.ADMIN_API_KEY) return null;
  return raw;
}

/* ===== CORS: OPTIONS 早期返し ===== */
export function cors(evtOrReq) {
  const method = evtOrReq?.httpMethod || evtOrReq?.method || 'GET';
  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders() });
  }
  return null;
}

/* ===== Blobs: upsert / aggregate ===== */
export async function upsertDaily(rows = []) {
  const store = getStore('kmets-stats');
  const grouped = new Map();

  for (const r of rows) {
    if (!r?.day || !r?.anon_id) continue;
    const list = grouped.get(r.day) || [];
    list.push(r);
    grouped.set(r.day, list);
  }

  let updated = 0;
  for (const [day, list] of grouped) {
    const key = `daily/${day}.json`;
    const curText = await store.get(key);
    const cur = curText ? JSON.parse(curText) : {};
    for (const row of list) {
      const id = String(row.anon_id);
      cur[id] = {
        day,
        anon_id: id,
        region: row.region || '',
        minutes: Number(row.minutes || 0),
        trainings: Number(row.trainings || 0),
        head: row.head | 0,
        chest: row.chest | 0,
        abdomen: row.abdomen | 0,
        trauma: row.trauma | 0,
        infection: row.infection | 0,
        misc: row.misc | 0,
      };
      updated++;
    }
    await store.set(key, JSON.stringify(cur));
  }
  return updated;
}

export async function aggregate({ from, to, region }) {
  const store = getStore('kmets-stats');
  const { blobs = [] } = await store.list({ prefix: 'daily/' }); // ← objectsではなくblobs

  const inRange = blobs.filter(obj => {
    const day = obj.key.replace('daily/', '').replace('.json', '');
    return (!from || day >= from) && (!to || day <= to);
  });

  const out = {
    range: { from, to },
    total: { minutes: 0, trainings: 0 },
    byDay: {}, // { [day]: { minutes, trainings } }
    byCat: { head: 0, chest: 0, abdomen: 0, trauma: 0, infection: 0, misc: 0 },
    byRegion: {}   // 追加: regionCode -> trainings（全国時に使う）
  };

  for (const obj of inRange) {
    const day = obj.key.slice(6, 16); // 'daily/'.length === 6
    const mapText = await store.get(obj.key);
    if (!mapText) continue;
    const perDay = JSON.parse(mapText); // { anon_id: rec, ... }

    for (const rec of Object.values(perDay)) {
      if (region && rec.region !== region) continue;

      out.byDay[day] ||= { minutes: 0, trainings: 0 };
      out.byDay[day].minutes   += Number(rec.minutes || 0);
      out.byDay[day].trainings += Number(rec.trainings || 0);
      out.total.minutes        += Number(rec.minutes || 0);
      out.total.trainings      += Number(rec.trainings || 0);

      for (const k of ['head', 'chest', 'abdomen', 'trauma', 'infection', 'misc']) {
        out.byCat[k] += Number(rec[k] || 0);
      }
      // 地域別（※地域フィルタが無い＝全国集計のときに有効値が入る）
      const r = rec.region || '';
      if (!region) { // 全国表示時のみカウント（地域指定時に byRegion は空でOK）
        out.byRegion[r] = (out.byRegion[r]||0) + Number(rec.trainings||0);
      }
    }
  }
  return out;
}