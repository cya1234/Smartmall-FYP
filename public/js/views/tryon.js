// js/views/tryon.js — virtual try-on (simulated diffusion) + private friend voting.
import { postJSON, getJSON } from '../api.js';
import { toast, hexA, esc, pName, t, isZh, mediaInner } from '../ui.js';
import { loadPhoto, savePhoto, toStorableDataUrl, clearPhoto } from '../closetPhoto.js';

export function render(root, ctx) {
  // The demo garment set is curated in data/tryon-garments.json and served by
  // /api/tryon/garments: a short, hand-picked list rather than every garment, because
  // try-on quality depends on the input photo.
  let garments = [];
  let demoCategories = [];
  let garment = null;

  root.innerHTML = `
    <section class="container">
      <h1 class="section-title">${esc(t('feat.tryon.t'))}</h1>
      <p class="section-sub">${esc(t('feat.tryon.d'))} · ${esc(t('sv.sub'))}</p>

      <div class="tryon-layout">
        <div>
          <div class="canvas-stage" id="stage">
            <canvas id="tryon-canvas" class="hidden"></canvas>
            <img id="tryon-result" class="hidden" alt=""
                 style="border-radius:inherit" />
            <div class="placeholder" id="stage-placeholder">
              <div style="font-size:3rem">🧍</div>
              <p><strong>${esc(t('tryon.uploadTitle'))}</strong></p>
              <p class="muted small">${esc(isZh() ? "建議：正面、腰部以上半身、光線均勻" : "Tip: front-facing, waist-up, even lighting" )}</p>
              <button class="btn btn-ghost" id="upload-btn">📷 ${esc(t('tryon.uploadTitle'))}</button>
              <input type="file" id="photo-input" accept="image/*" class="hidden" />
              <button class="btn btn-ghost hidden" id="delete-photo" style="margin-top:8px">🗑 ${esc(t('tryon.deletePhoto'))}</button>
              <p class="tryon-privacy">🔒 ${esc(t('tryon.privacy'))}</p>
              <p class="muted small" style="margin:14px 0 6px">${esc(t('tryon.orSample'))}</p>
              <div class="sample-people" id="sample-people"></div>
            </div>
            <div class="placeholder hidden" id="stage-loading" style="position:absolute;inset:0;background:rgba(255,255,255,0.88);display:flex;flex-direction:column;align-items:center;justify-content:center">
              <span class="spinner dark" style="width:28px;height:28px"></span>
              <p class="muted">${esc(t('common.loading'))}</p>
            </div>
          </div>
          <div class="muted small" id="tryon-note" style="margin-top:10px"></div>
          <p class="muted small" style="margin:6px 0 0;font-size:0.75rem">ℹ️ ${esc(t('tryon.caveat'))}</p>

          <div class="card" style="margin-top:16px">
            <h3 style="margin-top:0">${esc(t('sv.title'))}</h3>
            <p class="muted small" style="margin:0 0 12px">${esc(isZh()
              ? '把這個試穿造型發到動態牆，讓其他已登入的用戶投票給你意見。'
              : 'Post this try-on look to the feed so other signed-in users can vote on it.')}</p>
            <button class="btn btn-accent btn-block" id="sv-share" style="margin-top:14px">${esc(t('sv.share'))}</button>
          </div>
        </div>

        <div>
          <h3 style="margin:0 0 6px">${esc(t('tryon.demoTitle'))}</h3>
          <p class="muted small" style="margin:0 0 12px">${esc(t('tryon.demoSub'))}</p>
          <div id="demo-garments"><div class="muted small">${esc(t('common.loading'))}</div></div>
        </div>
      </div>

    </section>
  `;

  const canvas = root.querySelector('#tryon-canvas');
  const placeholder = root.querySelector('#stage-placeholder');
  const loading = root.querySelector('#stage-loading');
  const note = root.querySelector('#tryon-note');
  const resultImg = root.querySelector('#tryon-result');
  const photoInput = root.querySelector('#photo-input');

  let photo = null;
  root.querySelector('#upload-btn').addEventListener('click', () => photoInput.click());
  photoInput.addEventListener('change', () => { if (photoInput.files.length) loadPhoto(photoInput.files[0]); });

  function loadPhoto(file) {
    if (!file.type.startsWith('image/')) { toast(isZh() ? '請選擇圖片檔' : 'Please choose an image'); return; }
    const reader = new FileReader();
    reader.onload = (e) => applyPhotoSrc(e.target.result);
    reader.readAsDataURL(file);
  }

  /** Turn a loaded image source into the current photo, whichever way it arrived. */
  function applyPhotoSrc(src) {
    const img = new Image();
    img.onload = () => {
      photo = img;
      placeholder.classList.add('hidden');
      // A new photo invalidates any previous CatVTON result.
      resultImg.classList.add('hidden');
      resultImg.removeAttribute('src');
      canvas.classList.remove('hidden');
      drawPreview();
      // Remember the photo for the virtual closet, downscaled to fit storage.
      try { savePhoto(toStorableDataUrl(img)); } catch { /* quota or private mode */ }
      setDeleteVisible(true);
      toast(isZh() ? '照片已載入，選擇服飾即可試穿' : 'Photo loaded — pick a garment');
    };
    img.src = src;
  }

  // Sample people: a visitor can try the feature without photographing themselves,
  // which matters at a demo table and for anyone unwilling to upload a selfie.
  async function loadSamples() {
    const host = root.querySelector('#sample-people');
    if (!host) return;
    try {
      const list = await getJSON('/assets/persons/persons.json');
      host.innerHTML = list.map((p) => `
        <button class="sample-person" data-file="${esc(p.file)}" title="${esc(isZh() ? p.zh : p.en)}">
          <img src="/assets/persons/${esc(p.file)}" alt="${esc(isZh() ? p.zh : p.en)}" loading="lazy" />
        </button>`).join('');
      host.querySelectorAll('[data-file]').forEach((b) => b.addEventListener('click', async () => {
        const url = `/assets/persons/${b.dataset.file}`;
        try {
          const r = await fetch(url);
          const blob = await r.blob();
          const reader = new FileReader();
          reader.onload = (e) => applyPhotoSrc(e.target.result);
          reader.readAsDataURL(blob);
        } catch {
          toast(isZh() ? '載入範例失敗' : 'Could not load the sample');
        }
      }));
    } catch {
      host.innerHTML = '';
    }
  }
  loadSamples();

  function drawPreview() {
    if (!photo || !garment) return;
    const maxW = 460;
    const scale = Math.min(1, maxW / photo.width);
    canvas.width = photo.width * scale;
    canvas.height = photo.height * scale;
    const c = canvas.getContext('2d');
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.drawImage(photo, 0, 0, canvas.width, canvas.height);

    const cx = canvas.width / 2;
    const cy = canvas.height * 0.58;
    const r = Math.min(canvas.width, canvas.height) * 0.34;
    c.save();
    c.globalCompositeOperation = 'overlay';
    const grad = c.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
    grad.addColorStop(0, hexA(garment.color, 0.9));
    grad.addColorStop(1, hexA(garment.color, 0.15));
    c.fillStyle = grad;
    c.beginPath();
    c.ellipse(cx, cy, r, r * 1.15, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();

    c.fillStyle = 'rgba(20,22,34,0.78)';
    const label = `  ${garment.emoji} ${pName(garment)}  `;
    c.font = '600 13px system-ui, sans-serif';
    const w = c.measureText(label).width + 8;
    c.beginPath();
    if (c.roundRect) c.roundRect(12, canvas.height - 42, w, 30, 9); else c.rect(12, canvas.height - 42, w, 30);
    c.fill();
    c.fillStyle = '#fff';
    c.textBaseline = 'middle';
    c.fillText(label, 16, canvas.height - 27);
  }

  async function synthesize() {
    if (!photo) { toast(isZh() ? '請先上傳照片' : 'Upload a photo first'); return; }
    loading.classList.remove('hidden');
    const label = loading.querySelector('p');
    const started = Date.now();
    try {
      const photoData = photo.src;   // the data URL loaded from the file input
      const tick = setInterval(() => {
        const s = Math.round((Date.now() - started) / 1000);
        if (label) {
          label.textContent = isZh()
            ? `正在用 CatVTON 生成試穿效果… ${s}s（首次載入較慢）`
            : `Synthesising with CatVTON… ${s}s (first run is slower)`;
        }
      }, 1000);

      const res = await postJSON('/api/tryon', { productId: garment.id, photo: photoData, steps: 20 });
      clearInterval(tick);

      if (res.engine === 'catvton' && res.image) {
        // Real synthesis: show the generated photo instead of drawing an overlay.
        canvas.classList.add('hidden');
        placeholder.classList.add('hidden');
        resultImg.src = res.image;
        resultImg.classList.remove('hidden');
        note.textContent = `${res.product.name_zh || res.product.name} · CatVTON · ${(res.tookMs / 1000).toFixed(1)}s`;
        return;
      }
      note.textContent = `${res.product.colorName} · ${res.product.material} · ${res.note || ''}`;
      drawPreview();
    } catch {
      toast(t('common.retry'));
    } finally {
      loading.classList.add('hidden');
    }
  }

  // ---- Curated demo garments ----------------------------------------------
  async function loadDemoGarments() {
    const host = root.querySelector('#demo-garments');
    if (!host) return;
    try {
      const d = await getJSON('/api/tryon/garments');
      demoCategories = d.categories || [];
      garments = (d.garments || []).map((g) => {
        const full = ctx.products.find((p) => p.id === g.id) || {};
        return { ...full, id: g.id, category: g.category, note: g.note, verified: g.verified };
      });
      if (!garments.length) throw new Error('empty');
    } catch {
      // Fall back to the old behaviour if the curated list cannot be loaded.
      garments = ctx.products
        .filter((p) => ['Dress', 'Shirt', 'Sweater', 'Jacket', 'Fleece', 'Trousers'].includes(p.subcategory))
        .slice(0, 12)
        .map((p) => ({ ...p, category: 'tops' }));
      demoCategories = [{ id: 'tops', zh: '服飾', en: 'Garments' }];
    }

    const wanted = ctx.state.tryonProduct;
    garment = garments.find((g) => g.id === wanted) || garments[0] || null;
    if (garment) ctx.state.tryonProduct = garment.id;

    host.innerHTML = demoCategories.map((cat) => {
      const items = garments.filter((g) => g.category === cat.id);
      if (!items.length) return '';
      return `<h4 class="demo-cat">${esc(isZh() ? cat.zh : cat.en)}</h4>
        <div class="garment-list" style="grid-template-columns:repeat(3,1fr)">
          ${items.map((g) => `<div class="garment ${g.id === garment?.id ? 'active' : ''}" data-id="${esc(g.id)}">
            <div class="g-emoji">${mediaInner(g, '1.7rem')}</div>
            <div class="g-name">${esc(pName(g))}</div>
            <div class="muted small">${esc(g.colorName || '')}</div>
          </div>`).join('')}
        </div>`;
    }).join('');

    host.querySelectorAll('.garment').forEach((el) =>
      el.addEventListener('click', () => {
        host.querySelectorAll('.garment').forEach((x) => x.classList.remove('active'));
        el.classList.add('active');
        garment = garments.find((g) => g.id === el.dataset.id) || garment;
        ctx.state.tryonProduct = garment.id;
        if (photo) synthesize();
      }));
  }
  loadDemoGarments();

  // ---- Delete the uploaded photo ------------------------------------------
  // The brief requires that a shopper can remove what they uploaded. The photo lives in
  // this browser's storage only (see closetPhoto.js), so removing it means clearing the
  // canvas, the stored copy and any result derived from it.
  const deleteBtn = root.querySelector('#delete-photo');
  function setDeleteVisible(on) {
    if (!deleteBtn) return;
    deleteBtn.classList.toggle('hidden', !on);
  }
  if (deleteBtn) {
    deleteBtn.addEventListener('click', () => {
      photo = null;
      clearPhoto();
      canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
      canvas.classList.add('hidden');
      resultImg.classList.add('hidden');
      resultImg.removeAttribute('src');
      placeholder.classList.remove('hidden');
      note.textContent = '';
      setDeleteVisible(false);
      toast(t('tryon.deleted'));
    });
  }

  // ---- Share to the outfit feed as a poll ---------------------------------
  // The look is posted for real users to vote on (see js/views/feed.js). Without an
  // account the feed refuses the post, so the click sends the user to log in.
  root.querySelector('#sv-share').addEventListener('click', async () => {
    if (!garment) { toast(t('sv.selectGarment')); return; }
    try {
      const r = await postJSON('/api/social/feed', {
        type: 'poll',
        productId: garment.id,
        text: isZh() ? '這件適合我嗎？幫我投票 🙏' : 'Does this suit me? Vote 🙏',
      });
      if (r?.post) {
        toast(isZh() ? '已發到動態牆' : 'Posted to the feed');
        ctx.navigate('/feed');
      } else {
        toast(isZh() ? '發佈失敗' : 'Could not post');
      }
    } catch (err) {
      if (String(err.message).includes('401')) {
        toast(isZh() ? '請先登入再分享' : 'Log in to share');
        ctx.navigate('/login');
      } else {
        toast(isZh() ? '發佈失敗' : 'Could not post');
      }
    }
  });

  // Restore the photo saved by the virtual closet, so a returning shopper can try
  // something on in one click instead of uploading again. Silent: no toast, and a
  // failure just leaves the upload placeholder in place.
  const savedPhoto = loadPhoto();
  if (savedPhoto) {
    const img = new Image();
    img.onload = () => {
      photo = img;
      placeholder.classList.add('hidden');
      canvas.classList.remove('hidden');
      drawPreview();
    };
    img.src = savedPhoto;
  }
}
