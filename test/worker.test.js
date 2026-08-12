import test from 'node:test';
import assert from 'node:assert/strict';

import worker, { addSecurityHeaders } from '../src/worker.js';

test('为静态资源响应添加安全头', () => {
  const response = addSecurityHeaders(new Response('ok', {
    headers: { 'Content-Type': 'text/plain' }
  }));

  assert.equal(response.headers.get('Content-Type'), 'text/plain');
  assert.match(response.headers.get('Content-Security-Policy'), /default-src 'self'/);
  assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(response.headers.get('X-Frame-Options'), 'DENY');
});

test('Worker 从 ASSETS 绑定返回静态资源', async () => {
  const request = new Request('https://rm.ai.ruixxx.com/');
  const env = {
    ASSETS: {
      fetch: async (receivedRequest) => {
        assert.equal(receivedRequest, request);
        return new Response('<h1>净字</h1>', {
          headers: { 'Content-Type': 'text/html; charset=utf-8' }
        });
      }
    }
  };

  const response = await worker.fetch(request, env);

  assert.equal(await response.text(), '<h1>净字</h1>');
  assert.equal(response.headers.get('Content-Type'), 'text/html; charset=utf-8');
  assert.equal(response.headers.get('Referrer-Policy'), 'no-referrer');
});

function createRewriteEnvironment({
  allowed = true,
  aiResult = { choices: [{ message: { content: '这是轻度改写后的正文。' } }] },
  aiError = null
} = {}) {
  const calls = [];
  const env = {
    REWRITE_RATE_LIMITER: {
      limit: async ({ key }) => {
        calls.push({ type: 'limit', key });
        return { success: allowed };
      }
    },
    AI: {
      run: async (model, options) => {
        calls.push({ type: 'ai', model, options });
        if (aiError) throw aiError;
        return aiResult;
      }
    }
  };

  return { env, calls };
}

function createRewriteRequest(body, options = {}) {
  return new Request('https://rm.ai.ruixxx.com/api/rewrite', {
    method: options.method ?? 'POST',
    headers: {
      'Content-Type': options.contentType ?? 'application/json',
      'CF-Connecting-IP': options.clientAddress ?? '203.0.113.8'
    },
    body: options.method === 'GET' ? undefined : JSON.stringify(body)
  });
}

test('轻度改写接口调用固定模型并返回正文', async () => {
  const { env, calls } = createRewriteEnvironment({
    aiResult: { choices: [{ message: { content: '<think>过程</think>\n改写后的正文。' } }] }
  });
  const response = await worker.fetch(createRewriteRequest({ text: '需要改写的正文。' }), env);
  const payload = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(payload, { text: '改写后的正文。' });
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.match(response.headers.get('Content-Security-Policy'), /connect-src 'self'/);
  assert.deepEqual(calls[0], { type: 'limit', key: '203.0.113.8' });
  assert.equal(calls[1].model, '@cf/qwen/qwen3-30b-a3b-fp8');
  assert.equal(calls[1].options.messages[1].content, '需要改写的正文。');
  assert.equal(calls[1].options.max_tokens, 7000);
});

test('轻度改写接口拒绝非 POST 请求', async () => {
  const { env, calls } = createRewriteEnvironment();
  const request = new Request('https://rm.ai.ruixxx.com/api/rewrite');
  const response = await worker.fetch(request, env);

  assert.equal(response.status, 405);
  assert.equal(response.headers.get('Allow'), 'POST');
  assert.equal(calls.length, 0);
});

test('轻度改写接口拒绝空文本和超长文本', async () => {
  const emptyEnvironment = createRewriteEnvironment();
  const emptyResponse = await worker.fetch(
    createRewriteRequest({ text: '   ' }),
    emptyEnvironment.env
  );
  assert.equal(emptyResponse.status, 400);
  assert.equal(emptyEnvironment.calls.some((call) => call.type === 'ai'), false);

  const longEnvironment = createRewriteEnvironment();
  const longResponse = await worker.fetch(
    createRewriteRequest({ text: '净'.repeat(5001) }),
    longEnvironment.env
  );
  assert.equal(longResponse.status, 413);
  assert.equal(longEnvironment.calls.some((call) => call.type === 'ai'), false);
});

test('轻度改写接口执行每 IP 限流', async () => {
  const { env, calls } = createRewriteEnvironment({ allowed: false });
  const response = await worker.fetch(createRewriteRequest({ text: '正文' }), env);
  const payload = await response.json();

  assert.equal(response.status, 429);
  assert.equal(response.headers.get('Retry-After'), '60');
  assert.match(payload.error, /请求过于频繁/);
  assert.equal(calls.some((call) => call.type === 'ai'), false);
});

test('轻度改写接口隐藏模型异常', async () => {
  const { env } = createRewriteEnvironment({ aiError: new Error('internal detail') });
  const response = await worker.fetch(createRewriteRequest({ text: '正文' }), env);
  const payload = await response.json();

  assert.equal(response.status, 502);
  assert.deepEqual(payload, { error: '云端改写暂时不可用，请稍后重试' });
});
