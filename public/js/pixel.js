// js/pixel.js — Acid Grid + pixel accents: dark-mode toggle + ticker setup.
// Loaded before app.js. Reversible theme layer: light (default) / dark.

const THEME_KEY = 'smartmall-theme';
const root = document.documentElement;

function currentTheme() {
  return root.dataset.theme === 'dark' ? 'dark' : 'light';
}

function syncButton(theme) {
  const btn = document.getElementById('theme-toggle');
  if (!btn) return;
  const dark = theme === 'dark';
  btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
  btn.textContent = dark ? 'LIGHT' : 'DARK';
  btn.title = dark ? 'Light mode / 淺色模式' : 'Dark mode / 深色模式';
  btn.setAttribute('aria-label', dark ? 'Switch to light mode / 切換淺色模式' : 'Switch to dark mode / 切換深色模式');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#0E0E0C' : '#F5F1E6');
}

function applyTheme(theme, persist = true) {
  const next = theme === 'dark' ? 'dark' : 'light';
  if (next === 'dark') root.dataset.theme = 'dark';
  else root.removeAttribute('data-theme');
  if (persist) {
    try { localStorage.setItem(THEME_KEY, next); } catch { /* storage may be blocked */ }
  }
  syncButton(next);
  try { window.dispatchEvent(new CustomEvent('smartmall:theme', { detail: { theme: next } })); } catch { /* older browsers */ }
  return next;
}

function toggleTheme() {
  return applyTheme(currentTheme() === 'dark' ? 'light' : 'dark');
}

function initPixel() {
  syncButton(currentTheme());
  const btn = document.getElementById('theme-toggle');
  if (btn && !btn.dataset.bound) {
    btn.dataset.bound = '1';
    btn.addEventListener('click', toggleTheme);
  }
  // Ticker: duplicate the sequence once so the marquee loops seamlessly.
  const seq = document.querySelector('.acid-ticker .tk');
  if (seq && !seq.dataset.duplicated) {
    seq.innerHTML = seq.innerHTML + seq.innerHTML;
    seq.dataset.duplicated = '1';
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initPixel);
else initPixel();

export { applyTheme, currentTheme, toggleTheme };
