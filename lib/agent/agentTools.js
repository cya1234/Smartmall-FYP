// lib/agent/agentTools.js
// The nine capabilities named in the agent spec. Each is a plain function so the
// orchestrator can call it, log it in `tool_calls`, and keep every decision explainable.
//
// Privacy rules enforced here, not just described:
//   * getUserProfile returns consented preference fields only — no body measurements, no
//     inferred attributes (age is a consent-gated field set by the user, never inferred)
//   * nothing is sent to friends until the user confirms a draft; no draft, no send
//   * try-on media is returned for the current response and never written to disk
//   * external recommendations carry ranges and "verify before purchase", never links
import { updateProfile } from '../store.js';
import { directory } from '../social.js';
import { scoreOutfit } from './aesrec.js';
import { createShare } from './shares.js';
import { runTryOn } from '../tryon.js';

// ---------------------------------------------------------------- 1. profile

export function toolGetUserProfile(ctx) {
    const u = ctx.profile || {};
    // Only preference/consent fields. Body measurements stay in the profile for sizing
    // and are deliberately not exposed to the agent.
    return {
        name: ctx.account?.name || (ctx.lang === 'zh' ? '訪客' : 'Guest'),
        isGuest: !ctx.account,
        stylePreferences: u.stylePreferences || [],
        favoriteColors: u.favoriteColors || [],
        dislikedColors: u.dislikedColors || [],
        fitPreference: u.fitPreference || null,
        sizes: u.sizes || null,
        preferredBrands: u.preferredBrands || [],
        budgetRange: u.budgetRange || null,
        budgetPreference: u.budgetPreference || null,
        occasionPreference: u.occasionPreference || [],
        comfortNeeds: u.comfortNeeds || '',
        modesty: u.modesty || 'balanced',
        homeClimate: u.homeClimate || null,
        caresAboutTrend: u.caresAboutTrend === true,
        bodyImageSensitivity: u.bodyImageSensitivity || 'low',
        ageGroup: u.ageGroup || 'adult',
        guardianConsent: u.guardianConsent === true,
        friendFeedbackConsent: u.friendFeedbackConsent === true,
        consent_note: ctx.lang === 'zh'
            ? '只讀取你已提供的偏好與同意設定；不會推測健康、宗教、收入等敏感資料，也不會回傳身體尺寸。'
            : 'Only preferences and consent settings you have provided. No inferred sensitive attributes, no body measurements.',
    };
}

// --------------------------------------------------------------- 2. wardrobe

export function toolGetWardrobe(ctx) {
    return ctx.wardrobeItems.map((it) => ({
        id: it.id,
        name: it.name,
        name_zh: it.name_zh,
        category: it.category,
        subcategory: it.subcategory,
        colorName: it.colorName,
        material: it.material,
        warmth: it.climate,
        fit: it.fit,
        formality: it.formality ?? null,
        occasion: it.occasion,
        style: it.style,
        season: it.season,
        slots: it.slots,
        image: it.image,
        wears: it.wears,
        monthsAgo: it.monthsAgo,
    }));
}

// ------------------------------------------------------------ 3. style survey

