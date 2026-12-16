// lib/agent/agent.js
// The orchestrator behind the unified fashion assistant.
//
// Request -> intent (local LLM, with a keyword fallback) -> tools -> structured result.
// Every number in the response comes from a tool; the language model only routes and
// extracts context. Actions with side effects (sending to friends, generating try-on
// media, saving preferences) never happen on the first pass: the response carries a
// draft and a confirmation token, and the client must confirm before anything is sent.
import { randomBytes } from 'node:crypto';
import { getProducts, getProfile } from '../store.js';
import { directory } from '../social.js';
import { classifyAgentIntent, agentLlmStatus, rulesEntities } from './llmAgent.js';
import {
    toolGetUserProfile, toolGetWardrobe, toolRunStyleSurvey, toolScoreOutfit,
    toolPrepareFriendFeedback, toolSendFriendFeedback, toolGenerateTryonAlbum,
    toolPlanTravelOutfits, toolRecommendFallbackOutfits, toolSavePreference,
} from './agentTools.js';
import { scoreOutfit as scorePhotoAesthetic } from '../aesthetic.js';

const SESSION_TTL_MS = 30 * 60000;
const PENDING_TTL_MS = 10 * 60000;
const sessions = new Map();

function now() { return Date.now(); }

function getSession(sessionId, account) {
    const key = `${account?.id || 'guest'}:${sessionId || 'default'}`;
    let s = sessions.get(key);
    if (!s) {
        s = { key, createdAt: now(), updatedAt: now(), pending: null, survey: { asked: [] }, lastOutfit: null };
        sessions.set(key, s);
    }
    s.updatedAt = now();
    // Housekeeping: drop old sessions so the map cannot grow without bound.
    if (sessions.size > 400) {
        for (const [k, v] of sessions) if (now() - v.updatedAt > SESSION_TTL_MS) sessions.delete(k);
    }
    return s;
}

function makeToken() {
    return randomBytes(16).toString('hex');
}

/** Build the tool context from the store + account. */
export function buildCtx({ account = null, lang = 'zh', origin = '', image = null } = {}) {
    const doc = getProfile();
    const products = getProducts();
    const byId = new Map(products.map((p) => [p.id, p]));
    const wardrobeItems = (doc.wardrobe || [])
        .filter((w) => w.product)
        .map((w) => ({ ...w.product, wears: w.wears || 0, monthsAgo: w.monthsAgo ?? 12 }));
    const user = doc.user || {};
    const profile = {
        ...user,
        // The page belongs to the signed-in account; a guest is "訪客".
        name: account?.name || (lang === 'zh' ? '訪客' : 'Guest'),
        avatar: account?.avatar || '🧑',
    };
    return {
        account,
        profile,
        profileDoc: doc,
        products,
        byId,
        wardrobeItems,
        lang,
        origin,
        image,
        directory: account ? directory(account.id) : [],
    };
}

// ------------------------------------------------ resolving what the user wore

function findProductIds(text, products) {
    const t = String(text || '').toLowerCase();
    const ids = new Set();
    for (const m of t.matchAll(/\bp\d{3}\b/g)) ids.add(m[0]);
    for (const p of products) {
        const names = [p.name, p.name_zh].filter(Boolean).map((x) => String(x).toLowerCase());
        if (names.some((n) => n.length >= 2 && t.includes(n))) ids.add(p.id);
    }
    // light heuristic: colour + garment word, e.g. "藍色襯衫"
    if (!ids.size) {
        const words = [
              ['襯衫', 'shirt'], ['t裇', 'tshirt'], ['t-shirt', 'tshirt'], ['連身裙', 'dress'], ['裙', 'dress'],
              ['毛衣', 'sweater'], ['衛衣', 'sweatshirt'], ['外套', 'jacket'], ['羽絨', 'jacket'],
              ['上衣', 'top'], ['牛仔褲', 'jeans'], ['運動褲', 'track pants'], ['長褲', 'trousers'],
              ['短褲', 'shorts'], ['leggings', 'leggings'],
              ['波鞋', 'shoes'], ['鞋', 'shoes'], ['boots', 'boots'], ['靴', 'boots'],
        ];
        const colourWords = [['黑', 'black'], ['白', 'white'], ['藍', 'blue'], ['米', 'beige'], ['灰', 'grey'],
            ['綠', 'green'], ['紅', 'red'], ['粉', 'pink'], ['棕', 'brown'], ['卡其', 'khaki'], ['細', 'navy']];
        const sub = words.find(([w]) => t.includes(w));
        const col = colourWords.find(([w]) => t.includes(w));
        if (sub) {
            const hit = products.find((p) => String(p.subcategory).toLowerCase().includes(sub[1])
                && (!col || String(p.colorName).toLowerCase().includes(col[1])));
            if (hit) ids.add(hit.id);
        }
    }
    return [...ids];
}

