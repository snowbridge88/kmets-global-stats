// /.netlify/functions/recount
// 管理画面からの POST を受けて Netlify Build Hook を叩く

exports.handler = async (event) => {
  try {
    // 1) 認証（管理画面→Function）：x-api-key で照合
    const adminKey = process.env.ADMIN_API_KEY || '';
    const clientKey = event.headers['x-api-key'] || event.headers['X-Api-Key'];
    if (!adminKey || clientKey !== adminKey) {
      return { statusCode: 401, body: JSON.stringify({ error: 'unauthorized' }) };
    }

    // 2) 叩く先（Build Hook）
    const hook = process.env.BUILD_HOOK_URL;
    if (!hook) {
      return { statusCode: 500, body: JSON.stringify({ error: 'BUILD_HOOK_URL not set' }) };
    }

    // 3) Build Hook を起動（POST）
    const res = await fetch(hook, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      // Build Hook は body なしでもOK。メモ程度に付けておくと後でわかりやすい
      body: JSON.stringify({ reason: 'recount from admin', ts: Date.now() })
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return {
        statusCode: 502,
        body: JSON.stringify({ error: 'build hook failed', status: res.status, body: text })
      };
    }

    // 4) 成功レスポンス
    return {
      statusCode: 200,
      body: JSON.stringify({ ok: true, buildHookStatus: res.status })
    };
  } catch (e) {
    return { statusCode: 500, body: JSON.stringify({ error: String(e?.message || e) }) };
  }
};