// /.netlify/functions/recount
// 管理画面からの POST を受けて Netlify Build Hook を叩く（CORS/OPTIONS 対応版）

exports.handler = async (event) => {
  // CORS
  const ALLOW_ORIGIN =
    process.env.CORS_ORIGIN || '*'; // 必要なら https://kmets-global-stats.netlify.app に固定
  const corsHeaders = {
    'access-control-allow-origin': ALLOW_ORIGIN,
    'access-control-allow-headers': 'x-api-key, authorization, content-type',
    'access-control-allow-methods': 'POST, OPTIONS',
  };

  // 事前フライト
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: corsHeaders };
  }

  try {
    if (event.httpMethod !== 'POST') {
      return {
        statusCode: 405,
        headers: { ...corsHeaders, 'content-type': 'application/json' },
        body: JSON.stringify({ error: 'method not allowed' }),
      };
    }

    // 1) 認証（x-api-key か Authorization: Bearer）
    const adminKey = process.env.ADMIN_API_KEY || '';
    const h = event.headers || {};
    const keyHeader =
      h['x-api-key'] ||
      h['X-Api-Key'] ||
      (h.authorization || h.Authorization || '').replace(/^Bearer\s+/i, '');
    if (!adminKey || keyHeader !== adminKey) {
      return {
        statusCode: 401,
        headers: { ...corsHeaders, 'content-type': 'application/json' },
        body: JSON.stringify({ error: 'unauthorized' }),
      };
    }

    // 2) Build Hook 先
    const hook = process.env.BUILD_HOOK_URL;
    if (!hook) {
      return {
        statusCode: 500,
        headers: { ...corsHeaders, 'content-type': 'application/json' },
        body: JSON.stringify({ error: 'BUILD_HOOK_URL not set' }),
      };
    }

    // 3) Build Hook を POST
    const res = await fetch(hook, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ reason: 'recount from admin', ts: Date.now() }),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return {
        statusCode: 502,
        headers: { ...corsHeaders, 'content-type': 'application/json' },
        body: JSON.stringify({
          error: 'build hook failed',
          status: res.status,
          body: text,
        }),
      };
    }

    // 4) 成功
    return {
      statusCode: 200,
      headers: { ...corsHeaders, 'content-type': 'application/json' },
      body: JSON.stringify({ ok: true, buildHookStatus: res.status }),
    };
  } catch (e) {
    return {
      statusCode: 500,
      headers: { ...corsHeaders, 'content-type': 'application/json' },
      body: JSON.stringify({ error: String(e?.message || e) }),
    };
  }
};