function planFor(intents, lang) {
    const zh = lang === 'zh';
    const plan = [];
    const add = (a, b) => plan.push(zh ? a : b);
    if (intents.includes('style_survey')) add('讀取你已設定的風格偏好，準備下一步問題', 'Read your existing preferences and prepare the next questions');
    if (intents.includes('travel_plan')) add('讀取衣櫃與天氣／活動資料，排日對日穿搭並逐日評分', 'Read the closet and trip context, plan day by day and score each day');
    if (intents.includes('score_outfit') || intents.includes('ootd_feedback')) add('用 8 項 Aesrec 評分（場合、色彩、廓形、風格、舒適、衣櫃、自信、流行）', 'Score the outfit on the 8 Aesrec categories');
    if (intents.includes('friend_feedback')) add('準備朋友回饋草稿，等你確認先發送', 'Prepare a friend-feedback draft — sent only after you confirm');
    if (intents.includes('tryon_video')) add('檢查同意與安全設定，再生成 AI 試穿相簿', 'Check consent and safety settings, then generate an AI try-on album');
    if (intents.includes('recommendation')) add('檢查衣櫃缺口，提出外部膠囊建議', 'Check closet gaps and propose an external capsule');
    if (!plan.length) add('理解你的問題並回覆', 'Understand the question and reply');
    return plan;
}

function privacyNote(lang, { shared = false, tryon = false, saved = false } = {}) {
    const zh = lang === 'zh';
    const base = zh
        ? '只使用你已提供同同意嘅偏好、衣櫃同訊息；冇推測健康、宗教、收入、性取向等敏感資料。'
        : 'Only the preferences, closet data and messages you provided; no inference of sensitive attributes.';
    if (shared) return base + (zh ? ' 朋友分享只會喺你確認後發送，連結 24 小時後失效，相片已移除 EXIF。' : ' Sharing happens only after you confirm; links expire in 24h and photos carry no EXIF.');
    if (tryon) return base + (zh ? ' 試穿影像只用於是次回覆，唔會儲存。' : ' Try-on media is used for this response only and is not stored.');
    if (saved) return base + (zh ? ' 只有你確認嘅偏好先會儲存。' : ' Only preferences you confirmed are saved.');
    return base;
}

function safetyNote(lang, intents) {
    const zh = lang === 'zh';
    if (intents.includes('tryon_video')) {
        return zh
            ? '試穿相簿係 AI 生成影像，會明確標示；唔會改變你嘅身形、膚色或樣貌，亦唔會生成裸露或性化內容。未成年人需要監護人同意。'
            : 'Try-on frames are AI-generated and clearly labelled; no body/skin/face alteration, no nudity or sexualised content. Minors need guardian consent.';
    }
    if (intents.includes('score_outfit') || intents.includes('ootd_feedback')) {
        return zh
            ? 'Aesrec 分數只係「穿搭同情境、你嘅偏好」嘅配合度，唔係對你身形或外表嘅評價；你覺得舒服自在最重要。'
            : 'The Aesrec score is about how the outfit fits the context and your preferences — not a judgement of your body or appearance. Your comfort comes first.';
    }
    if (intents.includes('friend_feedback')) {
        return zh
            ? '朋友意見係主觀嘅，唔應該蓋過你自己嘅舒適感；未經你確認唔會發送任何內容。'
            : 'Friends’ feedback is subjective and should not override your own comfort. Nothing is sent without your confirmation.';
    }
    if (intents.includes('recommendation')) {
        return zh ? '外部建議唔係本店現有商品，亦冇任何連結或即時價格；購買前請自行核實。' : 'External suggestions are not current store items; no links or live prices — verify before buying.';
    }
    return '';
}

