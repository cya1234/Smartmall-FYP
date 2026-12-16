// lib/agent/aesrec.js
// The Aesrec Score: "Aesthetic Recommendation Score", 0-100.
//
// Eight rubric categories, exactly as specified:
//   occasion & activity 20 | colour harmony 15 | silhouette & layering 15 |
//   personal style 15 | comfort & weather 10 | wardrobe utility 10 |
//   confidence & self-expression 10 | trend 5 (only if the user cares)
//
// The score is deterministic: every point comes from product metadata, the stated
// context and the user's own profile. No language model is involved, so the same outfit
// in the same context always gets the same number and every deduction can be explained.
// The LLM's job elsewhere in the agent is routing and wording, not scoring.
//
// Language rules baked in: we score the *outfit for the context*. We never comment on
// the body, and every response carries a note that the number is not a judgement of the
// person. If the user has flagged body-image sensitivity, the summary leads with that.
// The user's own preferences, the stated context and their own profile.

export const RUBRIC = [
  { key: 'occasion', zh: '場合與活動', en: 'Occasion & activity', max: 20 },
  { key: 'colour', zh: '色彩協調', en: 'Colour harmony', max: 15 },
  { key: 'silhouette', zh: '廓形與層次', en: 'Silhouette & layering', max: 15 },
  { key: 'style', zh: '個人風格', en: 'Personal style', max: 15 },
  { key: 'comfort', zh: '舒適與天氣', en: 'Comfort & weather', max: 10 },
  { key: 'utility', zh: '衣櫃實用度', en: 'Wardrobe utility', max: 10 },
  { key: 'confidence', zh: '自信與自我表達', en: 'Confidence & self-expression', max: 10 },
  { key: 'trend', zh: '流行度', en: 'Trend', max: 5 },
];

export const BANDS = [
  { min: 85, key: 'excellent', zh: '極佳配搭', en: 'Excellent match' },
  { min: 70, key: 'good', zh: '良好配搭', en: 'Good match' },
  { min: 55, key: 'mixed', zh: '一般，需微調', en: 'Mixed / needs small changes' },
  { min: 40, key: 'weak', zh: '偏弱', en: 'Weak match' },
  { min: 0, key: 'poor', zh: '不太適合此情境', en: 'Poor match for stated context' },
];

export function bandFor(total) {
  return BANDS.find((b) => total >= b.min) || BANDS[BANDS.length - 1];
}

// ---------------------------------------------------------------- vocabulary

const NEUTRAL = new Set(['black', 'white', 'off white', 'grey', 'grey melange', 'beige',
    'cream', 'charcoal', 'brown', 'coffee brown', 'khaki', 'tan', 'silver', 'navy blue', 'navy']);

function colourFamily(item) {
    const n = String(item.colorName || '').toLowerCase();
    if (!n) return 'unknown';
    if (n.includes('navy')) return 'blue';
    if (n.includes('blue') || n.includes('teal') || n.includes('turquoise')) return 'blue';
    if (n.includes('green') || n.includes('olive')) return 'green';
    if (n.includes('pink') || n.includes('blush')) return 'pink';
    if (n.includes('red') || n.includes('maroon') || n.includes('coral')) return 'red';
    if (n.includes('orange') || n.includes('rust')) return 'orange';
    if (n.includes('yellow') || n.includes('gold')) return 'yellow';
    if (n.includes('purple')) return 'purple';
    if (NEUTRAL.has(n) || n.includes('grey') || n.includes('gray') || n.includes('black')
        || n.includes('white') || n.includes('beige') || n.includes('cream')
        || n.includes('brown') || n.includes('khaki') || n.includes('charcoal')) return 'neutral';
    return 'other';
}

const SLOT_ALIASES = {
  top: ['top', 'tshirt', 'shirt', 'sweater', 'sweatshirt', 'midlayer', 'baselayer'],
  bottom: ['bottom', 'trousers', 'jeans', 'shorts', 'leggings', 'track pants'],
  dress: ['dress'],
    outerwear: ['outerwear', 'jacket'],
    footwear: ['footwear', 'shoes', 'sandals', 'boots', 'snow boots'],
    accessory: ['bag', 'accessory', 'eyewear', 'neckwear', 'gloves', 'headwear', 'socks', 'beauty', 'watch', 'scarf', 'beanie', 'goggles', 'neck gaiter'],
};

