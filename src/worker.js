const REWRITE_PATH = '/api/rewrite';
const REWRITE_MODEL = '@cf/qwen/qwen3-30b-a3b-fp8';
const MAX_REWRITE_CHARACTERS = 5000;
const MAX_REQUEST_BYTES = 30 * 1024;

const NO_STORE_HEADERS = Object.freeze({
  'Cache-Control': 'no-store',
  'CDN-Cache-Control': 'no-store',
  'Cloudflare-CDN-Cache-Control': 'no-store'
});

const SECURITY_HEADERS = Object.freeze({
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY'
});

const REWRITE_SYSTEM_PROMPT = `你是一名严谨的中文文字编辑。请对用户提供的文本进行轻度改写：
1. 保持原意、事实、观点、语气和信息完整，不添加原文没有的结论；
2. 适度替换表达并调整部分句式，避免逐字复述，但不要大幅扩写或缩写；
3. 完整保留数字、日期、金额、比例、人名、地名、机构名、专业术语、网址、代码和引用；
4. 尽量保持原有段落、列表和 Markdown 格式；
5. 直接输出改写后的正文，不解释过程，不添加标题、前言、注释或引号。`;

export function addSecurityHeaders(response) {
  const securedResponse = new Response(response.body, response);

  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    securedResponse.headers.set(name, value);
  }

  return securedResponse;
}

function jsonResponse(body, status = 200, extraHeaders = {}) {
  return addSecurityHeaders(Response.json(body, {
    status,
    headers: {
      ...NO_STORE_HEADERS,
      ...extraHeaders
    }
  }));
}

function countCharacters(text) {
  return Array.from(text).length;
}

function extractRewrittenText(result) {
  const content = result?.choices?.[0]?.message?.content
    ?? result?.response
    ?? result?.result?.response;

  if (typeof content !== 'string') return '';

  return content
    .replace(/<think>[\s\S]*?<\/think>/giu, '')
    .replace(/^```(?:text|markdown)?\s*/iu, '')
    .replace(/\s*```$/u, '')
    .trim();
}

async function parseRewriteRequest(request) {
  const contentType = request.headers.get('Content-Type') ?? '';
  if (!contentType.toLowerCase().startsWith('application/json')) {
    return { error: jsonResponse({ error: '请求格式必须为 JSON' }, 415) };
  }

  const declaredSize = Number(request.headers.get('Content-Length') ?? 0);
  if (declaredSize > MAX_REQUEST_BYTES) {
    return { error: jsonResponse({ error: '请求内容过大' }, 413) };
  }

  let payload;
  try {
    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).byteLength > MAX_REQUEST_BYTES) {
      return { error: jsonResponse({ error: '请求内容过大' }, 413) };
    }
    payload = JSON.parse(rawBody);
  } catch {
    return { error: jsonResponse({ error: '无法解析请求内容' }, 400) };
  }

  if (typeof payload?.text !== 'string') {
    return { error: jsonResponse({ error: '缺少需要改写的文本' }, 400) };
  }

  const text = payload.text.trim();
  if (!text) {
    return { error: jsonResponse({ error: '请输入需要改写的文本' }, 400) };
  }

  if (countCharacters(text) > MAX_REWRITE_CHARACTERS) {
    return { error: jsonResponse({ error: `轻度改写最多支持 ${MAX_REWRITE_CHARACTERS} 字符` }, 413) };
  }

  return { text };
}

async function handleRewrite(request, env) {
  if (request.method !== 'POST') {
    return jsonResponse({ error: '仅支持 POST 请求' }, 405, { Allow: 'POST' });
  }

  const clientAddress = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const rateLimit = await env.REWRITE_RATE_LIMITER.limit({ key: clientAddress });
  if (!rateLimit.success) {
    return jsonResponse({ error: '请求过于频繁，请一分钟后再试' }, 429, { 'Retry-After': '60' });
  }

  const parsedRequest = await parseRewriteRequest(request);
  if (parsedRequest.error) return parsedRequest.error;

  try {
    const result = await env.AI.run(REWRITE_MODEL, {
      messages: [
        { role: 'system', content: REWRITE_SYSTEM_PROMPT },
        { role: 'user', content: parsedRequest.text }
      ],
      max_tokens: 7000,
      temperature: 0.55,
      top_p: 0.85,
      repetition_penalty: 1.08
    });
    const rewrittenText = extractRewrittenText(result);

    if (!rewrittenText) {
      return jsonResponse({ error: '模型没有返回有效文本，请稍后重试' }, 502);
    }

    return jsonResponse({ text: rewrittenText });
  } catch {
    return jsonResponse({ error: '云端改写暂时不可用，请稍后重试' }, 502);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === REWRITE_PATH) {
      return handleRewrite(request, env);
    }

    const { pathname } = url;
    const isHomepage = pathname === '/' || pathname === '/index' || pathname === '/index.html';
    const canRead = request.method === 'GET' || request.method === 'HEAD';
    if (isHomepage && canRead
        && (request.headers.has('If-None-Match') || request.headers.has('If-Modified-Since'))) {
      request = new Request(request);
      request.headers.delete('If-None-Match');
      request.headers.delete('If-Modified-Since');
    }

    const response = addSecurityHeaders(await env.ASSETS.fetch(request));
    const { headers } = response;
    const isHtml = headers.get('Content-Type')?.startsWith('text/html');

    if (isHomepage || isHtml) {
      headers.delete('ETag');
      headers.delete('Last-Modified');
    }

    if (isHomepage || isHtml || !canRead || !(response.ok || response.status === 304)) {
      for (const [name, value] of Object.entries(NO_STORE_HEADERS)) {
        headers.set(name, value);
      }
    } else {
      headers.set('Cache-Control', pathname.startsWith('/_astro/')
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=3600');
    }
    return response;
  }
};