function bandLabel(band, lang) {
    return band ? (lang === 'zh' ? band.zh : band.en) : '';
}

function outfitItemsBrief(items) {
    return items.map((i) => ({ id: i.id, name: i.name, name_zh: i.name_zh, image: i.image }));
}

// ------------------------------------------------------------------- main

/**
 * @param {object} args
 * @param {string} args.message        the user's message
 * @param {string} [args.lang]         'zh' | 'en'
 * @param {string} [args.sessionId]    client-generated conversation id
 * @param {object} [args.account]      signed-in account or null
 * @param {string} [args.confirmToken] confirm a pending action
 * @param {object} [args.confirmPayload] { recipients?, message? } for friend feedback
 * @param {object} [args.action]       { type:'survey_submit', answers } etc.
 * @param {string} [args.image]        data URL of an uploaded outfit photo
 * @param {Array}  [args.history]      recent turns [{role,text}]
 * @param {string} [args.origin]       e.g. http://127.0.0.1:3000
 */
export async function runAgent({
    message = '', lang = 'zh', sessionId = 'default', account = null,
    confirmToken = null, confirmPayload = {}, action = null,
    image = null, history = [], origin = '',
} = {}) {
    const zh = lang === 'zh';
    const session = getSession(sessionId, account);
    const ctx = buildCtx({ account, lang, origin, image });
    const toolCalls = [];
    const call = (tool, args, fn) => { toolCalls.push({ tool, arguments: args }); return fn(); };

    // Confirmation may also arrive as plain text ("yes", "是", "send it").
    const text = String(message || '').trim();
    const yesText = /^(yes|yep|yeah|ok|okay|send|confirm|go|好|是|係|確認|發送|傳送|可以)[!.。\s]*$/i.test(text);

    // ------------------------------------------------------ 1. confirm path
    if (confirmToken || (yesText && session.pending)) {
        const token = confirmToken || session.pending.token;
        const p = session.pending;
        if (!p || p.token !== token || p.expiresAt < now()) {
            return {
                intent: ['other'], plan: ['檢查待確認動作'], requires_user_confirmation: false,
                confirmation_prompt: null, tool_calls: toolCalls,
                result: {},
                missing_info: ['confirmation_token'],
                privacy_note: privacyNote(lang),
                safety_notes: '',
                user_message: zh ? '之前嘅確認已過期或無效，請再試一次。' : 'That confirmation has expired or is not valid. Please try again.',
            };
        }
        session.pending = null;

        if (p.action === 'friend_feedback') {
            const recipients = Array.isArray(confirmPayload.recipients) && confirmPayload.recipients.length
                ? confirmPayload.recipients
                : p.payload.recipients;
            const allowed = new Map(directory(account?.id || '').map((u) => [u.id, u]));
            const clean = (recipients || []).filter((r) => allowed.has(r.id)).map((r) => ({ id: r.id, name: allowed.get(r.id).name }));
            if (!clean.length) {
                return {
                    intent: ['friend_feedback'], plan: ['發送朋友回饋'], requires_user_confirmation: true,
                    confirmation_prompt: zh ? '請先揀至少一位朋友。' : 'Pick at least one friend first.',
                    tool_calls: toolCalls, result: {}, missing_info: ['recipients'],
                    privacy_note: privacyNote(lang, { shared: true }), safety_notes: safetyNote(lang, ['friend_feedback']),
                    user_message: zh ? '未揀收件人，所以冇發送。' : 'No recipients selected, so nothing was sent.',
                };
            }
            const sent = call('request_friend_feedback', { recipients: clean.map((r) => r.name) },
                () => toolSendFriendFeedback(ctx, {
                    recipients: clean,
                    messages: p.payload.messages,
                    image: p.payload.image,
                    productId: p.payload.productId,
                    aesrec: p.payload.aesrec,
                    includeScore: p.payload.includeScore,
                }));
            return {
                intent: ['friend_feedback'], plan: ['發送朋友回饋'], requires_user_confirmation: false,
                confirmation_prompt: null, tool_calls: toolCalls,
                result: { friend_share_draft: { ...sent, confirmed: true } },
                missing_info: [],
                privacy_note: privacyNote(lang, { shared: true }),
                safety_notes: safetyNote(lang, ['friend_feedback']),
                user_message: sent.status === 'sent'
                    ? (zh ? `已發送給 ${sent.recipients.map((r) => r.name).join('、')}，連結 24 小時後失效。` : `Sent to ${sent.recipients.map((r) => r.name).join(', ')}; the link expires in 24 hours.`)
                    : (zh ? '發送失敗。' : 'Could not send.'),
            };
        }

        if (p.action === 'tryon_album') {
            const album = await call('generate_tryon_video', { productIds: p.payload.productIds, consent: true },
                () => toolGenerateTryonAlbum(ctx, {
                    productIds: p.payload.productIds,
                    photo: confirmPayload.photo || image || p.payload.photo,
                    consent: true,
                }));
            return {
                intent: ['tryon_video'], plan: ['生成 AI 試穿相簿'], requires_user_confirmation: false,
                confirmation_prompt: null, tool_calls: toolCalls,
                result: { tryon_video: album },
                missing_info: album.missing || [],
                privacy_note: privacyNote(lang, { tryon: true }),
                safety_notes: album.safety_notes || safetyNote(lang, ['tryon_video']),
                user_message: album.user_message,
            };
        }

        if (p.action === 'save_preference') {
            const saved = call('save_preference', p.payload.patch, () => toolSavePreference(ctx, p.payload.patch, { consent: true }));
            return {
                intent: ['style_survey'], plan: ['儲存已確認的偏好'], requires_user_confirmation: false,
                confirmation_prompt: null, tool_calls: toolCalls,
                result: { profile_updates: saved.profile_updates || {} },
                missing_info: [], privacy_note: privacyNote(lang, { saved: true }), safety_notes: '',
                user_message: zh ? '已記低你的偏好。' : 'Saved your preferences.',
            };
        }

        return {
            intent: ['other'], plan: [], requires_user_confirmation: false, confirmation_prompt: null,
            tool_calls: toolCalls, result: {}, missing_info: [], privacy_note: privacyNote(lang), safety_notes: '',
            user_message: zh ? '唔認得這個確認。' : 'I do not recognise that confirmation.',
        };
    }

    // ------------------------------------------------- 2. structured actions
    // The survey answers arrive as a structured action; they are explicit consent to save.
    if (action && action.type === 'survey_submit' && action.answers) {
        const survey = call('run_style_survey', { answers: action.answers }, () =>
            toolRunStyleSurvey(ctx, { answers: action.answers, asked: session.survey.asked }));
        session.survey.asked = survey.asked;
        const done = survey.survey_complete;
        return {
            intent: ['style_survey'], plan: planFor(['style_survey'], lang),
            requires_user_confirmation: false, confirmation_prompt: null, tool_calls: toolCalls,
            result: { survey },
            missing_info: done ? [] : survey.questions.map((q) => q.field),
            privacy_note: privacyNote(lang, { saved: true }),
            safety_notes: '',
            user_message: done
                ? (zh ? '風格問卷完成，已儲存你的偏好。之後嘅 Aesrec 評分同建議會更準。' : 'Survey complete and preferences saved. Aesrec scores will be more precise.')
                : (zh ? `已儲存。仲有 ${survey.remaining} 條問題，繼續？` : `Saved. ${survey.remaining} questions left — continue?`),
        };
    }

    // Faster path for "continue the survey" without a message: if session has a pending
    // survey or the only intent is style_survey.
    const actionLike = Boolean(action && action.type === 'survey_next');

    // ---------------------------------------------------------- 3. classify
    const cls = await classifyAgentIntent({ message, lang, history });
    let intents = cls.intents;
    const ents = { ...rulesEntities(message), ...cls.entities };
    // The UI can send a structured "score these items" action instead of prose.
    if (action && action.type === 'score_items') {
        intents = [...new Set([...intents, 'score_outfit', 'ootd_feedback'])];
        if (Array.isArray(action.itemIds)) ents.productIds = action.itemIds.map(String);
        if (action.occasion) ents.occasion = action.occasion;
        if (action.weather) ents.weather = action.weather;
    }
    if (actionLike) intents = [...new Set([...intents, 'style_survey'])];
    if (!intents.length) intents = ['other'];

    // Explicit product ids in the message always win over the model's extraction.
    const msgIds = findProductIds(message, ctx.products);
    const itemIds = [...new Set([...(msgIds || []), ...(ents.productIds || [])])].filter((id) => ctx.byId.has(id));

    // A sentence naming a product but asking for a score should be scored even if the
    // classifier missed the intent.
    if (itemIds.length && (/評分|幾多分|score|aesrec|好唔好/i.test(message)) && !intents.includes('score_outfit')) {
        intents = [...new Set([...intents, 'score_outfit'])];
    }
    if (intents.includes('score_outfit') && !intents.includes('ootd_feedback') && /今日|著|穿搭|outfit|look/i.test(message)) {
        intents.push('ootd_feedback');
    }

    const result = {};
    let requiresConfirmation = false;
    let confirmationPrompt = null;
    let confirmationToken = null;
    let userMessage = '';
    let missingInfo = [];
    const setPending = (act, payload) => {
        const token = makeToken();
        session.pending = { token, action: act, payload, createdAt: now(), expiresAt: now() + PENDING_TTL_MS };
        requiresConfirmation = true;
        confirmationToken = token;
        return token;
    };

    // -------------------------------------------------------- score / OOTD
    if (intents.includes('score_outfit') || intents.includes('ootd_feedback')) {
        let ids = itemIds;
        if (!ids.length && session.lastOutfit?.itemIds?.length) ids = session.lastOutfit.itemIds;
        if (!ids.length && image) {
            // We can see that a photo arrived, but this local install has no vision model
            // that can name the garments. The photo-based Aesrec preview is offered as a
            // separate signal; the 8-category score needs the items.
            let preview = null;
            try { preview = await scorePhotoAesthetic(image, { lang }); } catch { /* service off */ }
            result.photo_preview = preview && preview.online !== false ? preview : null;
        }
        if (ids.length) {
            const items = ids.map((id) => ctx.byId.get(id)).filter(Boolean);
            const occasion = ents.occasion || session.lastOutfit?.occasion || null;
            const weather = ents.weather || session.lastOutfit?.weather || null;
            const aesrec = call('score_outfit', { itemIds: ids, occasion, weather }, () =>
                toolScoreOutfit(ctx, { itemIds: ids, occasion, weather }));
            aesrec.items = outfitItemsBrief(items);
            session.lastOutfit = { itemIds: ids, occasion, weather };
            session.lastAesrec = aesrec;
            result.aesrec_result = aesrec;
            result.ootd_feedback = aesrec.plain_language_summary;
            missingInfo = aesrec.missing_info || [];
            userMessage = aesrec.plain_language_summary;
        } else {
            missingInfo = ['outfit_items'];
            result.ootd_feedback = zh
                ? '我需要知道你今日著咗邊幾件。你可以喺下面揀（由衣櫃或商品目錄），或者直接打商品名／ID。'
                : 'I need to know what you are wearing. Pick items below (from your closet or the catalogue) or type product names/ids.';
            userMessage = result.ootd_feedback;
            if (image && !result.photo_preview) {
                userMessage += zh
                    ? ' 相片已收到，但本地安裝冇辨識衣物嘅視覺模型，所以要用商品資料先可以計 8 項 Aesrec 分。'
                    : ' The photo arrived, but this local install has no vision model to name garments — the 8-category Aesrec score needs product data.';
            }
            missingInfo.push('occasion', 'weather');
        }
    }

    // -------------------------------------------------------- travel planning
    if (intents.includes('travel_plan')) {
        const args = {
            destination: ents.destination || '',
            days: Number(ents.days) || 0,
            activities: ents.activities || [],
            weather: ents.weather || null,
            luggage: action?.luggage || '',
        };
        const plan = call('plan_travel_outfits', args, () => toolPlanTravelOutfits(ctx, args));
        result.travel_plan = plan;
        if (plan.needs_more_info) {
            missingInfo = [...new Set([...missingInfo, ...(plan.missing_info || [])])];
            userMessage = plan.user_message;
        } else {
            userMessage = plan.user_message;
            requiresConfirmation = true;
            confirmationPrompt = zh
                ? '要唔要儲存或分享呢個行程？（回覆「好」或按確認）'
                : 'Save or share this plan? (reply "yes" or press confirm)';
            confirmationToken = setPending('travel_save', { destination: plan.trip_summary.destination, days: plan.trip_summary.days });
        }
    }

    // ----------------------------------------------------------- style survey
    if (intents.includes('style_survey') && !result.survey) {
        const survey = call('run_style_survey', {}, () => toolRunStyleSurvey(ctx, { asked: session.survey.asked }));
        session.survey.asked = survey.asked;
        result.survey = survey;
        missingInfo = [...new Set([...missingInfo, ...survey.questions.map((q) => q.field)])];
        userMessage = survey.survey_complete
            ? (zh ? '你嘅風格資料已經齊全，可以直接叫我評分或排旅行穿搭。' : 'Your style profile is complete — ask me to score an outfit or plan a trip.')
            : (zh ? `我準備了 ${survey.questions.length} 條問題（可以 skip）。答完之後評分會更準。` : `Here are ${survey.questions.length} questions (you can skip). Answers make scoring more precise.`);
    }

    // ------------------------------------------------------ friend feedback
    if (intents.includes('friend_feedback')) {
        const aesrec = result.aesrec_result || session.lastAesrec || null;
        const includeScore = /分數|score|aesrec|評分/i.test(message);
        const draftRes = call('prepare_friend_feedback', { recipientNames: ents.recipientNames || [] }, () =>
            toolPrepareFriendFeedback(ctx, {
                message,
                includeScore,
                aesrec,
                image: image || null,
                productId: session.lastOutfit?.itemIds?.[0] || null,
                recipientIds: ents.recipientIds || [],
            }));
        const draft = draftRes.draft || draftRes;
        result.friend_share_draft = {
            ...draft,
            recipients: draft.recipients || [],
            recipient_options: draft.recipient_options || [],
            status: draftRes.status || 'awaiting_confirmation',
            message_preview: draft.message_preview || [],
            image_ref: draft.image_ref,
            expires_in_hours: 24,
            needs_recipients: Boolean(draftRes.needs_recipients),
            reason_if_blocked: draftRes.reason_if_blocked || null,
        };
        if (draftRes.status === 'blocked') {
            userMessage = draftRes.user_message;
            missingInfo = [...new Set([...missingInfo, 'sign_in'])];
        } else {
            const names = (draft.recipients || []).map((r) => r.name);
            setPending('friend_feedback', {
                recipients: draft.recipients || [],
                messages: (draft.message_preview || []).map((m) => ({ to: m.to, message: m.message })),
                image: image || null,
                productId: session.lastOutfit?.itemIds?.[0] || null,
                aesrec: includeScore ? aesrec : null,
                includeScore,
                optionCount: draftRes.option_count || 0,
            });
            const promptZh = names.length
                ? `要唔要發送呢個草稿俾 ${names.join('、')}？（會建立 24 小時連結，EXIF 已移除）回覆「好」或按確認。`
                : '揀邊位朋友？我會先顯示收件人、訊息同圖片，確認後先發送。';
            confirmationPrompt = zh ? promptZh : (names.length
                ? `Send this draft to ${names.join(', ')}? (creates a 24h link, EXIF removed) Reply "yes" or press confirm.`
                : 'Which friends? I will show recipients, message and image first, then send only after you confirm.');
            userMessage = userMessage
                ? `${userMessage} ${confirmationPrompt}`
                : (draftRes.needs_recipients
                    ? (zh ? '已準備好朋友回饋草稿。請揀收件人（下面列出可用朋友）。' : 'Draft ready. Pick the recipients below.')
                    : (zh ? '已準備好朋友回饋草稿，等你確認先發送。' : 'Friend-feedback draft ready — nothing is sent until you confirm.'));
        }
    }

    // ------------------------------------------------------------- try-on
    if (intents.includes('tryon_video')) {
        const productIds = (itemIds.length ? itemIds : (session.lastOutfit?.itemIds || [])).slice(0, 3);
        if (!productIds.length) productIds.push(...[...ctx.byId.keys()].slice(0, 1));
        // Try without consent first: the tool tells us whether a photo/consent is missing.
        const pre = await call('generate_tryon_video', { productIds }, () =>
            toolGenerateTryonAlbum(ctx, { productIds, photo: image || null, consent: false }));
        result.tryon_video = pre;
        if (pre.status === 'blocked') {
            userMessage = pre.user_message;
            missingInfo = [...new Set([...missingInfo, 'guardian_consent'])];
        } else if (pre.missing?.includes('photo')) {
            userMessage = pre.user_message;
            missingInfo = [...new Set([...missingInfo, 'photo'])];
        } else if (pre.missing?.includes('garments')) {
            userMessage = pre.user_message;
            missingInfo = [...new Set([...missingInfo, 'garments'])];
        } else if (pre.status === 'needs_more_input' && pre.missing?.includes('consent')) {
            setPending('tryon_album', { productIds, photo: image || null });
            confirmationPrompt = zh
                ? `確認用你嘅照片 + ${productIds.join('、')} 生成 AI 試穿相簿嗎？（會標示 AI 生成、唔會儲存）`
                : `Generate an AI try-on album from your photo and ${productIds.join(', ')}? (labelled AI-generated, not stored)`;
            userMessage = userMessage ? `${userMessage} ${confirmationPrompt}` : pre.user_message;
        } else {
            userMessage = pre.user_message;
        }
    }

    // ----------------------------------------------------- fallback capsule
    if (intents.includes('recommendation')) {
        const args = {
            climate: ents.weather || null,
            occasion: ents.occasion || null,
            shoppingPreference: action?.shoppingPreference || null,
        };
        const rec = call('recommend_fallback_outfits', args, () => toolRecommendFallbackOutfits(ctx, args));
        result.fallback_recommendation = rec;
        if (!userMessage) userMessage = rec.user_message;
        else if (!result.travel_plan) userMessage = `${userMessage} ${rec.user_message}`;
    }

    // ------------------------------------------------------------- other
    if (!Object.keys(result).length) {
        userMessage = zh
            ? '我係你嘅穿搭助手：可以幫你評分穿搭（Aesrec）、問朋友意見、排旅行穿搭、試穿相簿、風格問卷。想由邊樣開始？'
            : 'I am your style assistant: I can score an outfit (Aesrec), ask friends for feedback, plan travel outfits, make a try-on album, or run the style survey. Where shall we start?';
        if (intents.includes('other') && !userMessage) {
            userMessage = zh ? '未太明白你想做邊項，可以試下講「幫我評分呢套穿搭」或者「規劃 3 日旅行穿搭」。' : 'Not sure which task you mean — try "score this outfit" or "plan 3 days of travel outfits".';
        }
        if (intents.includes('other') && /^\s*(hi|hello|你好|哈囉|嗨)/i.test(text)) {
            userMessage = zh ? '你好！想我幫你評分穿搭、排旅行行程，定係問朋友意見？' : 'Hi! Want an outfit score, a travel plan, or friend feedback?';
        }
    }

    const llmFinal = cls.llm || { used: false };
    const out = {
        intent: intents,
        plan: planFor(intents, lang),
        requires_user_confirmation: requiresConfirmation,
        confirmation_prompt: confirmationPrompt,
        confirmation_token: confirmationToken,
        tool_calls: toolCalls,
        result,
        missing_info: [...new Set(missingInfo)],
        privacy_note: privacyNote(lang, {
            shared: intents.includes('friend_feedback'),
            tryon: intents.includes('tryon_video'),
            saved: Boolean(result.profile_updates) || intents.includes('style_survey'),
        }),
        safety_notes: safetyNote(lang, intents),
        user_message: userMessage,
        llm: { source: cls.source, model: llmFinal.model || null, used: Boolean(llmFinal.used), reason: llmFinal.reason || null },
        // The UI uses these to show what was actually used; not part of the spec's schema.
        context_used: {
            occasion: ents.occasion || null,
            weather: ents.weather || null,
            destination: ents.destination || null,
            days: ents.days || 0,
            itemIds: itemIds || [],
        },
    };
    return out;
}

export async function agentStatus() {
    const llm = await agentLlmStatus();
    return { llm, time: new Date().toISOString() };
}

export { sessions as agentSessions };