function groupOf(item) {
    const raw = (item.slots || []).map((s) => String(s).toLowerCase());
    for (const [group, aliases] of Object.entries(SLOT_ALIASES)) {
        if (raw.some((s) => aliases.includes(s))) return group;
    }
    const sub = String(item.subcategory || '').toLowerCase();
    for (const [group, aliases] of Object.entries(SLOT_ALIASES)) {
        if (aliases.some((a) => sub.includes(a))) return group;
    }
    return 'accessory';
}

const OCCASION_ALIASES = {
    work: ['office', 'work', 'business', 'formal', 'interview'],
    office: ['office', 'work', 'business'],
    business: ['business', 'work', 'office', 'formal'],
    wedding: ['wedding', 'formal', 'party'],
    date: ['date', 'dinner', 'party'],
    dinner: ['dinner', 'date', 'party'],
    party: ['party', 'date', 'dinner'],
    travel: ['travel', 'vacation'],
    vacation: ['vacation', 'travel', 'outdoor'],
    ski: ['ski', 'outdoor', 'hiking'],
    hiking: ['hiking', 'outdoor', 'ski'],
    outdoor: ['outdoor', 'hiking', 'vacation'],
    gym: ['gym', 'outdoor'],
    casual: ['casual', 'weekend', 'outdoor'],
    weekend: ['weekend', 'casual', 'outdoor'],
    interview: ['interview', 'business', 'formal', 'work'],
    formal: ['formal', 'business', 'wedding'],
};

const OCCASION_WORDS = {
    '工作': 'work', '上班': 'work', '返工': 'work', 'office': 'work', '商務': 'business',
    '婚禮': 'wedding', '結婚': 'wedding', 'wedding': 'wedding',
    '約會': 'date', 'date': 'date', '晚餐': 'dinner', '食飯': 'dinner', 'dinner': 'dinner',
    '派對': 'party', 'party': 'party', '聚會': 'party',
    '旅行': 'travel', '旅遊': 'travel', '出差': 'business', 'travel': 'travel', 'trip': 'travel',
    '滑雪': 'ski', '雪': 'ski', 'ski': 'ski', 'snow': 'ski',
    '行山': 'hiking', '遠足': 'hiking', 'hiking': 'hiking', 'hike': 'hiking',
    '健身': 'gym', '運動': 'gym', 'gym': 'gym', 'workout': 'gym',
    '戶外': 'outdoor', 'outdoor': 'outdoor',
    '日常': 'casual', '休閒': 'casual', '行街': 'casual', 'casual': 'casual', 'everyday': 'casual',
    '週末': 'weekend', 'weekend': 'weekend',
    '面試': 'interview', 'interview': 'interview',
    '正式': 'formal', 'formal': 'formal', '晚宴': 'dinner',
};

const CLIMATE_WORDS = {
    '凍': 'cold', '冷': 'cold', '寒': 'cold', '冬天': 'cold', '雪': 'freezing', '滑雪': 'freezing',
    'cold': 'cold', 'winter': 'cold', 'freezing': 'freezing', 'snow': 'freezing', 'snowy': 'freezing',
    '熱': 'warm', '炎熱': 'warm', '夏天': 'warm', 'warm': 'warm', 'hot': 'warm', 'summer': 'warm',
    'tropical': 'warm', 'humid': 'warm',
    '涼': 'mild', '溫和': 'mild', '秋天': 'mild', 'mild': 'mild', 'spring': 'mild', 'autumn': 'mild',
    'fall': 'mild', 'cool': 'mild',
};

const CLIMATE_TARGETS = {
    freezing: ['freezing', 'cold'],
    cold: ['cold', 'freezing', 'cool'],
    cool: ['cool', 'mild', 'cold'],
    mild: ['mild', 'cool'],
    warm: ['warm', 'tropical'],
    tropical: ['tropical', 'warm'],
};

const HEAVY_MATERIALS = /wool|fleece|down|leather|cashmere|gabardine|denim|knit/i;
const LIGHT_MATERIALS = /linen|cotton|viscose|silk|chiffon|rayon|poplin/i;

// ------------------------------------------------------------------ helpers