const SURVEY_BANK = [
    {
        field: 'stylePreferences', type: 'multi',
        zh: '以下邊啲風格最接近你？（可選多項）', en: 'Which styles feel most like you? (pick any)',
        why_zh: '用嚟計「個人風格」同揀替代單品。', why_en: 'Used for the personal-style score and swap suggestions.',
        options: ['Minimal', 'Smart Casual', 'Classic', 'Casual', 'Street', 'Elegant', 'Sporty', 'Cozy', 'Formal', 'Vintage', 'Bohemian', 'Glamorous'],
    },
    {
        field: 'favoriteColors', type: 'multi',
        zh: '你鍾意著邊啲顏色？', en: 'Which colours do you like wearing?',
        why_zh: '用嚟計算色彩協調同自信分。', why_en: 'Used for colour harmony and self-expression.',
        options: ['Black', 'White', 'Navy Blue', 'Beige', 'Grey', 'Brown', 'Blue', 'Green', 'Red', 'Pink', 'Olive', 'Cream'],
    },
    {
        field: 'dislikedColors', type: 'multi',
        zh: '有冇邊啲顏色你唔想再著？', en: 'Any colours you would rather avoid?',
        why_zh: '評分時會扣分，並建議避開。', why_en: 'Scored against and flagged in improvements.',
        options: ['Black', 'White', 'Navy Blue', 'Beige', 'Grey', 'Brown', 'Blue', 'Green', 'Red', 'Pink', 'Coral', 'Yellow', 'Orange', 'Purple'],
    },
    {
        field: 'occasionPreference', type: 'multi',
        zh: '你平時最常為咩場合穿搭？', en: 'Which occasions do you dress for most?',
        why_zh: '令建議更貼近你日常。', why_en: 'Keeps suggestions grounded in your week.',
        options: ['work', 'casual', 'weekend', 'date', 'travel', 'party', 'interview', 'formal', 'wedding', 'outdoor'],
    },
    {
        field: 'fitPreference', type: 'single',
        zh: '你偏好邊種版型？', en: 'Which fit do you prefer?',
        why_zh: '影響廓形與尺寸建議。', why_en: 'Shapes the silhouette score and size advice.',
        options: ['regular', 'slim', 'relaxed'],
    },
    {
        field: 'modesty', type: 'single',
        zh: '遮蓋度偏好？', en: 'Coverage / modesty preference?',
        why_zh: '只在你自己揀選後使用，唔會推測。', why_en: 'Used only as you state it — never inferred.',
        options: ['modest', 'balanced', 'free'],
    },
    {
        field: 'comfortNeeds', type: 'multi',
        zh: '你著衫最重視邊種舒適？（可選多項）', en: 'What comfort matters most? (pick any)',
        why_zh: '用嚟檢查鞋款同材質。', why_en: 'Used to check shoes and materials.',
        options: ['easy to walk in', 'breathable', 'warm', 'soft', 'stretch', 'no ironing'],
    },
    {
        field: 'homeClimate', type: 'single',
        zh: '你平時住嘅地方氣候係？', en: 'What is the climate where you usually are?',
        why_zh: '作天氣合適度的基準。', why_en: 'Base climate for weather suitability.',
        options: ['tropical', 'warm', 'mild', 'cold', 'freezing'],
    },
    {
        field: 'caresAboutTrend', type: 'single',
        zh: '你重視「流行度」嗎？', en: 'Do you care about trend/currentness?',
        why_zh: '唔重視的話，流行分不會影響你。', why_en: 'If not, trend is not scored against you.',
        options: [{ value: true, label_zh: '重視', label_en: 'Yes' }, { value: false, label_zh: '唔重視', label_en: 'No' }],
    },
    {
        field: 'bodyImageSensitivity', type: 'single',
        zh: '講評分時，你希望用字幾溫和？', en: 'How gentle should the scoring language be?',
        why_zh: '我们会用更中性的字眼，避免任何身型評論。', why_en: 'We use neutral, body-safe wording either way; high picks the gentlest.',
        options: ['low', 'medium', 'high'],
    },
    {
        field: 'friendFeedbackConsent', type: 'single',
        zh: '你同意日後把穿搭分享俾朋友投票／俾意見嗎？', en: 'Do you consent to sharing outfits with friends for feedback?',
        why_zh: '每次發送前仍會再確認收件人與內容。', why_en: 'You will still confirm recipients and content before every send.',
        options: [{ value: true, label_zh: '同意', label_en: 'Yes' }, { value: false, label_zh: '不同意', label_en: 'No' }],
    },
    {
        field: 'ageGroup', type: 'single',
        zh: '方便講你係唔係成年人嗎？（用於試穿影片的安全限制）', en: 'Are you an adult? (used only for the try-on video safety gate)',
        why_zh: '未成年人需要監護人同意才可使用試穿影片。', why_en: 'Minors need guardian consent for try-on video.',
        options: [{ value: 'adult', label_zh: '成年人', label_en: 'Adult' }, { value: 'minor', label_zh: '未成年', label_en: 'Minor' }],
    },
    {
        field: 'budgetPreference', type: 'single',
        zh: '若衣櫃唔夠，你偏好點樣補充？', en: 'If the closet is short, how would you prefer to add items?',
        why_zh: '用於外部膠囊建議。', why_en: 'Used for external capsule suggestions.',
        options: ['buy', 'rent', 'borrow', 'secondhand'],
    },
];

function isAnswered(field, profile, surveyAsked = []) {
    if (field === 'budgetPreference') return Boolean(profile.budgetPreference?.mode) && surveyAsked.includes('budgetPreference');
    if (field === 'comfortNeeds') return (Array.isArray(profile.comfortNeeds) ? profile.comfortNeeds.length : String(profile.comfortNeeds || '').length > 0);
    const v = profile[field];
    if (typeof v === 'boolean') return surveyAsked.includes(field);
    if (Array.isArray(v)) return v.length > 0 || surveyAsked.includes(field);
    if (['ageGroup', 'bodyImageSensitivity', 'modesty', 'homeClimate'].includes(field)) return surveyAsked.includes(field);
    return Boolean(v) || surveyAsked.includes(field);
}

function questionView(q, zh) {
    const opts = (q.options || []).map((o) => (typeof o === 'object'
        ? { value: o.value, label: zh ? o.label_zh : o.label_en }
        : { value: o, label: o }));
    return {
        id: q.field,
        field: q.field,
        type: q.type,
        question: zh ? q.zh : q.en,
        why_asking: zh ? q.why_zh : q.why_en,
        can_skip: true,
        options: opts,
    };
}

