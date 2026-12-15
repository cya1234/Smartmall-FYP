// lib/agent/llmAgent.js
// Local LLM (Ollama) used for the things a language model is good at: reading the
// user's intent and pulling context out of a sentence.
//
// What the model is NOT allowed to do: score an outfit, invent a wardrobe item, produce
// a price, or decide whether to send something to friends. Those come from deterministic
// code (lib/agent/aesrec.js and lib/agent/agentTools.js). If the model is unavailable or
// returns nonsense, a keyword classifier takes over and the response says so.
import { parseOccasion, parseClimate } from './aesrec.js';

const LLM_URL = (process.env.LLM_URL || 'http://127.0.0.1:11434').replace(/\/v1\/?$/, '');
const LLM_MODEL = process.env.AGENT_LLM_MODEL || 'qwen2.5:3b-instruct';
const LLM_TIMEOUT_MS = Number(process.env.AGENT_LLM_TIMEOUT_MS) || 15000;
const ENABLED = process.env.AGENT_LLM !== '0' && process.env.AGENT_LLM !== 'false';

export const AGENT_INTENTS = [
    'score_outfit', 'style_survey', 'ootd_feedback', 'friend_feedback',
    'tryon_video', 'travel_plan', 'recommendation', 'other',
];

const SYSTEM = `You route requests for a personal fashion assistant in Hong Kong.
Return ONLY one JSON object, no prose:
{"intents":["..."],"entities":{"occasion":"","weather":"","destination":"","days":0,"activities":[],"productIds":[]}}

intents — choose every one that applies:
- score_outfit: asks how good an outfit is, for a score, or describes what they are wearing
- ootd_feedback: "is my outfit okay today", "rate my OOTD", asks for opinion on a look
- style_survey: wants to set or update style preferences, or asks to be interviewed
- friend_feedback: wants friends' opinions, a vote, or to share a look for feedback
- tryon_video: asks to see an outfit on themselves, try-on, or a try-on video/album
- travel_plan: trip, travel, packing list, day-by-day outfits, weather at a destination
- recommendation: closet is empty/insufficient, asks what to buy/rent, a capsule list
- other: anything else

entities:
- occasion: one of work, office, business, wedding, date, dinner, party, travel, vacation, ski,
  hiking, outdoor, gym, casual, weekend, interview, formal — or ""
- weather: one of cold, freezing, cool, mild, warm, tropical — or ""
- destination: city or region name if the user names one, else ""
- days: number of trip days (0 if not stated)
- activities: short list such as ["skiing","shopping","business meeting"]
- productIds: any product ids (p001 style) mentioned verbatim
- Use English identifiers for occasion/weather. Never guess a field that is not in the text.`;

export async function agentLlmStatus() {
    if (!ENABLED) return { enabled: false, available: false, model: LLM_MODEL, url: LLM_URL };
    try {
        const r = await fetch(`${LLM_URL}/api/tags`, { signal: AbortSignal.timeout(2500) });
        if (!r.ok) return { enabled: true, available: false, model: LLM_MODEL, url: LLM_URL };
        const j = await r.json();
        const names = (j.models || []).map((m) => m.name);
        const have = names.includes(LLM_MODEL) || names.some((n) => n.startsWith(LLM_MODEL.split(':')[0]));
        return { enabled: true, available: have, model: LLM_MODEL, url: LLM_URL, models: names };
    } catch {
        return { enabled: true, available: false, model: LLM_MODEL, url: LLM_URL };
    }
}

// --------------------------------------------------------------- rules fallback

const RULE_INTENTS = [
    ['travel_plan', /旅行|旅遊|出差|行程|滑雪|trip|travel|vacation|pack|行李|itinerary|day[- ]by[- ]day/i],
    ['friend_feedback', /朋友|閨蜜|意見|投票|分享|friend|feedback|vote|ask (my|them)/i],
    ['tryon_video', /試穿|試身|影片|短片|相簿|try[- ]?on|video|album/i],
    ['style_survey', /問卷|風格測驗|風格偏好|設定.*偏好|偏好.*設定|偏好設定|survey|style profile|preferences/i],
    ['recommendation', /衣櫃.*(空|唔夠|不足)|唔夠衫|膠囊|capsule|買咩|買什麼|what to buy|rent|租|borrow|借|second[- ]?hand|二手/i],
    ['score_outfit', /評分|幾多分|幾分|好唔好|好唔好看|aesrec|score|rate/i],
    ['ootd_feedback', /ootd|今日.*(著|穿)|穿搭|這套|呢套|搭配|outfit|look/i],
];