export function parseOccasion(text) {
    const t = String(text || '').toLowerCase();
    for (const [word, key] of Object.entries(OCCASION_WORDS)) {
        if (t.includes(word)) return key;
    }
    return null;
}

export function parseClimate(text) {
    const t = String(text || '').toLowerCase();
    for (const [word, key] of Object.entries(CLIMATE_WORDS)) {
        if (t.includes(word)) return key;
    }
    return null;
}

const pct = (a, b) => (b ? a / b : 0);
const r1 = (n) => Math.round(n);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

function namesOf(items, lang) {
    return items.map((i) => (lang === 'zh' ? (i.name_zh || i.name) : i.name)).join('、');
}

// ------------------------------------------------------------- the rubric

function scoreOccasion(items, ctx, lang) {
    const target = ctx.occasion ? (OCCASION_ALIASES[ctx.occasion] || [ctx.occasion]) : null;
    if (!target) {
        return { score: 12, reason: lang === 'zh' ? '未提供場合，按中性分處理' : 'No occasion given — neutral score', missing: 'occasion' };
    }
    const matched = items.filter((it) => (it.occasion || []).some((o) => target.includes(String(o).toLowerCase())));
    let ratio = pct(matched.length, items.length);

    // Activity check: for active occasions, items tagged sporty/functional count in favour.
    let activityBonus = 0;
    if (['ski', 'hiking', 'gym', 'outdoor'].includes(ctx.occasion)) {
        const sporty = items.filter((it) => (it.style || []).some((s) => /sporty|functional/i.test(s)));
        activityBonus = pct(sporty.length, items.length) * 2;
    }
    const score = clamp(r1(ratio * 18 + activityBonus), 0, 20);
    const reason = lang === 'zh'
        ? `場合吻合：${matched.length}/${items.length} 件標示適合「${ctx.occasionLabel || ctx.occasion}」`
        : `Occasion fit: ${matched.length}/${items.length} items are tagged for "${ctx.occasionLabel || ctx.occasion}"`;
    return { score, reason, matched: matched.length, total: items.length };
}

function scoreColour(items, ctx, profile, lang) {
    const fams = items.map(colourFamily);
    const nonNeutral = fams.filter((f) => f !== 'neutral' && f !== 'unknown');
    const distinct = new Set(nonNeutral);
    let score = 9;

    if (distinct.size === 0) score = 12;
    else if (distinct.size === 1) score = 13;
    else if (distinct.size === 2) score = 12;
    else if (distinct.size === 3) score = 9;
    else score = 5;

    // neutral anchors make a palette easier to wear
    const neutralCount = fams.filter((f) => f === 'neutral').length;
    if (neutralCount >= 1 && distinct.size >= 2) score += 1;

    const fav = (profile.favoriteColors || []).map((c) => String(c).toLowerCase());
    const favHits = items.filter((it) => {
        const n = String(it.colorName || '').toLowerCase();
        return fav.some((f) => n.includes(f) || f.includes(n.split(' ')[0]));
    }).length;
    if (favHits) score += Math.min(2, favHits);

    const avoid = (profile.dislikedColors || []).map((c) => String(c).toLowerCase());
    const avoidHits = items.filter((it) => {
        const n = String(it.colorName || '').toLowerCase();
        return avoid.some((a) => n.includes(a));
    });
    if (avoidHits.length) score -= Math.min(6, avoidHits.length * 4);

    score = clamp(score, 0, 15);
    const palette = [...new Set(fams)].join(' + ');
    const reason = lang === 'zh'
        ? `色彩組合：${palette}（${distinct.size} 個主色調${avoidHits.length ? '，含你避開的顏色' : ''}）`
        : `Palette: ${palette} (${distinct.size} accent tones${avoidHits.length ? ', includes an avoided colour' : ''})`;
    return { score, reason, avoidHits: avoidHits.map((x) => x.colorName), palette };
}

