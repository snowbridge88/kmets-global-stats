// functions/upload.js
import { cors, auth, ok, bad, upsertDaily } from './_util.js';

export default async function handler(request, context) {
  // CORS (OPTIONS preflight)
  const pre = cors(request);
  if (pre) return pre;

  // 訓練アプリ → サーバ投稿はAPIキー必須
  if (!auth(request)) return bad('unauthorized', 401);

  try {
    const body = await request.json().catch(() => null);
    const rows = Array.isArray(body?.rows) ? body.rows : [];
    if (!rows.length) return bad('empty rows', 400);

    const updated = await upsertDaily(rows);
    return ok({ updated }, 200);
  } catch {
    return bad('invalid json', 400);
  }
}