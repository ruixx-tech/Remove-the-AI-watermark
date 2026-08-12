import test from 'node:test';
import assert from 'node:assert/strict';

import {
  cleanText,
  countCharacters,
  removeZeroWidthCharacters
} from '../public/watermark.js';

test('删除指定的四类零宽字符', () => {
  const source = '甲\u200B乙\u200C丙\u200D丁\uFEFF戊';
  const result = removeZeroWidthCharacters(source);

  assert.equal(result.value, '甲乙丙丁戊');
  assert.equal(result.removedCount, 4);
});

test('NFKC 还原全角字母、圈字和兼容连字', () => {
  const result = cleanText('ＡＢＣ ① ﬂower', {
    removeZeroWidth: false,
    normalizeNfkc: true
  });

  assert.equal(result.value, 'ABC 1 flower');
  assert.equal(result.stats.normalizationChanged, true);
});

test('同时执行零宽删除与兼容归一化', () => {
  const result = cleanText('Ａ\u200BＩ 水\uFEFF印');

  assert.equal(result.value, 'AI 水印');
  assert.equal(result.stats.removedCount, 2);
  assert.equal(result.stats.changed, true);
});

test('禁用选项后保留原文', () => {
  const source = 'Ａ\u200BＩ';
  const result = cleanText(source, {
    removeZeroWidth: false,
    normalizeNfkc: false
  });

  assert.equal(result.value, source);
  assert.equal(result.stats.changed, false);
  assert.equal(result.stats.removedCount, 0);
  assert.equal(result.stats.normalizationChanged, false);
});

test('不会把跨文字系统的同形字符强行映射', () => {
  const cyrillicA = '\u0430';
  const result = cleanText(cyrillicA);

  assert.equal(result.value, cyrillicA);
});

test('按 Unicode 码点统计字符数', () => {
  assert.equal(countCharacters('A😀中'), 3);
});

test('拒绝非字符串输入', () => {
  assert.throws(() => cleanText(null), {
    name: 'TypeError',
    message: 'text 必须是字符串'
  });
});