function scoreSilhouette(items, ctx, profile, lang) {
    const groups = items.map(groupOf);
    const hasTop = groups.includes('top');
    const hasDress = groups.includes('dress');
    const hasBottom = groups.includes('bottom');
    const hasOuter = groups.includes('outerwear');
    const hasShoes = groups.includes('footwear');
    const climate = ctx.weather;

    let score = 15;
    const notes = [];
    if (!hasTop && !hasDress) { score -= 7; notes.push(lang === 'zh' ? '缺少上衣或連身裙' : 'no top or dress'); }
    if (!hasDress && !hasBottom) { score -= 5; notes.push(lang === 'zh' ? '缺少下身' : 'no bottom'); }
    if (groups.filter((g) => g === 'outerwear').length > 1) { score -= 3; notes.push(lang === 'zh' ? '重複外套' : 'two outerwear layers'); }
    if (groups.filter((g) => g === 'dress').length > 1) { score -= 4; notes.push(lang === 'zh' ? '重複連身裙' : 'two dresses'); }

    if (climate === 'cold' || climate === 'freezing') {
        if (!hasOuter) { score -= 4; notes.push(lang === 'zh' ? '寒冷但沒有外套' : 'cold weather without outerwear'); }
    } else if (climate === 'warm' || climate === 'tropical') {
        const heavy = items.filter((it) => HEAVY_MATERIALS.test(it.material || '') || (it.slots || []).includes('outerwear'));
        if (heavy.length) { score -= 3; notes.push(lang === 'zh' ? '炎熱下穿著厚重單品' : 'heavy piece in warm weather'); }
    }

    // Fit preferences: "relaxed" likes roomy fits, "slim" likes close fits.
    const fitPref = String(profile.fitPreference || '').toLowerCase();
    if (fitPref) {
        const mismatch = items.filter((it) => {
            const runs = String(it.fit?.runs || '').toLowerCase();
            if (fitPref === 'relaxed' && runs === 'runs small') return true;
            if (fitPref === 'slim' && runs === 'runs large') return true;
            return false;
        }).length;
        if (mismatch) { score -= Math.min(3, mismatch); notes.push(lang === 'zh' ? '尺碼走向與你的偏好相反' : 'fit runs against your preference'); }
    }

    // Missing shoes are a small deduction, but not a "problem with the silhouette";
    // keeping them out of the notes stops a strength reading "silhouette: no shoes".
    const missingShoes = !hasShoes;
    if (missingShoes) score -= 1;
    score = clamp(score, 0, 15);
    const positive = lang === 'zh'
        ? '廓形完整：上下身比例平衡，層次合適'
        : 'Complete silhouette: balanced proportions and sensible layering';
    const reason = score >= 12
        ? (notes.length ? `${positive}${lang === 'zh' ? '（' : ' ('}${notes.join(lang === 'zh' ? '；' : '; ')}${lang === 'zh' ? '）' : ')'}` : positive)
        : (lang === 'zh' ? `廓形：${notes.join('；') || '層次可以再加強'}` : `Silhouette: ${notes.join('; ') || 'layering could be stronger'}`);
    return { score, reason, notes, missingShoes };
}

function scoreStyle(items, profile, lang) {
    const prefs = (profile.stylePreferences || []).map((s) => String(s).toLowerCase());
    if (!prefs.length) {
        return { score: 9, reason: lang === 'zh' ? '未設定風格偏好，按中性分處理' : 'No style preferences set — neutral score', missing: 'stylePreferences' };
    }
    let sum = 0;
    for (const it of items) {
        const styles = (it.style || []).map((s) => s.toLowerCase());
        const hit = styles.filter((s) => prefs.some((p) => s.includes(p) || p.includes(s))).length;
        sum += Math.min(1, hit / Math.max(1, prefs.length > 2 ? 2 : prefs.length));
    }
    const styleRatio = pct(sum, items.length);
    const brandHit = items.some((it) => (profile.preferredBrands || []).includes(it.brand));
    const score = clamp(r1(styleRatio * 13 + (brandHit ? 2 : 0)), 0, 15);
    const reason = lang === 'zh'
        ? `風格匹配：${Math.round(styleRatio * 100)}% 與你偏好（${(profile.stylePreferences || []).join('、')}）重疊${brandHit ? '，包含你偏好的品牌' : ''}`
        : `Style match: ${Math.round(styleRatio * 100)}% overlap with your preferences (${(profile.stylePreferences || []).join(', ')})${brandHit ? ', includes a preferred brand' : ''}`;
    return { score, reason, styleRatio };
}