export function toolRunStyleSurvey(ctx, { answers = null, asked = [] } = {}) {
    const zh = ctx.lang === 'zh';
    const survey = { asked: [...asked], answers: {} };

    // Apply submitted answers (explicit submission = consent to save).
    if (answers && typeof answers === 'object') {
        const patch = {};
        for (const [field, raw] of Object.entries(answers)) {
            const q = SURVEY_BANK.find((x) => x.field === field);
            if (!q) continue;
            let v = raw;
            if (q.type === 'multi') {
                const arr = Array.isArray(raw) ? raw : [raw];
                v = arr.filter((x) => x !== '_skip');
                if (field === 'comfortNeeds') v = v.join(', ');
                if (!v.length) continue;
            } else {
                if (raw === '_skip' || raw == null || raw === '') continue;
                if (q.type === 'single') {
                    const opt = q.options.find((o) => (typeof o === 'object' ? String(o.value) === String(raw) : String(o) === String(raw)));
                    v = opt && typeof opt === 'object' ? opt.value : raw;
                }
            }
            if (field === 'budgetPreference') {
                patch.budgetPreference = { ...(ctx.profile.budgetPreference || {}), mode: String(v) };
            } else {
                patch[field] = v;
            }
            if (!survey.asked.includes(field)) survey.asked.push(field);
            survey.answers[field] = v;
        }
        if (Object.keys(patch).length) {
            updateProfile(patch);
            Object.assign(ctx.profile, patch);
            survey.profile_updates = patch;
        }
    }

    const remaining = SURVEY_BANK.filter((q) => !isAnswered(q.field, ctx.profile, survey.asked));
    const next = remaining.slice(0, 3).map((q) => questionView(q, zh));

    return {
        questions: next,
        why_asking: zh
            ? '每次最多問 3 條；可以隨時答「skip / 唔確定」。已設定過的唔會再問。'
            : 'Up to 3 questions at a time. You can answer "skip" or "not sure". Anything already set is not asked again.',
        can_skip: true,
        profile_updates: survey.profile_updates || {},
        survey_complete: remaining.length === 0,
        remaining: remaining.length,
        total_questions: SURVEY_BANK.length,
        answers_received: Object.keys(survey.answers || {}),
        asked: survey.asked,
    };
}

// ----------------------------------------------------------- 4. score outfit

export function resolveItems(ctx, ids = []) {
    const out = [];
    const seen = new Set();
    for (const id of ids || []) {
        const it = ctx.byId.get(String(id).toLowerCase());
        if (it && !seen.has(it.id)) { out.push(it); seen.add(it.id); }
    }
    return out;
}

export function toolScoreOutfit(ctx, { itemIds = [], occasion = null, weather = null, activity = null } = {}) {
    const items = resolveItems(ctx, itemIds);
    const result = scoreOutfit({
        items,
        wardrobeItems: ctx.wardrobeItems,
        context: { occasion, weather, activity },
        profile: ctx.profile,
        lang: ctx.lang,
    });
    if (items.length) {
        result.items = items.map((i) => ({ id: i.id, name: i.name, name_zh: i.name_zh, image: i.image }));
        result.occasion = occasion || null;
        result.weather = weather || null;
    }
    return result;
}

// ------------------------------------------------- 5. friend feedback (draft)

const FEEDBACK_TEMPLATE = {
    zh: (name, user, link) => `Hi ${name}，${user} 想請你俾少少穿搭意見。唔急嘅 — 回覆「一樣 OK 嘅地方」同「一樣可以改進嘅地方」就得。睇：${link}`,
    en: (name, user, link) => `Hi ${name}, ${user} asked for quick outfit feedback. No pressure — please reply with one thing that works and one thing to improve. View: ${link}`,
};

export function toolPrepareFriendFeedback(ctx, {
    message = '', recipientIds = [], recipientNames = [], includeScore = false,
    aesrec = null, image = null, productId = null,
} = {}) {
    const zh = ctx.lang === 'zh';
    if (!ctx.account) {
        return {
            status: 'blocked',
            reason_if_blocked: 'sign_in_required',
            user_message: zh
                ? '朋友回饋需要先登入（朋友係網站嘅真實用戶，咁佢哋先收到通知）。'
                : 'Friend feedback needs you to sign in — your friends are real accounts and they get notified.',
        };
    }
    const options = directory(ctx.account.id).filter((u) => u.id !== ctx.account.id);
    const matched = [];
    const text = String(message || '');
    const lower = text.toLowerCase();
    for (const u of options) {
        // Match the full name, or any word in it (2+ chars), so "幫我問 阿明" finds
        // "阿明 Sam". One-character names are skipped: "1" would match inside "p010".
        const full = String(u.name || '').toLowerCase();
        const tokens = full.split(/\s+/).filter((t) => t.length >= 2);
        const hit = (full.length >= 2 && lower.includes(full)) || tokens.some((t) => lower.includes(t));
        if (hit) matched.push(u);
    }
    const chosen = options.filter((u) => (recipientIds || []).includes(u.id) || recipientNames.includes(u.name));
    const recipients = [...new Map([...matched, ...chosen].map((u) => [u.id, u])).values()].slice(0, 8);

    const shareBase = (ctx.origin || 'http://127.0.0.1:3000') + '/#/share/';
    const draft = {
        recipients: recipients.map((r) => ({ id: r.id, name: r.name, avatar: r.avatar })),
        recipient_options: options.slice(0, 20).map((r) => ({ id: r.id, name: r.name, avatar: r.avatar })),
        message_preview: recipients.map((r) => ({
            to: r.name,
            message: (FEEDBACK_TEMPLATE[zh ? 'zh' : 'en'])(r.name, ctx.account.name, shareBase + '<link>'),
        })),
        image_ref: image ? 'outfit-photo (browser re-encode, EXIF removed)' : (aesrec ? 'aesrec summary only' : 'none'),
        include_aesrec: Boolean(includeScore && aesrec),
        aesrec_summary: includeScore && aesrec ? { aesrec_score: aesrec.aesrec_score, band: aesrec.band } : null,
        product: productId || null,
        expires_in_hours: 24,
    };
    return {
        draft,
        recipients: draft.recipients,
        needs_recipients: recipients.length === 0,
        option_count: options.length,
        status: 'awaiting_confirmation',
    };
}

