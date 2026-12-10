import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const dist = new URL('../dist/', import.meta.url);
const homepage = readFileSync(new URL('index.html', dist), 'utf8');

test('Astro 首页提供工具箱入口，并加载带哈希的样式、脚本和图标', () => {
  assert.match(homepage, /<a\b[^>]*\bhref="https:\/\/ruixxx\.com\/"/u);
  assert.doesNotMatch(homepage, /<style\b|<script\b(?![^>]*\bsrc=)/iu);

  const assets = [...homepage.matchAll(/(?:href|src)="(\/_astro\/[^"]+\.([\w]+))"/gu)];
  assert.deepEqual(new Set(assets.map(([, , extension]) => extension)), new Set(['svg', 'css', 'js']));
  for (const [, path] of assets) {
    assert.match(path, /^\/_astro\/[^/]+\.[\w-]+\.(?:svg|css|js)$/u);
    assert.ok(existsSync(new URL('.' + path, dist)), path);
  }
});

test('三个域名均绑定到 Worker，页面和站点地图使用新主域名', () => {
  const canonical = 'https://text-cleaner.ruixxx.com/';
  const sitemap = readFileSync(new URL('sitemap.xml', dist), 'utf8');
  const robots = readFileSync(new URL('robots.txt', dist), 'utf8');
  const wrangler = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
  const hosts = wrangler.routes.filter((route) => route.custom_domain).map((route) => route.pattern);

  for (const host of [new URL(canonical).hostname, 'rm.ai.ruixxx.com', 'aiclean.ruixxx.com']) {
    assert.ok(hosts.includes(host), host);
  }
  assert.ok(homepage.includes(`<link rel="canonical" href="${canonical}">`));
  assert.ok(homepage.includes(`<meta property="og:url" content="${canonical}">`));
  assert.deepEqual([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/gu)].map(([, url]) => url), [canonical]);
  assert.ok(robots.includes(`Sitemap: ${canonical}sitemap.xml`));
});