export function rulesClassify(message, lang = 'zh') {
    const text = String(message || '');
    const intents = [];
    for (const [name, re] of RULE_INTENTS) {
        if (re.test(text)) intents.push(name);
    }
    if (!intents.length) intents.push('other');
    // "score" and "ootd" usually arrive together
    if (intents.includes('score_outfit') && !intents.includes('ootd_feedback') && /今日|今日.*(著|穿)|my outfit|呢套/i.test(text)) {
        intents.push('ootd_feedback');
    }
    return { intents: [...new Set(intents)], entities: rulesEntities(text), source: 'rules' };
}

const DESTINATIONS = ['北海道', '東京', '大阪', '京都', '首爾', '台北', '曼谷', '新加坡', '倫敦', '巴黎', '紐約',
    '北海道', 'Hokkaido', 'Tokyo', 'Seoul', 'Taipei', 'Bangkok', 'Singapore', 'London', 'Paris', 'New York',
    '東京', '大阪', '香港', 'Hong Kong', '瑞士', 'Switzerland', '日本', 'Japan', '韓國', 'Korea', '台灣', 'Taiwan'];

export function rulesEntities(text) {
    const t = String(text || '');
    const occasion = parseOccasion(t);
    const weather = parseClimate(t);
    const destination = DESTINATIONS.find((d) => t.toLowerCase().includes(d.toLowerCase())) || '';
    let days = 0;
    const m = t.match(/(\d+)\s*(日|天|晚|days?|nights?)/i);
    if (m) days = Number(m[1]);
    const activities = [];
    if (/滑雪|ski/i.test(t)) activities.push('skiing');
    if (/行山|hiking|hike/i.test(t)) activities.push('hiking');
    if (/會議|business meeting|meeting/i.test(t)) activities.push('business meeting');
    if (/購物|shopping/i.test(t)) activities.push('shopping');
    if (/觀光|sightseeing|tour/i.test(t)) activities.push('sightseeing');
    if (/海邊|沙灘|beach/i.test(t)) activities.push('beach');
    const productIds = [...new Set((t.match(/\bp\d{3}\b/g) || []))];
    return { occasion: occasion || '', weather: weather || '', destination, days, activities, productIds };
}

// ---------------------------------------------------------------- LLM classify

function cleanEntities(raw, fallback) {
    const e = raw && typeof raw === 'object' ? raw : {};
    // The model may answer in Chinese ("返工", "涼"); normalise to the tag vocabulary the
    // rubric understands, and fall back to the keyword extractor when it cannot.
    const normOccasion = (v) => {
        if (!v) return fallback.occasion;
        const s = String(v).trim().toLowerCase();
        const parsed = parseOccasion(s);
        if (parsed) return parsed;
        const allowed = ['work', 'office', 'business', 'wedding', 'date', 'dinner', 'party', 'travel',
            'vacation', 'ski', 'hiking', 'outdoor', 'gym', 'casual', 'weekend', 'interview', 'formal'];
        return allowed.includes(s) ? s : fallback.occasion;
    };
    const normWeather = (v) => {
        if (!v) return fallback.weather;
        const s = String(v).trim().toLowerCase();
        const parsed = parseClimate(s);
        if (parsed) return parsed;
        const allowed = ['freezing', 'cold', 'cool', 'mild', 'warm', 'tropical'];
        return allowed.includes(s) ? s : fallback.weather;
    };
    const occasion = normOccasion(e.occasion);
    const weather = normWeather(e.weather);
    const destination = typeof e.destination === 'string' ? e.destination.trim() : fallback.destination;
    const days = Number.isFinite(Number(e.days)) && Number(e.days) > 0 ? Math.min(60, Math.round(Number(e.days))) : fallback.days;
    const activities = Array.isArray(e.activities) ? e.activities.map(String).slice(0, 8) : fallback.activities;
    const productIds = Array.isArray(e.productIds)
        ? [...new Set(e.productIds.map((x) => String(x).toLowerCase()).filter((x) => /^p\d{3}$/.test(x)))]
        : fallback.productIds;
    return { occasion, weather, destination, days, activities, productIds };
}

