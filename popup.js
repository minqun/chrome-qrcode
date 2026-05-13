// Override the library's default Latin-1 byte encoder with UTF-8 so non-ASCII
// text (CJK / emoji) survives the trip through addData().
const utf8Encoder = new TextEncoder();
qrcode.stringToBytes = (s) => Array.from(utf8Encoder.encode(s));

const $ = (id) => document.getElementById(id);
const tabs = document.querySelectorAll('.tab');
const panels = { url: $('panel-url'), text: $('panel-text') };
const urlInput = $('url-input');
const textInput = $('text-input');
const ecSelect = $('ec-level');
const qrEl = $('qr');
const hintEl = $('hint');
const downloadBtn = $('download');
const copyBtn = $('url-copy');
const refreshBtn = $('url-refresh');

let activeTab = 'url';
let renderTimer = null;
let lastCanvas = null;

function setHint(msg, isError) {
  hintEl.textContent = msg || '';
  hintEl.classList.toggle('error', !!isError);
}

function getCurrentText() {
  return (activeTab === 'url' ? urlInput.value : textInput.value).trim();
}

function pickCellSize(count) {
  // Aim for a ~240px QR in the popup, with reasonable bounds.
  const target = 240;
  return Math.max(2, Math.min(10, Math.round(target / (count + 8))));
}

function tryBuildQr(text, ecLevel) {
  // typeNumber 0 lets the library auto-pick the smallest version that fits.
  const qr = qrcode(0, ecLevel);
  qr.addData(text);
  qr.make();
  return qr;
}

function buildQrWithFallback(text, preferredEc) {
  // If text is too long for the requested error-correction level, step down
  // so the user still sees a code instead of an error.
  const order = ['H', 'Q', 'M', 'L'];
  const start = order.indexOf(preferredEc);
  for (let i = start; i < order.length; i++) {
    try {
      return { qr: tryBuildQr(text, order[i]), ec: order[i] };
    } catch (e) {
      if (i === order.length - 1) throw e;
    }
  }
}

function renderQr() {
  const text = getCurrentText();
  qrEl.innerHTML = '';
  lastCanvas = null;
  downloadBtn.disabled = true;

  if (!text) {
    setHint(activeTab === 'url' ? 'No URL available for this tab' : 'Enter some text to generate a QR code');
    return;
  }

  let result;
  try {
    result = buildQrWithFallback(text, ecSelect.value);
  } catch (e) {
    setHint('Text is too long to fit in a QR code', true);
    return;
  }

  const qr = result.qr;
  const count = qr.getModuleCount();
  const cell = pickCellSize(count);
  const margin = 4;
  const size = (count + margin * 2) * cell;

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#000000';
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.isDark(r, c)) {
        ctx.fillRect((c + margin) * cell, (r + margin) * cell, cell, cell);
      }
    }
  }

  qrEl.appendChild(canvas);
  lastCanvas = canvas;
  downloadBtn.disabled = false;

  const fallback = result.ec !== ecSelect.value
    ? ` (auto-lowered to ${result.ec} to fit)`
    : '';
  setHint(`${text.length} chars · ${count}×${count} modules${fallback}`);
}

function scheduleRender() {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(renderQr, 120);
}

function switchTab(name) {
  activeTab = name;
  tabs.forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
  Object.entries(panels).forEach(([k, el]) => el.classList.toggle('active', k === name));
  renderQr();
}

async function loadActiveTabUrl() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    urlInput.value = tab && tab.url ? tab.url : '';
  } catch {
    urlInput.value = '';
  }
}

function downloadPng() {
  if (!lastCanvas) return;
  const dataUrl = lastCanvas.toDataURL('image/png');
  const a = document.createElement('a');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  a.href = dataUrl;
  a.download = `qrcode-${stamp}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

async function copyUrl() {
  const text = urlInput.value.trim();
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    const original = copyBtn.textContent;
    copyBtn.textContent = 'Copied';
    setTimeout(() => { copyBtn.textContent = original; }, 1200);
  } catch {
    setHint('Copy failed — please select the text manually', true);
  }
}

tabs.forEach((t) => t.addEventListener('click', () => switchTab(t.dataset.tab)));
urlInput.addEventListener('input', scheduleRender);
textInput.addEventListener('input', scheduleRender);
ecSelect.addEventListener('change', renderQr);
downloadBtn.addEventListener('click', downloadPng);
copyBtn.addEventListener('click', copyUrl);
refreshBtn.addEventListener('click', async () => {
  await loadActiveTabUrl();
  renderQr();
});

(async function init() {
  await loadActiveTabUrl();
  renderQr();
})();