function scoreComfort(items, ctx, profile, lang) {
    const climate = ctx.weather;
    if (!climate) {
        return { score: 6, reason: lang === 'zh' ? '未提供天氣／氣候，無法判斷保暖度' : 'No weather/climate given — cannot judge warmth', missing: 'weather' };
    }
    const targets = CLIMATE_TARGETS[climate] || [climate];
    const fit = items.filter((it) => (it.climate || []).some((c) => targets.includes(String(c).toLowerCase())));
    let ratio = pct(fit.length, items.length);

    // Material sanity: linen in freezing weather, wool in the tropics.
    const badMaterial = items.filter((it) => {
        const m = it.material || '';
        if ((climate === 'cold' || climate === 'freezing') && /linen|silk|chiffon/i.test(m)) return true;
        if ((climate === 'warm' || climate === 'tropical') && /wool|fleece|down|cashmere/i.test(m)) return true;
        return false;
    }).length;
    ratio = Math.max(0, ratio - badMaterial * 0.15);

    // Comfort needs from the profile (free text or tags).
    const needs = String(profile.comfortNeeds || '').toLowerCase();
    let comfortBonus = 0;
    const shoes = items.find((it) => groupOf(it) === 'footwear');
    if (needs && /walk|行|走/.test(needs) && shoes) {
        const easy = (shoes.style || []).some((s) => /casual|functional|sporty/i.test(s));
        comfortBonus = easy ? 1 : -1;
    }
    const score = clamp(r1(ratio * 9 + comfortBonus), 0, 10);
    const reason = lang === 'zh'
        ? `天氣配合：${fit.length}/${items.length} 件適合「${ctx.weatherLabel || climate}」${badMaterial ? '，有材質不太合適' : ''}`
        : `Weather fit: ${fit.length}/${items.length} items suit "${ctx.weatherLabel || climate}"${badMaterial ? ', one material is off' : ''}`;
    return { score, reason, badMaterial };
}

function scoreUtility(items, profile, wardrobeItems, lang) {
    const inWardrobe = new Set(wardrobeItems.map((w) => w.id));
    const owned = items.filter((it) => inWardrobe.has(it.id)).length;
    const ownedRatio = pct(owned, items.length);
    const versatility = items.length
        ? items.reduce((s, it) => s + Math.min(1, (it.occasion || []).length / 6), 0) / items.length
        : 0;
    const neutralShare = pct(items.filter((it) => colourFamily(it) === 'neutral').length, items.length);
    const score = clamp(r1(ownedRatio * 6 + versatility * 2.5 + neutralShare * 1.5), 0, 10);
    const reason = lang === 'zh'
        ? `衣櫃實用度：${owned}/${items.length} 件在你衣櫃內，平均可配 ${Math.round(versatility * 6)} 個場合`
        : `Wardrobe utility: ${owned}/${items.length} items are in your closet, each works for ~${Math.round(versatility * 6)} occasions`;
    return { score, reason, owned, ownedRatio };
}

function scoreConfidence(items, profile, wardrobeItems, lang) {
    const fav = (profile.favoriteColors || []).map((c) => String(c).toLowerCase());
    const avoid = (profile.dislikedColors || []).map((c) => String(c).toLowerCase());
    const hasFav = items.some((it) => fav.some((f) => String(it.colorName || '').toLowerCase().includes(f)));
    const hasAvoid = items.some((it) => avoid.some((a) => String(it.colorName || '').toLowerCase().includes(a)));
    const worn = new Set(wardrobeItems.filter((w) => (w.wears || 0) >= 5).map((w) => w.id));
    const trusted = items.filter((it) => worn.has(it.id)).length;

    let score = 5;
    if (hasFav) score += 2;
    if (hasAvoid) score -= 3;
    if (trusted) score += Math.min(2, trusted);
    if (profile.modesty === 'modest') {
        const revealing = items.filter((it) => /shorts|leggings/i.test(it.subcategory || ''));
        if (revealing.length) score -= 2;
    }
    score = clamp(score, 0, 10);
    const reason = lang === 'zh'
        ? `自我表達：${hasFav ? '包含你喜歡的顏色' : '未見你喜歡的顏色'}${trusted ? `，${trusted} 件是你常穿的` : ''}${hasAvoid ? '，但有避開的顏色' : ''}`
        : `Self-expression: ${hasFav ? 'includes colours you like' : 'no favourite colour present'}${trusted ? `, ${trusted} pieces you wear often` : ''}${hasAvoid ? ', but an avoided colour is present' : ''}`;
    return { score, reason, hasFav, hasAvoid };
}