/**
 * Ask the local model for intents + entities. Falls back to the keyword classifier on
 * any error, timeout or invalid output, and reports which path was used.
 */
export async function classifyAgentIntent({ message, lang = 'zh', history = [] } = {}) {
    const rules = rulesClassify(message, lang);
    if (!ENABLED) return { ...rules, source: 'rules', llm: { used: false, reason: 'disabled' } };

    const recent = (history || []).slice(-4).map((h) => `${h.role === 'user' ? 'User' : 'Assistant'}: ${String(h.text || '').slice(0, 200)}`).join('\n');
    const prompt = `${recent ? `Recent conversation:\n${recent}\n\n` : ''}User message: ${String(message || '').slice(0, 600)}`;

    try {
        const res = await fetch(`${LLM_URL}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(LLM_TIMEOUT_MS),
            body: JSON.stringify({
                model: LLM_MODEL,
                stream: false,
                format: 'json',
                // Keep the model resident between turns so a demo does not pay the cold
                // load twice; 3B is ~2 GB and fits beside CatVTON on the 12 GB card.
                keep_alive: '30m',
                messages: [
                    { role: 'system', content: SYSTEM },
                    { role: 'user', content: prompt },
                ],
                options: { temperature: 0, num_predict: 220 },
            }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const j = await res.json();
        const parsed = JSON.parse(j.message?.content || '{}');
        const rawIntents = Array.isArray(parsed.intents) ? parsed.intents : [];
        let intents = rawIntents.filter((i) => AGENT_INTENTS.includes(i));
        if (!intents.length) throw new Error('no valid intents');
        const entities = cleanEntities(parsed.entities, rules.entities);

        // Keep a deterministic safety net: a clear keyword hit should not be dropped.
        if (rules.intents.includes('friend_feedback') && !intents.includes('friend_feedback')) intents.push('friend_feedback');
        if (rules.intents.includes('tryon_video') && !intents.includes('tryon_video')) intents.push('tryon_video');
        // Strong single-purpose keywords always route, even if the small model missed them.
        if (/評分|幾多分|幾分|aesrec|score/i.test(message) && !intents.includes('score_outfit')) intents.push('score_outfit');
        if (/問卷|風格偏好|設定.*偏好|survey/i.test(message) && !intents.includes('style_survey')) intents.push('style_survey');
        // Drop intents the text does not support: the 3B model sometimes reads "寒冷" as a
        // trip or a shopping request. A travel plan needs a place, a duration or travel
        // words; a capsule request needs shortage/capsule words.
        const hasTravel = /旅行|旅遊|出差|行程|滑雪|trip|travel|vacation|pack|行李|itinerary/i.test(message);
        if (intents.includes('travel_plan') && !hasTravel && !entities.destination && !entities.days) {
            intents = intents.filter((i) => i !== 'travel_plan');
        }
        const hasCapsule = /膠囊|capsule|買咩|買什麼|what to buy|唔夠|不足|衣櫃.*(空|唔夠)|rent|租|borrow|借|second[- ]?hand|二手/i.test(message);
        if (intents.includes('recommendation') && !hasCapsule) intents = intents.filter((i) => i !== 'recommendation');
        if (!intents.length) intents = rules.intents.length ? rules.intents : ['other'];
        intents = [...new Set(intents)];
        return { intents, entities, source: 'llm', llm: { used: true, model: LLM_MODEL, ms: null } };
    } catch (err) {
        return { ...rules, source: 'rules', llm: { used: false, reason: String(err.message || err).slice(0, 80) } };
    }
}
