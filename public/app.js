import { cleanText, countCharacters } from './watermark.js';

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const EXAMPLE_TEXT = '这\u200B是\u200C一\u200D段带有零宽字符的文字。\n兼容异码示例：ＡＩ ｗａｔｅｒｍａｒｋ、①、ﬂower。';

const elements = {
  source: document.querySelector('#source-text'),
  result: document.querySelector('#result-text'),
  removeZeroWidth: document.querySelector('#remove-zero-width'),
  normalizeNfkc: document.querySelector('#normalize-nfkc'),
  inputCount: document.querySelector('#input-count'),
  removedCount: document.querySelector('#removed-count'),
  normalizationStatus: document.querySelector('#normalization-status'),
  resultStatus: document.querySelector('#result-status'),
  clearInput: document.querySelector('#clear-input'),
  loadExample: document.querySelector('#load-example'),
  copyResult: document.querySelector('#copy-result'),
  copyLabel: document.querySelector('#copy-label'),
  downloadResult: document.querySelector('#download-result'),
  fileButton: document.querySelector('#file-button'),
  fileInput: document.querySelector('#file-input'),
  toast: document.querySelector('#toast')
};

let toastTimer;

function processText() {
  const source = elements.source.value;
  const result = cleanText(source, {
    removeZeroWidth: elements.removeZeroWidth.checked,
    normalizeNfkc: elements.normalizeNfkc.checked
  });

  elements.result.value = result.value;
  elements.inputCount.textContent = `${countCharacters(source).toLocaleString('zh-CN')} 字符`;
  elements.removedCount.textContent = result.stats.removedCount.toLocaleString('zh-CN');
  elements.normalizationStatus.textContent = result.stats.normalizationChanged
    ? '已应用兼容归一化'
    : '未发生兼容归一化';

  const hasText = source.length > 0;
  elements.copyResult.disabled = !hasText;
  elements.downloadResult.disabled = !hasText;

  if (!hasText) {
    setResultStatus('idle', '等待输入');
  } else if (result.stats.changed) {
    setResultStatus('cleaned', '已完成清理');
  } else {
    setResultStatus('unchanged', '文本已是干净状态');
  }
}

function setResultStatus(state, label) {
  elements.resultStatus.dataset.state = state;
  elements.resultStatus.lastChild.textContent = label;
}

function showToast(message, state = 'success') {
  window.clearTimeout(toastTimer);
  elements.toast.textContent = message;
  elements.toast.dataset.state = state;
  elements.toast.classList.add('is-visible');
  toastTimer = window.setTimeout(() => {
    elements.toast.classList.remove('is-visible');
  }, 2400);
}

async function copyResult() {
  try {
    await navigator.clipboard.writeText(elements.result.value);
    elements.copyLabel.textContent = '已复制';
    showToast('清理结果已复制到剪贴板');
    window.setTimeout(() => {
      elements.copyLabel.textContent = '复制结果';
    }, 1800);
  } catch {
    elements.result.focus();
    elements.result.select();
    showToast('无法自动复制，请按 Ctrl/Cmd + C', 'error');
  }
}

function downloadResult() {
  const blob = new Blob([elements.result.value], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'cleaned-text.txt';
  anchor.click();
  URL.revokeObjectURL(url);
}

async function importFile(file) {
  if (!file) return;

  if (file.size > MAX_FILE_SIZE) {
    showToast('文件超过 5 MB，请选择更小的文本文件', 'error');
    return;
  }

  try {
    elements.source.value = await file.text();
    processText();
    elements.source.focus();
    showToast(`已导入 ${file.name}`);
  } catch {
    showToast('文件读取失败，请确认它是 UTF-8 文本', 'error');
  } finally {
    elements.fileInput.value = '';
  }
}

elements.source.addEventListener('input', processText);
elements.removeZeroWidth.addEventListener('change', processText);
elements.normalizeNfkc.addEventListener('change', processText);
elements.clearInput.addEventListener('click', () => {
  elements.source.value = '';
  processText();
  elements.source.focus();
});
elements.loadExample.addEventListener('click', () => {
  elements.source.value = EXAMPLE_TEXT;
  processText();
  elements.source.focus();
});
elements.copyResult.addEventListener('click', copyResult);
elements.downloadResult.addEventListener('click', downloadResult);
elements.fileButton.addEventListener('click', () => elements.fileInput.click());
elements.fileInput.addEventListener('change', (event) => importFile(event.target.files[0]));

processText();
