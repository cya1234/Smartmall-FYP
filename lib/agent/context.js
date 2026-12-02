// lib/agent/context.js
// Follow-up resolution: let "第二件呢" work without giving the assistant a free-text
// model.
//
// The design constraint that made the assistant trustworthy is that it can only quote
// facts its tools returned. Handing the conversation to a language model would break
// that, so follow-ups are resolved deterministically instead: a reference is rewritten
// into a concrete query that the existing router already understands, and the answer
// still comes from a tool.
//
// What it can do:
//   第二件 / 第2個 / 第一個   -> that product from the previous answer
//   有咩碼 / 幾錢 / 邊度有貨  -> the same question about the last product discussed
//   佢 / 呢件 / this one      -> the last product discussed
// Anything else passes through unchanged.

const ORDINALS = [
  { n: 1, res: [/第\s*一\s*(件|個|款|項)/, /首\s*(件|個|款)/, /第\s*1\s*(件|個|款)/, /\bfirst\b/i] },
  { n: 2, res: [/第\s*二\s*(件|個|款|項)/, /第\s*2\s*(件|個|款)/, /\bsecond\b/i] },
  { n: 3, res: [/第\s*三\s*(件|個|款|項)/, /第\s*3\s*(件|個|款)/, /\bthird\b/i] },
  { n: 4, res: [/第\s*四\s*(件|個|款|項)/, /第\s*4\s*(件|個|款)/, /\bfourth\b/i] },
  { n: 5, res: [/第\s*五\s*(件|個|款|項)/, /第\s*5\s*(件|個|款)/, /\bfifth\b/i] },
  { n: 6, res: [/第\s*六\s*(件|個|款|項)/, /第\s*6\s*(件|個|款)/, /\bsixth\b/i] },
];

// A question that only makes sense against something already mentioned.
const FOCUS = [
  { focus: 'size', res: [/有咩碼/, /咩碼/, /甚麼尺碼/, /什麼尺碼/, /有(沒有|冇|無)碼/, /sizes?/i, /quantity of size/i] },
  { focus: 'price', res: [/幾錢/, /幾多錢/, /咩價/, /價格/, /價錢/, /how much/i, /price/i] },
  { focus: 'stock', res: [/邊度有/, /有(沒有|冇|無)貨/, /邊間店/, /庫存/, /in stock/i, /which store/i] },
];

const PRONOUNS = [/^佢/, /呢件/, /呢個/, /這件/, /這個/, /^that one/i, /^this one/i, /^it$/i];

/** The last list of products the assistant offered, newest first. */
function lastProducts(history = []) {
  for (let i = history.length - 1; i >= 0; i--) {
    const h = history[i];
    if (h && h.role === 'bot' && Array.isArray(h.products) && h.products.length) {
      return h.products;
    }
  }
  return [];
}

function ordinalOf(query) {
  for (const o of ORDINALS) {
    if (o.res.some((re) => re.test(query))) return o.n;
  }
  return null;
}

function focusOf(query) {
  for (const f of FOCUS) {
    if (f.res.some((re) => re.test(query))) return f.focus;
  }
  return null;
}

/**
 * Rewrite a follow-up into a standalone query.
 * Returns { query, usedContext } — `usedContext` is false when nothing was rewritten,
 * which the caller reports so the UI can be honest about what happened.
 */
export function resolveFollowUp(query, history = [], lang = 'zh') {
  const q = String(query || '').trim();
  if (!q || !Array.isArray(history) || !history.length) {
    return { query: q, usedContext: false, reason: null };
  }

  const products = lastProducts(history);
  if (!products.length) return { query: q, usedContext: false, reason: null };

  const name = (p) => (lang === 'en' ? (p.name || p.name_zh) : (p.name_zh || p.name));

  // "第二件" -> talk about that one
  const n = ordinalOf(q);
  if (n && products[n - 1]) {
    const p = products[n - 1];
    const focus = focusOf(q);
    const rewritten = focus === 'size' ? `${name(p)} 有咩碼`
      : focus === 'price' ? `${name(p)} 幾錢`
        : focus === 'stock' ? `邊度有 ${name(p)}`
          : `${name(p)}`;
    return { query: rewritten, usedContext: true, reason: `ordinal:${n}`, productId: p.id };
  }

  // "有咩碼" with no subject -> the last product discussed
  const focus = focusOf(q);
  const isBare = q.length <= 12 || PRONOUNS.some((re) => re.test(q));
  if (focus && isBare) {
    const p = products[0];
    const rewritten = focus === 'size' ? `${name(p)} 有咩碼`
      : focus === 'price' ? `${name(p)} 幾錢`
        : `邊度有 ${name(p)}`;
    return { query: rewritten, usedContext: true, reason: `focus:${focus}`, productId: p.id };
  }

  // "佢呢 / 呢件" -> describe the last one
  if (PRONOUNS.some((re) => re.test(q)) && q.length <= 10) {
    return { query: name(products[0]), usedContext: true, reason: 'pronoun', productId: products[0].id };
  }

  return { query: q, usedContext: false, reason: null };
}