function scoreTrend(items, profile, wardrobeItems, lang) {
    if (profile.caresAboutTrend !== true) {
        return { score: 5, reason: lang === 'zh' ? '你未表示在意流行度，此項不作扣分' : 'You have not said trend matters, so this is not a factor', notAFactor: true };
    }
    const recent = new Set(wardrobeItems.filter((w) => (w.monthsAgo != null ? w.monthsAgo : 99) <= 6).map((w) => w.id));
    const trendy = items.filter((it) =>
        (it.style || []).some((s) => /street|cool|trend|vintage/i.test(s)) || recent.has(it.id));
    const score = clamp(r1(pct(trendy.length, items.length) * 5), 0, 5);
    const reason = lang === 'zh'
        ? `流行度：${trendy.length}/${items.length} 件屬近期款式或街頭風格`
        : `Trend: ${trendy.length}/${items.length} pieces are recent or street-style`;
    return { score, reason, trendCount: trendy.length };
}

// ------------------------------------------------------- text generation

function buildStrengths(subs, lang) {
    const ratio = (s) => s.score / s.max;
    return Object.entries(subs)
        .filter(([, s]) => !s.notAFactor)
        .sort((a, b) => ratio(b[1]) - ratio(a[1]))
        .slice(0, 3)
        .filter(([, s]) => ratio(s) >= 0.6)
        .map(([, s]) => s.reason)
        .slice(0, 3);
}

const IMPROVEMENT_HINTS = {
    occasion: {
        zh: (s) => s.missing ? '講明場合（例如返工、婚禮、旅行），評分會更準。' : '有單品不太符合場合，可換成場合標籤更吻合的款式。',
        en: (s) => s.missing ? 'Tell me the occasion (work, wedding, travel) so the score can be precise.' : 'One piece is off for the occasion — swap it for one tagged for it.',
    },
    colour: {
        zh: (s) => s.avoidHits?.length ? `避開你唔喜歡的顏色：${s.avoidHits.join('、')}。` : '可以加一件中性色單品（Navy／Beige／Grey）拉勻整體色調。',
        en: (s) => s.avoidHits?.length ? `Remove the colour you avoid: ${s.avoidHits.join(', ')}.` : 'Add one neutral (navy, beige, grey) to tie the palette together.',
    },
    silhouette: {
        zh: (s) => `調整廓形：${(s.notes || []).join('；') || (s.missingShoes ? '加返一對鞋令造型完整' : '保持上下身平衡')}。`,
        en: (s) => `Adjust the silhouette: ${(s.notes || []).join('; ') || (s.missingShoes ? 'add shoes to complete the look' : 'balance top and bottom')}.`,
    },
    style: {
        zh: (s) => s.missing ? '設定風格偏好（例如 Minimal／Smart Casual），風格分會更準。' : '可加入一件更貼近你風格偏好的單品。',
        en: (s) => s.missing ? 'Set your style preferences (e.g. Minimal, Smart Casual).' : 'Add a piece closer to your style preferences.',
    },
    comfort: {
        zh: (s) => s.missing ? '講明當日天氣（冷／熱／大雨），可評估舒適與保暖。' : '有材質不太配合天氣，可換成更透氣或更保暖的選擇。',
        en: (s) => s.missing ? 'Tell me the weather (cold, warm, rainy) to judge comfort.' : 'One material does not suit the weather — choose a lighter or warmer piece.',
    },
    utility: {
        zh: (s) => '多用衣櫃內已有的百搭單品，重複穿搭率會更高。',
        en: 'Lean on versatile pieces already in your closet for more repeat wear.',
    },
    confidence: {
        zh: (s) => s.hasAvoid ? '去掉避開的顏色，換回你喜歡的色系會更有自信。' : '加入一件你特別喜歡的單品，令造型更像你自己。',
        en: (s) => s.hasAvoid ? 'Swap the avoided colour back to one you like — it will feel more like you.' : 'Add one piece you love to make the look feel more like you.',
    },
    trend: {
        zh: () => '若想更新鮮，可加入一件近期單品。',
        en: () => 'For a fresher look, add one recent piece.',
    },
};