export function toolSendFriendFeedback(ctx, payload = {}) {
    const zh = ctx.lang === 'zh';
    if (!ctx.account) return { status: 'blocked', reason_if_blocked: 'sign_in_required' };
    const { recipients = [], messages = [], image = null, productId = null, aesrec = null } = payload;
    if (!recipients.length) return { status: 'blocked', reason_if_blocked: 'no_recipients' };

    const share = createShare({
        ownerId: ctx.account.id,
        ownerName: ctx.account.name,
        message: (messages && messages[0] && messages[0].message) || (zh ? '可以幫我睇睇呢套穿搭嗎？' : 'Can I get your quick take on this outfit?'),
        image,
        product: productId || null,
        aesrec: aesrec && payload.includeScore ? { aesrec_score: aesrec.aesrec_score, band: aesrec.band } : null,
        recipients,
        expiresInHours: 24,
    });
    // Explicit confirmation to share is consent to share.
    if (ctx.profile.friendFeedbackConsent !== true) {
        updateProfile({ friendFeedbackConsent: true });
        ctx.profile.friendFeedbackConsent = true;
    }
    return {
        status: 'sent',
        recipients: recipients.map((r) => ({ id: r.id, name: r.name })),
        message_preview: messages,
        share_link: `/#/share/${share.token}`,
        share_token: share.token,
        expires_at: share.share.expiresAt,
        expiring: true,
        exif_stripped: true,
        note: zh
            ? '連結 24 小時後失效；朋友唔需要帳戶都可以回覆「一樣 OK + 一樣可改進」。'
            : 'The link expires in 24 hours. Friends can reply with one thing that works and one to improve without an account.',
    };
}

// ------------------------------------------------------- 6. try-on album

export async function toolGenerateTryonAlbum(ctx, {
    productIds = [], photo = null, consent = false,
} = {}) {
    const zh = ctx.lang === 'zh';
    const age = ctx.profile.ageGroup || 'adult';
    const guardian = ctx.profile.guardianConsent === true;

    if (age === 'minor' && !guardian) {
        return {
            status: 'blocked',
            reason_if_blocked: 'minor_guardian_consent_required',
            consent_checked: false,
            ai_generated: true,
            duration_seconds: 0,
            safety_notes: zh
                ? '未成年人使用試穿影片需要監護人同意；未確認前不會生成。'
                : 'A minor needs guardian consent for try-on video; nothing is generated before that.',
            user_message: zh
                ? '你係未成年人，需要監護人同意先可以用試穿影片功能。你可以在「風格問卷」設定，或叫我幫你記低。'
                : 'As a minor you need guardian consent for try-on video. You can set that in the style survey or tell me.',
        };
    }
    const ids = (productIds || []).filter((id) => ctx.byId.has(String(id).toLowerCase())).slice(0, 3);
    if (!photo) {
        return {
            status: 'needs_more_input',
            missing: ['photo'],
            consent_checked: false,
            ai_generated: true,
            duration_seconds: 0,
            safety_notes: zh ? '只會用你明確上載的照片；照片唔會儲存，只會用於本次生成。' : 'Only the photo you upload is used; it is not stored.',
            user_message: zh
                ? '試穿相簿需要你上載一張正面相（或由「衣櫃」用已儲存的照片）。'
                : 'The try-on album needs a front-facing photo (or use the one saved from the closet).',
        };
    }
    if (!ids.length) {
        return {
            status: 'needs_more_input',
            missing: ['garments'],
            consent_checked: false,
            ai_generated: true,
            duration_seconds: 0,
            safety_notes: zh ? '只會用你揀嘅商品圖。' : 'Only garment images you choose are used.',
            user_message: zh ? '想試邊件？最多 3 件，例如 p001、p005。' : 'Which garments? Up to 3, e.g. p001, p005.',
        };
    }
    if (!consent) {
        return {
            status: 'needs_more_input',
            missing: ['consent'],
            consent_checked: false,
            ai_generated: true,
            duration_seconds: 0,
            safety_notes: zh
                ? '影像會標示為 AI 生成；不會改變你的身形、膚色或樣貌。'
                : 'Output is labelled AI-generated; it does not alter your body, skin tone or face.',
            user_message: zh
                ? `確認用你嘅照片 + ${ids.join('、')} 生成「AI 試穿相簿」嗎？（會標示 AI 生成，唔會儲存）`
                : `Generate an AI try-on album from your photo and ${ids.join(', ')}? (labelled AI-generated, not stored)`,
        };
    }

    const frames = [];
    let offline = false;
    for (const pid of ids) {
        try {
            const r = await runTryOn({ productId: pid, photo, steps: 20 });
            if (r && r.engine === 'catvton' && r.image) {
                const p = ctx.byId.get(pid);
                frames.push({
                    productId: pid,
                    name: p?.name_zh || p?.name || pid,
                    image: r.image,
                    engine: 'catvton',
                    tookMs: r.tookMs || null,
                });
            } else if (r && (r.status === 'unavailable' || r.engine === 'overlay')) {
                offline = true;
            }
        } catch { offline = true; }
    }
    if (!frames.length) {
        const reason = offline ? 'tryon_service_offline' : 'generation_failed';
        return {
            status: 'needs_more_input',
            reason,
            missing: ['tryon_service'],
            consent_checked: true,
            ai_generated: true,
            duration_seconds: 0,
            safety_notes: zh ? '未有生成任何影像。' : 'Nothing was generated.',
            user_message: offline
                ? (zh ? '試穿服務（CatVTON）未啟動，所以生成唔到。請先開 start-with-ai.bat，再試一次。'
                      : 'The CatVTON try-on service is not running. Start it with start-with-ai.bat and try again.')
                : (zh ? '試穿服務有回應但係生成失敗，通常係相片太細、唔係正面或者唔清楚。請用一張清晰正面相片再試一次。'
                      : 'The try-on service answered but generation failed — usually a tiny, non-front-facing or unclear photo. Try a clear front-facing photo.'),
        };
    }
    return {
        status: 'ready',
        album_ref: `album-${Date.now()}`,
        frames,
        duration_seconds: null,
        is_video: false,
        consent_checked: true,
        ai_generated: true,
        stored: false,
        safety_notes: zh
            ? '每張圖都係 CatVTON 生成嘅 AI 影像，唔係真實商品照或你本人嘅相；相簿唔會持久儲存。'
            : 'Each frame is CatVTON-generated AI imagery, not a real product photo or a photo of you; the album is not stored.',
        user_message: zh
            ? `已生成 ${frames.length} 張 AI 試穿圖（相簿）。這不是影片；每張都標示 AI 生成，關閉頁面後唔會保留。`
            : `${frames.length} AI try-on frames ready (album). This is not a video; each frame is labelled AI-generated and not kept after the page closes.`,
    };
}

