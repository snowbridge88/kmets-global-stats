// functions/summary.js
import { cors, auth, ok, bad, aggregate } from './_util.js';

export default async function handler(request, context) {
  // CORS (OPTIONS preflight)
  const pre = cors(request);
  if (pre) return pre;

  // 認証（管理者のみ）
  if (!auth(request)) return bad('unauthorized', 401);

  try {
    const url = new URL(request.url);
    const from   = url.searchParams.get('from')   || '';
    const to     = url.searchParams.get('to')     || '';
    const region = url.searchParams.get('region') || '';

    const data = await aggregate({ from, to, region });
    return ok(data, 200);
  } catch (e) {
    return bad('server error', 500);
  }
}