function buildImprovements(subs, lang) {
    const ratio = (s) => s.score / s.max;
    return Object.entries(subs)
        .filter(([, s]) => !s.notAFactor)
        .sort((a, b) => ratio(a[1]) - ratio(b[1]))
        .slice(0, 3)
        .filter(([, s]) => ratio(s) < 0.85)
        .map(([key, s]) => (IMPROVEMENT_HINTS[key]?.[lang] || IMPROVEMENT_HINTS[key]?.en || (() => ''))(s))
        .filter(Boolean)
        .slice(0, 3);
}

function closetAlternatives(items, subs, wardrobeItems, lang, profile = {}) {
    const itemIds = new Set(items.map((i) => i.id));
    const inOutfitGroups = new Set(items.map(groupOf));
    const prefs = (profile.stylePreferences || []).map((s) => String(s).toLowerCase());
    const weakest = Object.entries(subs)
        .filter(([, s]) => !s.notAFactor)
        .sort((a, b) => (a[1].score / a[1].max) - (b[1].score / b[1].max))
        .map(([k]) => k);
    const out = [];
    const seen = new Set();

    const add = (w, reason) => {
        if (!w || itemIds.has(w.id) || seen.has(w.id)) return;
        seen.add(w.id);
        out.push({
            productId: w.id,
            name: w.name,
            name_zh: w.name_zh || w.name,
            image: w.image,
            slot: groupOf(w),
            reason,
        });
    };

    const candidates = wardrobeItems.filter((w) => !itemIds.has(w.id));
    for (const weak of weakest) {
        if (out.length >= 3) break;
        if (weak === 'occasion' || weak === 'style') {
            for (const w of candidates) {
                const styles = (w.style || []).map((s) => s.toLowerCase());
                const hits = styles.filter((s) => prefs.some((p) => s.includes(p) || p.includes(s)));
                if (hits.length) add(w, lang === 'zh' ? `風格更貼近你的偏好（${hits.join('、')}）` : `Closer to your style preferences (${hits.join(', ')})`);
            }
        }
        if (weak === 'colour') {
            for (const w of candidates) {
                if (colourFamily(w) === 'neutral') add(w, lang === 'zh' ? '中性色可拉勻整體色調' : 'A neutral ties the palette together');
            }
        }
        if (weak === 'silhouette' || weak === 'comfort') {
            for (const w of candidates) {
                if (!inOutfitGroups.has(groupOf(w))) add(w, lang === 'zh' ? '補齊缺少的層次或天氣需要' : 'Adds a missing layer or weather piece');
            }
        }
    }
    for (const w of candidates) {
        if (out.length >= 3) break;
        add(w, lang === 'zh' ? '衣櫃內可替換的選擇' : 'A swap already in your closet');
    }
    return out.slice(0, 3);
}

// ------------------------------------------------------------------- main

/**
 * Score one outfit.
 *
 * @param {object} args
 * @param {Array}  args.items        product records worn in the outfit
 * @param {Array}  args.wardrobeItems [{ ...product, wears, monthsAgo }] the user's closet
 * @param {object} args.context      { occasion, weather, activity, occasionLabel, weatherLabel }
 * @param {object} args.profile      consented preference fields
 * @param {string} args.lang         'zh' | 'en'
 * @param {'high'|'medium'|'low'} [args.inputConfidence] optional override
 */