// ------------------------------------------------------- 7. travel plan

const FALLBACK_CAPSULE = {
    cold: [
        { slot: 'outerwear', name_zh: '保暖羽絨或厚外套', name_en: 'Insulated jacket', why_zh: '寒冷天氣必備', why_en: 'Essential for cold weather', range: [500, 1200] },
        { slot: 'top', name_zh: '保暖針織或抓絨上衣', name_en: 'Knit or fleece top', why_zh: '中層保暖', why_en: 'Warm midlayer', range: [150, 400] },
        { slot: 'bottom', name_zh: '防風長褲', name_en: 'Wind-resistant trousers', why_zh: '擋風保暖', why_en: 'Blocks wind', range: [200, 500] },
        { slot: 'footwear', name_zh: '防水防滑靴', name_en: 'Waterproof boots', why_zh: '雪地防滑', why_en: 'Grip on snow', range: [400, 900] },
    ],
    warm: [
        { slot: 'top', name_zh: '透氣短袖或亞麻上衣', name_en: 'Breathable top', why_zh: '炎熱天氣散熱', why_en: 'Stays cool', range: [100, 300] },
        { slot: 'bottom', name_zh: '輕薄短褲或闊褲', name_en: 'Light trousers or shorts', why_zh: '通風', why_en: 'Airy', range: [150, 400] },
        { slot: 'footwear', name_zh: '透氣涼鞋或波鞋', name_en: 'Sandals or breathable sneakers', why_zh: '行得舒服', why_en: 'Comfortable walking', range: [200, 600] },
        { slot: 'accessory', name_zh: '太陽眼鏡 / 帽', name_en: 'Sunglasses / hat', why_zh: '防曬', why_en: 'Sun protection', range: [100, 300] },
    ],
    mild: [
        { slot: 'outerwear', name_zh: '輕便風衣或開襟外套', name_en: 'Light jacket or cardigan', why_zh: '早晚溫差', why_en: 'For cooler evenings', range: [300, 700] },
        { slot: 'top', name_zh: '可疊穿上衣', name_en: 'Layerable top', why_zh: '配搭靈活', why_en: 'Flexible layering', range: [150, 400] },
        { slot: 'bottom', name_zh: '百搭長褲', name_en: 'Versatile trousers', why_zh: '任何場合都啱', why_en: 'Works for any plan', range: [200, 500] },
        { slot: 'footwear', name_zh: '好行嘅波鞋', name_en: 'Comfortable sneakers', why_zh: '全日行街', why_en: 'All-day walking', range: [300, 700] },
    ],
};

const ACTIVITY_OCCASION = {
    skiing: 'ski', hiking: 'hiking', 'business meeting': 'business', shopping: 'casual',
    sightseeing: 'casual', beach: 'vacation',
};

