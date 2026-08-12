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