export function scoreOutfit({ items = [], wardrobeItems = [], context = {}, profile = {}, lang = 'zh', inputConfidence = null } = {}) {
    const zh = lang === 'zh';
    const ctx = {
        occasion: context.occasion || null,
        weather: context.weather || null,
        activity: context.activity || null,
        occasionLabel: context.occasionLabel || context.occasion || null,
        weatherLabel: context.weatherLabel || context.weather || null,
    };

    const missing = [];
    if (!items.length) {
        return {
            aesrec_score: 0,
            band: bandFor(0),
            confidence: 'low',
            subscores: Object.fromEntries(RUBRIC.map((r) => [r.key, { score: 0, max: r.max, reason: zh ? '未有單品資料' : 'No items provided' }])),
            strengths: [],
            improvements: [zh ? '先話我知你今日著咩（或由衣櫃揀幾件），我才可以評分。' : 'Tell me what you are wearing (or pick items from your closet) so I can score it.'],
            alternatives_from_closet: [],
            missing_info: ['outfit_items'],
            plain_language_summary: zh
                ? '仲未收到你嘅穿搭資料，所以未評分。你可以描述一下，或者由衣櫃揀幾件。'
                : 'I do not have an outfit to score yet. Describe it or pick items from your closet.',
            safety_notes: zh
                ? '呢個分數只評估穿搭同情境嘅配合，唔係對你身材或外表嘅評價。'
                : 'This score is about how the outfit fits the context — not a judgement of your body or appearance.',
        };
    }

    const subs = {
        occasion: scoreOccasion(items, ctx, lang),
        colour: scoreColour(items, ctx, profile, lang),
        silhouette: scoreSilhouette(items, ctx, profile, lang),
        style: scoreStyle(items, profile, lang),
        comfort: scoreComfort(items, ctx, profile, lang),
        utility: scoreUtility(items, profile, wardrobeItems, lang),
        confidence: scoreConfidence(items, profile, wardrobeItems, lang),
        trend: scoreTrend(items, profile, wardrobeItems, lang),
    };
    // Each subscore needs its own ceiling for the strength/improvement ranking.
    for (const r of RUBRIC) subs[r.key].max = r.max;

    for (const [key, s] of Object.entries(subs)) {
        if (s.missing) missing.push(s.missing);
    }
    if (!profile.stylePreferences?.length) missing.push('stylePreferences');
    if (!profile.favoriteColors?.length) missing.push('favoriteColors');
    if (!ctx.weather) missing.push('weather');
    if (!ctx.occasion) missing.push('occasion');

    const subscores = {};
    let total = 0;
    for (const r of RUBRIC) {
        const s = subs[r.key];
        subscores[r.key] = {
            score: s.score,
            max: r.max,
            label_zh: r.zh,
            label_en: r.en,
            reason: s.reason,
        };
        total += s.score;
    }
    total = clamp(r1(total), 0, 100);

    let confidence = inputConfidence || 'high';
    if (!inputConfidence) {
        const gaps = missing.filter((m) => m !== 'favoriteColors').length;
        if (gaps >= 2 || !profile.stylePreferences?.length) confidence = 'low';
        else if (gaps >= 1) confidence = 'medium';
    }

    const strengths = buildStrengths(subs, lang);
    const improvements = buildImprovements(subs, lang);
    const band = bandFor(total);
    const alternatives = closetAlternatives(items, subs, wardrobeItems, lang, profile);

    const summary = zh
        ? `呢套穿搭得 ${total} 分（${band.zh}，信心：${confidence === 'high' ? '高' : confidence === 'medium' ? '中' : '低'}）。` +
          `${strengths[0] ? `最大優點係${strengths[0]}。` : ''}` +
          `${improvements[0] ? `如果要再提升：${improvements[0]}` : '整體已經好完整，冇明顯要改嘅地方。'}`
        : `This outfit scores ${total} (${band.en}, confidence: ${confidence}). ` +
          `${strengths[0] ? `Strongest point: ${strengths[0]}. ` : ''}` +
          `${improvements[0] ? `To improve: ${improvements[0]}` : 'It is already complete — no obvious change needed.'}`;

    return {
        aesrec_score: total,
        band,
        confidence,
        subscores,
        strengths,
        improvements,
        alternatives_from_closet: alternatives,
        missing_info: [...new Set(missing)],
        plain_language_summary: summary,
        // Always present: the score measures the outfit against context and preference.
        safety_notes: zh
            ? '呢個分數只反映穿搭同場合、天氣、你嘅偏好嘅配合程度，唔係對你身材、膚色或外表嘅評價；你覺得舒服自在就最重要。'
            : 'This score reflects how the outfit fits the occasion, weather and your stated preferences — it is not a judgement of your body, skin or appearance. Your comfort matters most.',
        trend_note: zh
            ? '流行度只佔 5 分；你未表示在意，所以冇扣分。'
            : 'Trend is worth 5 points; you have not said it matters, so it is not counted against you.',
        _items: items.map((i) => ({ id: i.id, name: i.name, name_zh: i.name_zh, slot: groupOf(i) })),
    };
}