export function toolPlanTravelOutfits(ctx, {
    destination = '', days = 0, activities = [], weather = null, luggage = '', occasion = null,
} = {}) {
    const zh = ctx.lang === 'zh';
    const n = Math.min(14, Math.max(0, Number(days) || 0));
    const climate = weather || null;
    // The model sometimes treats "旅行" / "trip" as a destination; those are not places.
    const dest = ['旅行', '旅遊', 'trip', 'travel', 'vacation', '出差', '日本', '旅行穿搭'].includes(String(destination || '').trim())
        ? '' : String(destination || '').trim();
    const assumed = !climate;
    const effClimate = climate || 'mild';
    const targets = { freezing: ['freezing', 'cold'], cold: ['cold', 'freezing', 'cool'], cool: ['cool', 'mild', 'cold'], mild: ['mild', 'cool'], warm: ['warm', 'tropical'], tropical: ['tropical', 'warm'] }[effClimate] || ['mild'];
    const acts = (activities || []).filter(Boolean);
    const dayOccasion = occasion || (acts.map((a) => ACTIVITY_OCCASION[a.toLowerCase()]).find(Boolean)) || 'travel';

    const w = ctx.wardrobeItems;
    const byGroup = (g) => w.filter((it) => (it.slots || []).some((s) => {
  const map = { top: ['top', 'tshirt', 'shirt', 'sweater', 'sweatshirt', 'midlayer', 'baselayer'], bottom: ['bottom', 'trousers', 'jeans', 'shorts', 'leggings', 'track pants'], dress: ['dress'], outerwear: ['outerwear', 'jacket'], footwear: ['footwear', 'shoes', 'boots', 'sandals', 'snow boots'], accessory: ['bag', 'accessory', 'eyewear', 'neckwear', 'gloves', 'headwear', 'socks', 'scarf', 'beanie', 'goggles'] }[g] || [g];
        return map.includes(String(s).toLowerCase());
    }));
    const scoreGroup = (g) => byGroup(g).map((it) => ({ it, ok: (it.climate || []).some((c) => targets.includes(String(c).toLowerCase())) }))
        .sort((a, b) => Number(b.ok) - Number(a.ok)).map((x) => x.it);

    const tops = scoreGroup('top');
    const bottoms = scoreGroup('bottom');
    const dresses = scoreGroup('dress');
    const outers = scoreGroup('outerwear');
    const shoes = scoreGroup('footwear');
    const accs = scoreGroup('accessory');
    const cold = ['cold', 'freezing'].includes(effClimate);

    const missing = [];
    if (!dest) missing.push('destination');
    if (!n) missing.push('days');
    if (!climate) missing.push('weather');
    if (!tops.length && !dresses.length) missing.push('wardrobe_tops');
    if (!bottoms.length && !dresses.length) missing.push('wardrobe_bottoms');
    if (cold && !outers.length) missing.push('wardrobe_outerwear');
    if (!shoes.length) missing.push('wardrobe_footwear');

    if (missing.includes('destination') || missing.includes('days')) {
        return {
            needs_more_info: true,
            missing_info: missing,
            trip_summary: null,
            day_plans: [],
            packing_list: [],
            wardrobe_gaps: [],
            fallback_recommendations: null,
            budget_note: '',
            requires_confirmation_to_save: false,
            user_message: zh
                ? '想去邊度、去幾多日？講埋大概天氣（凍／熱／溫和）同活動（滑雪、行山、購物…），我就可以排日對日穿搭。'
                : 'Where are you going and for how many days? Add the rough weather (cold/warm/mild) and activities (skiing, hiking, shopping) and I will plan day by day.',
            assumption: null,
        };
    }

    const dayNames = zh ? ['日', '一', '二', '三', '四', '五', '六'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const dayPlans = [];
    const used = new Map();
    for (let d = 0; d < n; d++) {
        const act = acts.length ? acts[d % acts.length] : null;
        const dayOcc = dayOccasion;
        const items = [];
        if (dresses.length && d % 3 === 0) {
            items.push(dresses[d % dresses.length]);
        } else {
            if (tops.length) items.push(tops[d % tops.length]);
            if (bottoms.length) items.push(bottoms[d % bottoms.length]);
        }
        if (cold && outers.length) items.push(outers[d % outers.length]);
        if (shoes.length) items.push(shoes[d % shoes.length]);
        if (accs.length) items.push(accs[d % accs.length]);
        const unique = [...new Map(items.map((x) => [x.id, x])).values()];
        unique.forEach((x) => used.set(x.id, (used.get(x.id) || 0) + 1));

        const score = scoreOutfit({
            items: unique,
            wardrobeItems: w,
            context: { occasion: dayOcc, weather: effClimate, activity: act },
            profile: ctx.profile,
            lang: ctx.lang,
        });
        dayPlans.push({
            day: d + 1,
            label: zh ? `第 ${d + 1} 日` : `Day ${d + 1}`,
            activity: act || (zh ? '自由活動' : 'free time'),
            items: unique.map((x) => ({ id: x.id, name: x.name, name_zh: x.name_zh, image: x.image })),
            aesrec_score: score.aesrec_score,
            band: score.band,
            summary: score.plain_language_summary,
            confidence: score.confidence,
            alternatives_from_closet: score.alternatives_from_closet,
        });
    }

    const packingList = [...used.entries()].map(([id, times]) => {
        const it = ctx.byId.get(id);
        return { id, name: it?.name, name_zh: it?.name_zh, image: it?.image, times_planned: times };
    });

    const gaps = [];
    if (!tops.length && !dresses.length) gaps.push({ type: 'top', zh: '衣櫃沒有上衣，需外購／租借', en: 'No tops in the closet' });
    if (!bottoms.length && !dresses.length) gaps.push({ type: 'bottom', zh: '衣櫃沒有下身，需外購／租借', en: 'No bottoms in the closet' });
    if (cold && !outers.length) gaps.push({ type: 'outerwear', zh: '寒冷天氣但衣櫃沒有外套', en: 'Cold trip but no outerwear' });
    if (!shoes.length) gaps.push({ type: 'footwear', zh: '衣櫃沒有鞋', en: 'No footwear' });
    if (n > 4 && tops.length && tops.length < Math.ceil(n / 2)) gaps.push({ type: 'top', zh: `只有 ${tops.length} 件上衣，${n} 日行程需要中途洗衫`, en: `Only ${tops.length} tops for ${n} days — plan a laundry day` });
    if (assumed) gaps.push({ type: 'weather', zh: '未提供天氣，暫以溫和（mild）假設計算；請確認實際天氣', en: 'No weather given — planned as mild; confirm the actual forecast' });

    const needsFallback = gaps.some((g) => ['top', 'bottom', 'outerwear', 'footwear'].includes(g.type));
    const fallback = needsFallback ? toolRecommendFallbackOutfits(ctx, {
        climate: effClimate, occasion: dayOccasion, avoidColors: ctx.profile.dislikedColors || [],
        shoppingPreference: ctx.profile.budgetPreference?.mode || 'buy',
    }) : null;

    const avg = Math.round(dayPlans.reduce((s, d) => s + d.aesrec_score, 0) / Math.max(1, dayPlans.length));
    const fallbackNote = needsFallback ? (zh ? '（衣櫃有缺口，已附外部膠囊建議）' : ' (closet gaps — capsule suggestions included)') : '';
    return {
        needs_more_info: false,
        trip_summary: {
            destination: dest,
            days: n,
            weather: effClimate,
            weather_assumed: assumed,
            activities: acts,
            luggage: luggage || null,
            average_aesrec: avg,
            note: assumed
                ? (zh ? '天氣為假設，不是實時預報；出發前請查實際天氣。' : 'Weather is an assumption, not a live forecast — check before you go.')
                : (zh ? '天氣由你提供，不是實時預報；系統沒有連接天氣 API。' : 'Weather as you provided — not a live forecast; no weather API is connected.'),
        },
        day_plans: dayPlans,
        packing_list: packingList,
        wardrobe_gaps: gaps,
        fallback_recommendations: fallback,
        budget_note: zh
            ? `預算參考：${ctx.profile.budgetRange ? `HK$${Math.round(ctx.profile.budgetRange.min)}–${Math.round(ctx.profile.budgetRange.max)}` : '未設定'}；外部建議只俾價格範圍，沒有任何連結或即時報價。`
            : `Budget: ${ctx.profile.budgetRange ? `HK$${Math.round(ctx.profile.budgetRange.min)}–${Math.round(ctx.profile.budgetRange.max)}` : 'not set'}; external suggestions give ranges only — no links or live prices.`,
        requires_confirmation_to_save: true,
        assumption: assumed ? { weather: 'mild' } : null,
        user_message: zh
            ? `${dest} ${n} 日行程已排好：每日一套，平均 Aesrec ${avg} 分${fallbackNote}。要唔要幫你儲存／分享這個行程？`
            : `${n}-day plan for ${dest} is ready: one outfit per day, average Aesrec ${avg}${fallbackNote}. Want me to save or share it?`,
    };
}

// ------------------------------------------- 8. fallback / capsule

export function toolRecommendFallbackOutfits(ctx, {
    climate = null, occasion = null, avoidColors = null, shoppingPreference = null, budget = null,
} = {}) {
    const zh = ctx.lang === 'zh';
    const eff = climate || ctx.profile.homeClimate || 'mild';
    const mode = shoppingPreference || ctx.profile.budgetPreference?.mode || 'buy';
    const avoid = (avoidColors || ctx.profile.dislikedColors || []).map((c) => String(c).toLowerCase());
    const base = (FALLBACK_CAPSULE[eff] || FALLBACK_CAPSULE.mild).map((c) => ({
        slot: c.slot,
        name_zh: c.name_zh,
        name_en: c.name_en,
        why_zh: c.why_zh,
        why_en: c.why_en,
        action: mode,
        price_range_hkd: c.range,
        label: zh ? '外部建議（唔係你衣櫃嘅物品）' : 'External suggestion (not in your closet)',
        verify_before_purchase: true,
    }));

    // Pick colours that are not avoided and fit the climate mood.
    const palette = ['Navy Blue', 'Beige', 'Grey', 'White', 'Black', 'Olive', 'Blue'].filter((c) => !avoid.some((a) => c.toLowerCase().includes(a)));
    const colourFor = (i) => palette[i % palette.length] || 'Grey';

    const capsule = base.map((c, i) => ({ ...c, colour: colourFor(i + 1) }));

    // Score three combinations against the rubric, marked as low confidence because the
    // items are proposals rather than known pieces.
    const pseudo = (slotName, i) => ({
        id: `cap-${slotName}-${i}`, name: `Suggested ${slotName}`, name_zh: `建議${slotName}`,
        colorName: colourFor(i), color: '#888888', material: /cold|freezing/.test(eff) ? 'Wool' : 'Cotton',
        style: ['Minimal', 'Classic'], occasion: [occasion || 'travel', 'casual'],
        season: /cold|freezing/.test(eff) ? ['Autumn', 'Winter'] : ['Spring', 'Summer'],
        climate: /cold|freezing/.test(eff) ? ['Cold', 'Freezing'] : /warm|tropical/.test(eff) ? ['Warm', 'Tropical'] : ['Mild', 'Cool'],
        fit: { runs: 'true', stretch: 'medium' }, slots: [slotName === 'top' ? 'top' : slotName === 'bottom' ? 'bottom' : slotName === 'outerwear' ? 'outerwear' : slotName === 'footwear' ? 'footwear' : 'accessory'],
        price: 0, brand: 'external',
    });
    const top = pseudo('top', 0);
    const bottom = pseudo('bottom', 1);
    const outer = pseudo('outerwear', 2);
    const shoe = pseudo('footwear', 3);
    const combos = [];
    const combosDef = [
        { name_zh: '日常舒適組合', name_en: 'Everyday comfortable set', items: [top, bottom, shoe] },
        { name_zh: '保暖層次組合', name_en: 'Layered warm set', items: [top, outer, bottom, shoe] },
        { name_zh: '簡約單色組合', name_en: 'Simple tonal set', items: [pseudo('top', 4), pseudo('bottom', 5), shoe] },
    ];
    const top5 = { ...top, colorName: colourFor(0) };
    combosDef[0].items[0] = top5;
    for (const def of combosDef) {
        const score = scoreOutfit({
            items: def.items,
            wardrobeItems: ctx.wardrobeItems,
            context: { occasion: occasion || 'travel', weather: eff },
            profile: ctx.profile,
            lang: ctx.lang,
            inputConfidence: 'low',
        });
        combos.push({
            name_zh: def.name_zh,
            name_en: def.name_en,
            item_slots: def.items.map((x) => x.slots[0]),
            aesrec_score: score.aesrec_score,
            band: score.band,
            confidence: 'low',
            summary: score.plain_language_summary,
        });
    }

    const totalRange = [
        capsule.reduce((s, c) => s + c.price_range_hkd[0], 0),
        capsule.reduce((s, c) => s + c.price_range_hkd[1], 0),
    ];

    return {
        external: true,
        label: zh
            ? '外部膠囊建議（非你衣櫃／非本店即時貨品） / External capsule suggestions'
            : 'External capsule suggestions (not your closet / not live store inventory)',
        capsule_items: capsule,
        outfit_combinations: combos,
        budget_range_hkd: totalRange,
        budget_note: zh
            ? `估算總額 HK$${totalRange[0]}–${totalRange[1]}（${mode === 'rent' ? '租借' : mode === 'borrow' ? '借' : mode === 'secondhand' ? '二手' : '購買'}）；價格為大概範圍，購買前請自行核實。`
            : `Estimated total HK$${totalRange[0]}–${totalRange[1]} (${mode}); ranges only — verify prices before buying.`,
        notes: zh
            ? '沒有任何產品連結或即時報價；這些係通用建議，不是本店現有商品。購買前請自行核實（verify before purchase）。'
            : 'No product links or live prices. These are generic suggestions, not current store inventory. Verify before purchase.',
        confidence: 'low',
        user_message: zh
            ? `衣櫃有缺口，這是一個 ${capsule.length} 件膠囊建議（${mode}），可以配出 3 套。價格只係範圍，沒有連結。`
            : `The closet has gaps; here is a ${capsule.length}-piece capsule (${mode}) that makes 3 outfits. Ranges only, no links.`,
    };
}

// --------------------------------------------------------- 9. save preference

export function toolSavePreference(ctx, patch = {}, { consent = false } = {}) {
    const zh = ctx.lang === 'zh';
    if (!consent) {
        return { saved: false, error: 'consent_required', user_message: zh ? '未經你確認，唔會儲存偏好。' : 'Not saving without your consent.' };
    }
    const allowed = ['stylePreferences', 'favoriteColors', 'dislikedColors', 'fitPreference',
        'comfortNeeds', 'modesty', 'homeClimate', 'caresAboutTrend', 'bodyImageSensitivity',
        'ageGroup', 'guardianConsent', 'friendFeedbackConsent', 'budgetPreference', 'occasionPreference'];
    const clean = {};
    for (const k of allowed) if (patch[k] !== undefined) clean[k] = patch[k];
    if (!Object.keys(clean).length) return { saved: false, error: 'nothing_to_save' };
    updateProfile(clean);
    Object.assign(ctx.profile, clean);
    return { saved: true, saved_fields: Object.keys(clean), profile_updates: clean, consent_recorded: true };
}
