// js/seo.js
// Per-page metadata and structured data.
//
// The site is a single-page app, so the crawler-facing metadata has to be updated by
// hand whenever the route changes: a title, a description, Open Graph tags for link
// previews, a canonical URL, and Product JSON-LD so a search engine can read price and
// availability. Nothing here is generated: every value comes from the catalogue record.
import { isZh } from './ui.js';

const BASE_TITLE = 'SmartMall — 香港時尚網購';

function setMeta(attr, key, value) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', value);
}

function setLink(rel, href) {
  let el = document.head.querySelector(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function setJsonLd(id, data) {
  let el = document.getElementById(id);
  if (!data) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement('script');
    el.type = 'application/ld+json';
    el.id = id;
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(data);
}

/** A product page: title, description, OG, canonical, Product schema. */
export function productSeo(product, { currency = 'HKD', priceText = '' } = {}) {
  if (!product) return;
  const zh = isZh();
  const name = zh ? (product.name_zh || product.name) : product.name;
  const desc = (zh ? product.description_zh : product.description) || name;
  const url = `${location.origin}${location.pathname}${location.hash}`;

  document.title = `${name} · ${product.brand} · SmartMall`;
  setMeta('name', 'description', String(desc).slice(0, 300));
  setMeta('property', 'og:type', 'product');
  setMeta('property', 'og:title', name);
  setMeta('property', 'og:description', String(desc).slice(0, 300));
  setMeta('property', 'og:url', url);
  if (product.image) setMeta('property', 'og:image', location.origin + product.image);
  setMeta('name', 'twitter:card', 'summary_large_image');
  setLink('canonical', url);

  setJsonLd('ld-product', {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name,
    description: String(desc).slice(0, 300),
    sku: product.id,
    brand: { '@type': 'Brand', name: product.brand },
    image: product.image ? [location.origin + product.image] : [],
    color: product.colorName,
    material: product.material,
    aggregateRating: product.reviews
      ? { '@type': 'AggregateRating', ratingValue: product.rating, reviewCount: product.reviews }
      : undefined,
    offers: {
      '@type': 'Offer',
      price: priceText || product.price,
      priceCurrency: currency === 'HKD' ? 'HKD' : 'USD',
      availability: 'https://schema.org/InStock',
      url,
    },
  });
}

/** Everything else: a clean title and description, and no stale product schema. */
export function resetSeo({ title, description } = {}) {
  document.title = title ? `${title} · SmartMall` : BASE_TITLE;
  setMeta('name', 'description', description
    || '場合搭配建議、以圖搜尋、價格趨勢預測、虛擬試穿。香港本地取貨與付款。');
  setMeta('property', 'og:title', document.title);
  setLink('canonical', `${location.origin}${location.pathname}${location.hash}`);
  setJsonLd('ld-product', null);
}
