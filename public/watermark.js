const ZERO_WIDTH_PATTERN = /[\u200B-\u200D\uFEFF]/gu;

export const DEFAULT_OPTIONS = Object.freeze({
  removeZeroWidth: true,
  normalizeNfkc: true
});

export function countCharacters(text) {
  return Array.from(text).length;
}

export function removeZeroWidthCharacters(text) {
  let removedCount = 0;
  const value = text.replace(ZERO_WIDTH_PATTERN, () => {
    removedCount += 1;
    return '';
  });

  return { value, removedCount };
}

export function cleanText(text, options = DEFAULT_OPTIONS) {
  if (typeof text !== 'string') {
    throw new TypeError('text 必须是字符串');
  }

  const settings = { ...DEFAULT_OPTIONS, ...options };
  const originalCharacters = countCharacters(text);
  let value = text;
  let removedCount = 0;

  if (settings.removeZeroWidth) {
    const removal = removeZeroWidthCharacters(value);
    value = removal.value;
    removedCount = removal.removedCount;
  }

  const beforeNormalization = value;
  if (settings.normalizeNfkc) {
    value = value.normalize('NFKC');
  }

  return {
    value,
    stats: {
      changed: value !== text,
      removedCount,
      normalizationChanged: value !== beforeNormalization,
      originalCharacters,
      resultCharacters: countCharacters(value)
    }
  };
}
