# SmartMall — FYP Product Plan (Sections 1–4)

**Status:** Draft v1 for approval — Sections 5–9 to follow after confirmation
**Date:** 16 Dec 2026 (v1.3) · **Demo target:** 8 Jan 2027 · **Build freeze:** 5 Jan · **Rehearsal:** 6 Jan
**Baseline:** the existing SmartMall build (**107 products** from 16 Dec — the original 57 plus 50 clothes & trousers, p075–p124; local CatVTON, price forecast, assistant/agent, social, accounts)
**Language:** English (UI copy examples in HK English + Traditional Chinese)

---

## One-sentence restatement

**SmartMall is a Hong Kong fashion shopping site that turns a first visit into a personalised journey: a short questionnaire and ongoing behaviour shape explainable recommendations, a private local virtual try-on shows garments on the shopper's own photo, price forecasts say when to buy, and store availability closes the loop to a physical visit.**

---

## Answers on record & assumptions

| Decision | Answer |
|---|---|
| Plan basis | Existing SmartMall build — plan works from what is live today and lists only the gaps |
| Demo date | **8 Jan 2027** → ~3 calendar weeks from 16 Dec; assume ~13–15 productive working days over Christmas/New Year |
| 3D + real-time VTON | **Confirmed 16 Dec:** build the 3D turntable **last** (go/no-go 2 Jan); real-time camera → 3D stays a **future blueprint** unless the turntable turns out easy — then attempt it after 3D |
| MVP scope | **Confirmed 16 Dec:** items 1–3 are core; **try-on history** and **store booking** are nice-to-have — drop if time is short, fiddly, or the laptop is struggling; 3D turntable built last; real-time = blueprint |
| Nice-to-have fallbacks | Try-on history → show saved items + style profile; store booking → locator + stock + pickup guidance with a static “reserve” slide |
| Two personas | **Plan only** for now — not built yet |
| Coupon / style wheel | Build it for real (coupon + preference weighting) |
| Demo setup | One laptop, multiple browser windows (normal + incognito) |
| Language | **All English** (report, slides, plan) |
| Delivery | Reply + Google Drive Word document |
| Dates | Build freeze **5 Jan** · rehearsal **6 Jan** · demo **8 Jan** (7 Jan spare) |

**Labelled assumptions**

1. Solo developer; effort estimates are person-days. Parallelise if teammates help.
2. Jan 8 is the final demo/defence; build freeze **5 Jan**, rehearsal **6 Jan**, demo **8 Jan** (7 Jan spare).
3. No paid cloud APIs. VTON and the local LLM run on the existing RTX 4070 (12 GB); CatVTON is single-image.
4. "3D model VTON" means a **3D turntable preview** (VTON image presented on a rotatable 3D mannequin / depth card, 3–4 views) — not true 3D garment reconstruction.
5. "Real-time camera VTON" means **webcam motion drives the 3D preview** (a "digital twin" preview, not a generative video); it is a future blueprint unless everything else is done.
6. Catalogue is now **107 fashion items** (57 original + 50 clothes/trousers added 16 Dec, p075–p124) — all real product photography from the Myntra source; no generated or drawn imagery.
7. No legal claims. PDPO considerations are flagged, not legal advice.
8. Two demo accounts: **Person A (Chloe)** and **Person B (Marco)** — see §2 and §4.

---

# 1. Product Summary

## 1.1 Elevator pitch

SmartMall is a Hong Kong fashion storefront that makes personalisation **visible and explainable**: a two-minute questionnaire, a style wheel and everyday browsing shape a per-shopper ranking with a one-line "because you chose…" reason under each pick; a consent-gated, locally processed virtual try-on lets shoppers see garments on their own photo without the image leaving the machine; a price forecast says buy now or wait; and live store stock plus a demo visit reservation turn the online browse into a real shop visit. Everything shown as a number comes from a tool, and the demo clearly separates what is live from what is roadmap.

## 1.2 Problem statement

Hong Kong online fashion shoppers face five recurring frictions:

1. **Choice overload with generic rankings** — "Recommended for you" is the same for everyone, so it does not feel personal and cannot be checked.
2. **Fit and look uncertainty** — shoppers cannot tell how a garment will look on them or whether it suits the occasion; returns follow.
3. **Opaque recommendation logic** — when a site does personalise, it rarely says why, so shoppers do not trust it.
4. **Price timing uncertainty** — "is it worth waiting for a discount?" is guesswork.
5. **Online–offline disconnect** — stock, size availability and try-on in a physical store are disconnected from the online browse; and photo-based try-on raises privacy worries.

## 1.3 Target user

**Primary:** Hong Kong shoppers aged 18–35, bilingual (Traditional Chinese / English), mobile-first, who browse online and often visit a store before buying. Style-aware, budget-conscious, privacy-conscious about photos and personal data.

**Two demo personas (used throughout):**

| | **Person A — Chloe** | **Person B — Marco** |
|---|---|---|
| Profile | 26, Tsim Sha Tsui, office commuter | 23, Mong Kok, student / part-time |
| Style | Minimal, Smart Casual, Classic | Street, Sporty, Casual |
| Colours | Navy, Beige, White, Grey | Black, Navy, Grey, Olive |
| Avoids | Pink, Coral, Red | Beige, Cream, Pink |
| Occasions | Work, Weekend, Dinner | Weekend, Outdoor, Gym |
| Budget | HK$300–1,500 | HK$150–800 |
| Wardrobe (demo) | Oxford shirt, chinos, white sneakers, trench, black trousers | Navy tee, navy jeans, white sneakers, fleece, black shorts |
| Wants | "easy to walk in", regular fit | breathable / stretch, relaxed fit, some trend |

**Secondary (later):** store staff / merchandisers — stock, pickup, booking view.

## 1.4 Value proposition

- **Explainable personalisation** — "Because you chose **Minimal + Classic** and **Navy / Beige**, we boosted these" — visible on every recommendation, testable, and resettable.
- **Private local try-on** — photo stays in the browser and goes only to the local VTON service; consent-gated; AI-generated labelled; delete any time.
- **Buy at the right time** — Prophet price forecast with a buy-now / wait advisory and honest "demo history" labelling.
- **Online → store** — per-store stock, pickup guidance, and a demo "reserve a visit" flow.
- **Trust by construction** — numbers come from tools, not from a language model; demo vs future is always labelled.

## 1.5 MVP scope vs future scope

**Status key:** ✅ built and demo-ready · ✏️ build for 8 Jan (MVP) · 🅿️ stretch, attempted last · 🔭 future roadmap / PPT only.

| Capability | Built today (16 Dec) | 8 Jan MVP | Future roadmap |
|---|---|---|---|
| Catalogue, search, PDP, filters (107 items, 34 subcategories) | ✅ | Polish copy + "For you" sort | Scale catalogue, richer facets |
| First-visit onboarding (10 questions, per account) | ✅ | Connect to ranking + explanation | Adaptive question set |
| **For You ranking + "because you chose…"** | ✏️ ranking only inside assistant | **✏️ SPS + Home/Shop "For You" + why panel + hidden avoids** | Learned weights from clicks; A/B-validated |
| Coupon / style wheel | ✅ survey + prize wheel (HK$1–10) | **✏️ place after onboarding; add style boost + refreshed picks** | Dynamic offers, partner coupons |
| Two demo personas (A/B) | ✏️ | **✏️ seeded accounts + isolated preference profiles** | More cohorts |
| Login, reset email, profile, private account | ✅ | PDPO consent centre (view/reset/delete prefs) | OAuth, 2FA |
| Post-login deeper survey | ⚠️ exists as survey + agent survey | **✏️ one coherent "style profile" step** | Longitudinal preference tracking |
| Photo VTON (CatVTON, 17 demo garments) | ✅ | Before/after view + save look; keep privacy/delete | More garments, multi-garment |
| **3D turntable preview** | ✏️ | **🅿️ built last; if time/power short → PPT blueprint** | True 3D garment reconstruction |
| **Real-time camera → 3D ("digital twin")** | ✏️ | **🔭 PPT blueprint; live only if 3D done** | Real-time, low-latency streaming |
| Price prediction + cross-platform price agent | ✅ | Embed advisory on PDP; honest labels | Real price feeds |
| Wardrobe / closet / style profile | ⚠️ wardrobe + memory; no try-on history | **✏️ nice-to-have: try-on history + saved looks** (cut if short; alt = saved items + style profile) | Auto wardrobe from orders |
| Messages / notifications (live SSE, DM, group) | ✅ | Add price-drop / saved-look reminders | Partner & store messages |
| AI chatbot (assistant + agent, follow-ups) | ✅ | Keep; rehearse 3 demo prompts | Larger local model, voice |
| Store locator, stock, pickup | ✅ | **✏️ nice-to-have: "reserve a visit" (demo record)** (cut if short; alt = locator + stock + pickup) | Real merchant booking |
| Friends feedback + social | ✅ (built 15 Dec) | Show consent-gated feedback moment | Friend graph, group voting analytics |
| A/B experiment framework | ✅ (0 participants) | Honest statement + recruiting plan | 15–25 real participants |
| PDPO consent / privacy centre | ⚠️ partial | **✏️ consent flags, view/reset personalisation** | DPO review, audit log |

**What stays out of the MVP:** true 3D garment reconstruction, generative video try-on, real payments/fulfilment, live weather, real merchant booking, production price-market feeds.

---

# 2. Story-driven demo script (8 minutes)

**Golden thread — four beats:** *It learns you → It explains itself → It lets you try → It closes the loop.*

## 2.1 Setup

- One laptop, two windows side by side: **Window 1 (Chrome, normal) = Person A (Chloe)**; **Window 2 (Incognito) = Person B (Marco)**.
- A is brand-new (no onboarding yet). **B is pre-seeded** with onboarding + deeper survey + a little behaviour so the contrast is instant; its profile answers are visible if asked.
- Local services on: web `:3000`, CatVTON `:8003`, Prophet `:8002`, CLIP `:8001`, Ollama `:11434`. No internet required except the optional reset-email moment.
- Warm up the local LLM once before the demo; keep other GPU apps closed.

## 2.2 Pre-demo checklist (5 minutes)

- [ ] Health: `:3000` ok, try-on online, agent LLM available
- [ ] Social and notification state clean (feed/messages/notifications empty)
- [ ] A logged out with an empty onboarding; B pre-seeded and logged in
- [ ] `person-01.jpg` (or Chloe's saved photo) ready for try-on
- [ ] Fallback screenshots in one folder in case a live step fails
- [ ] Timer visible; 8-minute target; decide a hard stop

## 2.3 The script

| Time | On screen | Do / say | Proof point | If it fails |
|---|---|---|---|---|
| 0:00–0:35 | Landing page | "This is SmartMall: a Hong Kong fashion store that learns your style, explains its picks, lets you try on, and connects to a store." Point to the first-visit questionnaire banner. | 107 items, bilingual UI | — |
| 0:35–1:20 | `#/welcome` — Person A onboarding | Answer as Chloe: Minimal / Smart Casual; Navy, Beige, White; avoid Pink, Coral, Red; Work + Weekend; HK$300–1,500; a few "which looks more you?" pairs. Submit. | Answers stored per account; ~10 questions in ~45 s | Submit fails → retry once, then continue with a pre-answered account and show the saved answers |
| 1:20–2:05 | Wheel → "For You" reveal (A) | Spin the wheel: coupon + **Style boost**. Close the wheel → landing "For You" updates. Open the first card's **"Why this?"** panel. | "Because you chose Minimal + Smart Casual + Classic and Navy/Beige → Style 30, Colour 20, Occasion 15." Pink/Coral items hidden. Before: generic order started with p001 pink dress; after: navy shirt, cream coat, loafers… | Wheel unavailable → show the server reward card + refreshed ranking; explain the wheel is optional |
| 2:05–2:40 | `#/login` → `#/account` | Register/login A; tick consent; set "easy to walk in" + regular fit in the deeper survey. Show consent wording and private-account toggle. | Password policy, remember me, consent record | Login issue → use the prepared account; the auth tests are on the honesty slide |
| 2:40–3:15 | Window 2 (B) + Window 1 | Show who Marco is (Street/Sporty; Black/Grey/Navy; Weekend/Outdoor; HK$150–800). Compare the two "For You" rails side by side. | A: navy shirt, cream coat, loafers, blue sweater, black dress. B: grey hoodie, blue hoodie, grey tee, grey shorts, black jeans. Zero overlap in style; both traceable to answers | B window logged out → log in from the card; if short on time, show B's pre-captured snapshot |
| 3:15–4:05 | `#/tryon` | A picks the cream coat (p069). Use saved photo / sample person. Run try-on (~20 s) → before/after. Read the privacy notice; press Delete photo to show control. | Real CatVTON on RTX 4070; AI-generated label; photo never stored server-side | Try-on offline → overlay preview fallback; say "it degrades gracefully — here is the fallback"; show the saved real result |
| 4:05–4:30 | `#/tryon` 3D (stretch) | If the 3D turntable is ready: drag to rotate, show three presets. If not: say "3D is our stretch goal — here is the blueprint" and move on. | Live rotation > 30 fps; label "AI-generated 3D preview" | Not ready → future-blueprint slide; no fake |
| 4:30–5:00 | PDP p031 / `#/forecast` | Open the ski jacket (or cream coat): price trend + "buy now / wait" advisory. Point to the "demo history, not live market" label. | Forecast + advisory; MAPE 0.34% on demo history; cross-platform price agent | Service down → linear-trend fallback; show the honest label |
| 5:00–5:30 | `#/closet` | Wardrobe: owned items, saved items, **try-on history (nice-to-have)** (just created), style profile. "Try anytime" from the saved photo. | Wardrobe gaps → recommendations; Aesrec uses wardrobe | History not yet built → show saved items + style profile; skip the history line |
| 5:30–6:00 | Floating 💬 widget | Ask "有冇適合返工嘅外套？" → results with reason. Follow up: "第二件有咩碼？" → it rewrites the reference and answers from the catalogue. | Multi-turn follow-up; answers quote tools only; LLM off → rules fallback | LLM slow → answer arrives via rules; say so |
| 6:00–6:35 | `#/agent` friend feedback | Send Chloe's outfit for Marco's opinion — show the **draft** and recipients first; confirm; Marco's window gets the live notification; he replies; Chloe gets notified. | Nothing sent before confirmation; 24 h link; SSE < 1 s | Share unavailable → show notifications centre + price reminder instead |
| 6:35–7:05 | `#/stores` + shopping bag | Pick a store with the item in stock; "Reserve a visit" **(nice-to-have)** → choose slot → confirmation code. | Store stock, pickup guidance, demo reservation | Booking not built → show locator + stock and say booking is next sprint |
| 7:05–7:25 | Transfer to closing slide | Recap: "It learned you, explained why, let you try, closed the loop." | — | — |
| 7:25–8:00 | Closing slide | What is live vs roadmap; honesty line: A/B has **0 real participants** so far; 3D/real-time are stretch/future; thank you + questions. | — | — |

## 2.4 Where the questionnaire impact is visible

1. **After A's onboarding + wheel** — the default catalogue order (p001 pink dress first) is replaced by A's "For You" rail; the "Why this?" panel names the exact answers; avoided colours disappear.
2. **After A's deeper survey** — at least two positions change (e.g., outerwear/comfort rise when "easy to walk in" and "Work" are added); a small "updated because you said…" note.
3. **Side-by-side A vs B** — two different top-5 sets, each with its own reason chips; the visible proof that recommendations come from data (not random).
4. **On a product page** — "Match 83 · because you chose Minimal and Navy" on the card/drawer.
5. **In the wardrobe / Aesrec** — preferred colours and avoided colours visibly change the score and the alternatives.

## 2.5 Fallback narration (one line each)

| Failure | Say this | Show |
|---|---|---|
| Onboarding submit | "Personalisation is saved per account; if the write fails, the answers stay on screen and we retry — here's the stored profile." | Retry / saved answers panel |
| Wheel | "The wheel is a reward layer on top; the ranking below does not depend on it." | Server reward card + For You |
| VTON offline | "CatVTON is a local service; when it is down the page falls back to a colour overlay rather than pretending. Here is a real result from earlier." | Overlay + saved real frame |
| LLM down | "The LLM only routes intent; when it is off, a rules fallback answers — it will not invent numbers." | Chat reply with `rules` tag |
| Price forecast down | "The forecaster falls back to a simple trend line." | Forecast page fallback |
| Friend notification | "Notifications are server-sent events; if the socket dropped, the badge catches up on refresh." | Refresh, then bell |
| Store booking | "This is a demo reservation record — the merchant system is future work." | Confirmation code with demo label |

## 2.6 5-minute cut

Onboarding A → wheel + For You reveal (2:00) → Person B contrast (0:45) → VTON (0:45) → chatbot follow-up (0:30) → friend feedback live notification (0:40) → store + close (0:40).

---

# 3. Feature specification

**Status summary**

| # | Feature | Status (16 Dec) | Demo role |
|---|---|---|---|
| 1 | First-visit questionnaire | ✅ built; ✏️ connect to ranking | Core proof |
| 2 | Login + personal info + photo | ✅ built; ✏️ consent centre | Trust + "try anytime" |
| 3 | Post-login deeper survey | ⚠️ spread across 3 screens → ✏️ unify | Refines ranking |
| 4 | Recommendation engine + "why" | ⚠️ partial (assistant only) → ✏️ SPS + For You + why | Core proof |
| 5 | Coupon / style wheel | ✅ coupon wheel → ✏️ after onboarding + style boost | Engagement |
| 6 | VTON photo try-on | ✅ built | Wow moment |
| 7 | 3D model VTON (turntable) | ✏️ ➜ 🅿️ stretch | Bonus wow |
| 8 | Real-time camera VTON | 🔭 future blueprint | Vision |
| 9 | Price prediction | ✅ built | Utility |
| 10 | Wardrobe | ⚠️ no try-on history → ✏️ | Continuity |
| 11 | Messages / notifications | ✅ built; ✏️ reminder triggers | Live proof |
| 12 | AI chatbot | ✅ built | AI proof |
| 13 | Store locator / booking | ✅ locator → ✏️ reserve a visit | Closes loop |
| 14 | Friends function | ✅ already built | Consent story |

---

### 3.1 First-visit questionnaire

- **Status:** ✅ 10 questions (`#/welcome`), per account: categories, styles, colours, avoid-colours, occasions, materials, budget, three pairwise "which looks more you?" choices. Gap: results do not yet drive Home/Shop ranking or show an explanation.
- **User story:** As a first-time visitor, I want a two-minute questionnaire so the store reflects my style instead of showing generic best-sellers.
- **UI behaviour:** Home banner "First time here? 2 minutes → personalised picks"; progress indicator; "skip" allowed; on submit → wheel → landing "For You" with explanation chips.
- **Data captured:** styles, colours, avoidColours, occasions, materials, budget {min,max}, pairwise winners, categories; stored per account.
- **Personalisation effect:** sets style (30), colour (20), occasion (15), budget (10) in the SPS; pairwise answers become `preferenceBoost`; avoided colours are filtered out.
- **Demo evidence:** A vs B top-5; "Because you chose…" panel; hidden avoid list.
- **Acceptance criteria:**
  - Saved per account; `GET /api/onboarding` returns the same object after reload.
  - After A and B answer, ≥3 of the top 5 differ between them, and ≥3 of each top 5 match that persona's chosen styles.
  - Every recommended card shows ≥1 reason; avoided colours never appear in "For You".
  - Completable in ≤2 minutes, skip works, no data is required beyond the answers.

### 3.2 Login + personal info + optional photo

- **Status:** ✅ register/login (scrypt + salt, per-account partitions), 30-day remember me, email reset code (SMTP), profile edit (name, avatar, bio, private toggle), logout-all devices, photo stored in browser (720 px, not server). ✏️ Add explicit PDPO consent checkboxes + a "My data / reset personalisation" panel.
- **User story:** As a shopper, I want an account to keep my preferences, wardrobe and photo across visits.
- **UI behaviour:** Login/register with live password hints; "Forgot password?" → 6-digit email code; account page; optional photo on try-on with a plain-language privacy notice and delete.
- **Data captured:** email, password hash, name, consent flags (personalisation, photo, friend sharing), photo (localStorage only), sessions.
- **Personalisation effect:** identity scopes onboarding, survey, behaviour, wishlist and social; saved photo enables one-tap "try anytime"; private account hides the profile from the directory.
- **Demo evidence:** weak password refused; reset email arrives; photo stays after reload; delete clears it.
- **Acceptance criteria:**
  - Weak / common passwords refused; remember-me lasts 30 days; reset revokes all sessions.
  - Photo is not sent anywhere except the local VTON request; deleting clears canvas, storage and result.
  - Consent text visible before photo upload; user can see and reset their personalisation data.

### 3.3 Post-login deeper survey

- **Status:** ⚠️ three overlapping pieces exist (welcome onboarding; `#/survey` preference survey + wheel; `#/agent` 13-question style bank). ✏️ Unify into one "style profile" step after first login.
- **User story:** As a returning shopper, I want deeper questions about fit, comfort, coverage, occasions and trend so recommendations stop guessing.
- **UI behaviour:** 6–8 questions, ≤3 at a time, skip allowed, progress saved; "which looks more you?" image pairs; a "Why we ask" line; end with "Your profile updated → view picks".
- **Data captured:** fit preference, coverage/modesty, comfort needs, home climate, trend interest, budget mode, occasion mix, brand affinity, photo/feedback consent; per account.
- **Personalisation effect:** refines colour/style weights; adds comfort and budget terms; feeds Aesrec; adjusts "avoid" and trend handling.
- **Demo evidence:** ranking before vs after deeper survey (≥2 position changes); explanation string updated.
- **Acceptance criteria:**
  - Answers persist per account; completing the survey changes the top 5 (≥2 positions) or adds ≥1 new item to the top 5.
  - Skippable; completable in ≤90 s; visible "updated because…" evidence.

### 3.4 Recommendation engine + "why this" explanation

- **Status:** ⚠️ partial. Assistant/agent ranking already multiplies `preferenceBoost` (pairwise survey) × `subcategoryAffinity` (onboarding) × `attentionBoost` (clicks, ±20%). Home/Shop "Featured" is not personalised; no explanation panel; global demo handles some signals.
- **User story:** As a shopper, I want picks that reflect my answers and behaviour, with a clear reason I can trust.
- **UI behaviour:** "For You" rail on Home; default "For You" sort in Shop; match badge on cards; "Why this?" drawer; "Show what changed" before/after; "Not for me" feedback; "Reset personalisation".
- **Data captured:** per-account preference profile; behaviour events (view, search, save — last 14 days); wheel boost; survey adjustments.
- **Personalisation effect:** SPS (§4): style 30, colour 20, occasion 15, budget 10, wardrobe fit 10, behaviour 15; avoid colours filtered; owned items excluded.
- **Demo evidence:** side-by-side A/B; explanation panel; default vs personalised ordering; hidden avoid colours.
- **Acceptance criteria:**
  - Deterministic: same profile + behaviour → same order.
  - Given persona answers, top 5 has ≥3 style matches; avoided colours absent; every card has a reason string.
  - "Why" panel names the chosen answers and the weight contributed; cold-start shows Popular with a CTA (no fake personalisation).
  - "Not for me" changes the next ranking; reset restores cold-start.

### 3.5 Coupon / style wheel

- **Status:** ✅ survey preference questions → prize wheel → server-chosen coupon (HK$1–10); biased in the shopper's favour; cost benchmarked (HK$3.92–5.36 per spin; break-even +2.68 pp at HK$200 margin). ✏️ Place it after onboarding and let the wheel also grant a **style boost** that re-ranks picks.
- **User story:** As a shopper, after answering I want a fun reward that also sharpens my results.
- **UI behaviour:** wheel after onboarding; spin; result card: coupon code + "Style boost: +Sporty"; button "See my updated picks".
- **Data captured:** outcome (coupon, style boost), consent to apply boost; coupon stored to apply in cart.
- **Personalisation effect:** chosen segment adds a style (or colour) preference with a visible weight; "after wheel" ranking changes and is explained.
- **Demo evidence:** spin once, show coupon code, apply at cart, show updated ranking and "because the wheel added…".
- **Acceptance criteria:**
  - Outcome chosen server-side (client cannot pick the prize); coupon persists and applies in cart.
  - After a spin, the ranking changes by ≥1 position (or a new item enters top 5) and the reason cites the boost.
  - Can skip/close; cost per spin documented; no dark patterns (odds/cost stated on page).

### 3.6 VTON photo try-on

- **Status:** ✅ CatVTON locally (`:8003`), 17 curated demo garments grouped into 4 categories, 10 sample people, 20 steps (~20 s on RTX 4070), privacy notice, delete-photo, overlay fallback, album (up to 3 frames) in the agent.
- **User story:** As a shopper, I want to see a garment on my own photo before buying.
- **UI behaviour:** upload photo or pick sample; choose garment; "Try on"; progress with elapsed seconds; result with "AI-generated" label; before/after; delete photo; save look.
- **Data captured:** photo (browser-only, compressed), garment id, result image (ephemeral), consent flag; **not stored** server-side.
- **Personalisation effect:** garments suggested from For You / wardrobe; try-on history feeds wardrobe; preferences refine which garments are offered.
- **Demo evidence:** real generation for A; privacy and delete; fallback if offline.
- **Acceptance criteria:**
  - Result in < 30 s on the target GPU; labelled AI-generated; photo/result deleted on request and never persisted.
  - If the service is offline: overlay fallback or an honest "service unavailable" — never a fabricated result.
  - Minor / guardian-consent gate for try-on media; no body/skin/face alteration.

### 3.7 3D model VTON (turntable preview)

- **Status:** ✏️ ➜ 🅿️ stretch. Scheduled **last** (after core and the wheel/personas). Scope: 3D turntable preview, not true 3D garment reconstruction.
- **User story:** As a shopper, I want to see the look from more than one angle so I can judge the silhouette.
- **UI behaviour:** "3D preview" button on the try-on result; drag to rotate ±40°; three presets (front, 3/4, side); optional auto-rotate; clear label "AI-generated 3D preview"; fall back to the 2D image.
- **Data captured:** VTON image (ephemeral), scene/camera settings; no new personal data.
- **Personalisation effect:** same garment/outfit as the try-on; saved look can be shared/wardrobe.
- **Demo evidence:** drag the mannequin; show presets; compare with 2D.
- **Acceptance criteria:**
  - Loads < 2 s after VTON; drag ≥ 30 fps on the laptop; 3 presets; no misleading "true 3D" claim.
  - Graceful fallback to 2D; cut-line: not working by **2 Jan** → PPT blueprint only.

### 3.8 Real-time camera motion detection VTON (digital twin)

- **Status:** 🔭 future blueprint; optional live only if 3D and everything else are done.
- **Concept:** webcam captures the user turning left/right; a lightweight in-browser signal (e.g., MediaPipe face/pose landmarks or optical flow) drives the 3D turntable to follow; camera frames stay on device; explicit consent and a visible "camera on" indicator; labelled "digital twin preview — not a real try-on video".
- **User story:** As a shopper, I want the 3D preview to follow me as I turn, so the preview feels like a mirror.
- **Data captured:** none uploaded; optional local session flag; consent record.
- **Personalisation effect:** same as 3D preview; no new personal data.
- **Demo evidence (if built):** turn head/shoulders → mannequin turns; "Stop camera"; latency readout.
- **Acceptance criteria:**
  - Camera consent prompt first; no frames uploaded (check network tab); stop immediately; works offline.
  - Latency ≤ 300 ms; graceful fallback to mouse-drag turntable; honest claim ("preview, not video").
  - If not built: PPT slide with architecture, tradeoffs and a mock/recorded demo — clearly labelled future.

### 3.9 Price prediction

- **Status:** ✅ Prophet service (`:8002`), 800-day synthetic history per product, forecast page + PDP advisory ("buy now / wait"), cross-platform price agent (simulated), MAPE 0.34% on the demo series.
- **User story:** As a shopper, I want to know whether to buy now or wait for a better price.
- **UI behaviour:** PDP price chart with prediction band; advisory sentence; "based on demo history — not live market data"; cross-platform comparison labelled as simulated.
- **Data captured:** product price series (synthetic), forecast, advisory; no personal data.
- **Personalisation effect:** advisory shown for viewed/saved items; reminder when a saved item is predicted to drop.
- **Demo evidence:** open p031; show chart, advisory, honesty label, benchmark.
- **Acceptance criteria:**
  - Chart + advisory for every item (40 Prophet demo series; trend fallback for the rest); synthetic source stated wherever shown; no certainty/live-price claims.
  - Response < 2 s or a stated fallback line; forecast-offline falls back to trend line.

### 3.10 Wardrobe

- **Status:** ⚠️ wardrobe (6 demo items), memory/style profile, wishlist, Aesrec use wardrobe; try-on history and saved looks are missing; wardrobe is currently a shared demo profile.
- **User story:** As a shopper, I want to see what I own, what I saved, what I tried, and my style profile.
- **UI behaviour:** `#/closet`: wardrobe grid, saved items, try-on history (last 5), style profile card, "complete the look" suggestions; "add to wardrobe" from try-on/PDP.
- **Data captured:** owned items, saved items, try-on history (garment, time; thumbnail local), Aesrec history; per account for personas.
- **Personalisation effect:** wardrobe-fit term (gaps), duplicate avoidance, Aesrec alternatives and outfit building.
- **Demo evidence:** history entry from the VTON just done; style profile; gap suggestion.
- **Acceptance criteria:**
  - Saved items and try-on history persist per account; history can be cleared.
  - Owned items excluded from "For you"; "complete the look" only uses real wardrobe data.
  - No body measurements are exposed to the agent; wardrobe is editable.

### 3.11 Messages / notifications

- **Status:** ✅ notification centre, live SSE badges/toasts, DMs, group chats, friend-feedback requests, price/feedback notifications; ✏️ add proactive reminders (price drop on saved item, "still in stock") and a per-account opt-out.
- **User story:** As a shopper, I want timely, relevant updates (friend feedback, price drop) without leaving the site.
- **UI behaviour:** bell with unread count; list with mark-all-read; toast; DMs and groups; notifications link to the relevant page; trigger-based demo reminders.
- **Data captured:** per-account notifications, read state, opt-out flag.
- **Personalisation effect:** triggered by saved items, price forecast, friend feedback; can prioritise categories the user follows.
- **Demo evidence:** friend-feedback request arrives in <1 s; reply notifies the owner; price reminder example.
- **Acceptance criteria:**
  - SSE delivers <2 s; unread count correct; mark-all-read works; opt-out respected.
  - Nothing is sent to friends without confirmation; every notification links to a working page.

### 3.12 AI chatbot

- **Status:** ✅ `#/assistant` (grounded Q&A, bundles, multi-turn follow-ups), floating widget on every page, `#/agent` (Aesrec 100-point scoring, travel plan, style survey, friend feedback, try-on album, external capsule). Local Ollama routes intent; rules fallback; tools supply all numbers.
- **User story:** As a shopper, I want to ask style, size and product questions in natural language and get answers I can trust.
- **UI behaviour:** floating 💬; quick chips; follow-up references ("第二件有咩碼"); reasons/alternatives; "only quotes what it looked up"; tool-call trace.
- **Data captured:** query, last 8 turns (follow-up only), resolved product ids; no training on user data.
- **Personalisation effect:** uses profile + wardrobe + Aesrec; answers include why; follow-ups resolve previous references.
- **Demo evidence:** "有冇適合返工嘅外套？" → follow-up "第二件有咩碼？"; Aesrec score with breakdown.
- **Acceptance criteria:**
  - No invented price/stock/size; all figures traceable to tools; follow-ups resolve correctly.
  - LLM off → rules still answer and the response marks it; typical reply <5 s on the local model.

### 3.13 Store locator / booking

- **Status:** ✅ locator with HK stores, per-store stock, pickup guidance, map link; ✏️ "Reserve a visit" (choose store + slot → demo booking record with code), clearly labelled demo.
- **User story:** As a shopper, I want to know if my size is in a nearby store and reserve a time to visit.
- **UI behaviour:** `#/stores` map/list; filter district; check stock for the selected item; "Reserve visit" → store/date/slot → confirmation code; reminder notification; cancel.
- **Data captured:** store list and stock (rule-generated demo data), reservation record (store, slot, item, user, code, status).
- **Personalisation effect:** store choice can default to the user's district; reserved items appear in wardrobe/wishlist.
- **Demo evidence:** from the cream coat → store with stock → reserve → code; notification reminder.
- **Acceptance criteria:**
  - Stock shown per store; pickup guidance visible; booking creates a record with a code and can be cancelled.
  - Demo nature stated; no live merchant/live inventory claim.

### 3.14 Friends function

- **Status:** ✅ built (15 Dec): friend-feedback draft → explicit confirmation → 24 h expiring link → friends reply without an account; feed posts/polls; DMs; groups; real-time notifications. Future: friend graph, group voting analytics, friend style overlap.
- **User story:** As a shopper, I want quick opinions from friends or a group before deciding.
- **UI behaviour:** feed post/poll; "Ask a friend" draft showing recipients, message and image reference; confirm to send; share page; DMs/groups; notifications.
- **Data captured:** draft message/recipients, image (canvas re-encode, no EXIF), link expiry, feedback; explicit consent.
- **Personalisation effect:** feedback feeds purchase confidence; optional Aesrec summary shared; no automatic sending.
- **Demo evidence:** draft → nothing sent before confirmation (B's bell empty) → confirm → B receives live → B replies → A notified.
- **Acceptance criteria:**
  - Never auto-sent; recipients explicitly confirmed; link expires in 24 h; no EXIF; friend can reply without an account.
  - Private profile hidden from directory/feed; minor + guardian gate on try-on media; consent recorded.

---

# 4. Personalisation logic

## 4.1 What is already live (honest baseline)

| Signal | Stored | Used in | Per account? |
|---|---|---|---|
| Onboarding answers (styles, colours, avoid, occasions, materials, budget, pairs, categories) | `user-state.json` | `subcategoryAffinity` in assistant/agent ranking | ✅ yes |
| Pairwise survey answers | `preferences.json` | `preferenceBoost` | ⚠️ shared demo store |
| Click attention (views/searches/saves) | analytics DB (demo tenant) | `attentionBoost` (≤ +20%) | ⚠️ global demo |
| Profile (wardrobe, sizes, style preferences, avoid colours) | `profile.json` | Aesrec, try-on, assistant | ⚠️ shared demo |
| Search history | `user-state.json` | memory page, insights | ✅ yes |
| A/B arm | experiment store | experiment comparison | ✅ yes |
| Wheel coupon | coupon store | cart | per session |

**Gap for the two-persona demo:** onboarding is per account, but survey preferences, click attention and the profile are shared demo data. **Build item:** a per-account preference profile (style, colours, avoid, occasions, budget, wardrobe for the two personas) and a per-account behaviour log; SPS reads the account profile first, then the demo default.

## 4.2 SmartMall Personalisation Score (SPS) — 100 points

A simple, explainable additive rule. It uses only fields that already exist on each product (style tags, colour, occasion tags, price) plus the account's own answers, wardrobe and recent behaviour.

| Component | Weight | Rule | Example reason shown to user |
|---|---|---|---|
| **Style match** | 30 | 30 × (product style tags that match the user's chosen styles ÷ number of product style tags) | "You chose Minimal + Classic → Style 30/30" |
| **Colour match** | 20 | Liked colour exact = 20; same colour family = 12; neutral (black/white/grey/beige/cream) = 8; else 0. **Avoided colours are filtered out** (not shown in For You) | "Navy is on your palette → Colour 20/20" |
| **Occasion** | 15 | 15 if the product's occasion tags overlap the user's chosen occasions (alias groups: Work=Office/Business/Interview/Formal; Weekend=Casual/Weekend; Dinner=Dinner/Date/Party; Outdoor=Outdoor/Hiking/Travel/Vacation/Ski; Gym=Gym); else 0 | "For Work and Dinner → Occasion 15/15" |
| **Budget** | 10 | 10 if the HKD price is inside the chosen range; 5 if within ±15%; else 0 | "Inside your HK$300–1,500 → Budget 10/10" |
| **Wardrobe fit** | 10 | 10 if the user owns nothing in that subcategory; 5 if they own one; 0 if they own two or more; **owned items are excluded** | "You own no sweater → Wardrobe 10/10" |
| **Behaviour** | 15 | 15 × min(1, attention points ÷ 6); view = 1, search = 2, save = 3 (last 14 days, per account) | "You viewed this twice and saved it → Behaviour 13/15" |

**Total = SPS 0–100 = sum of six components.** Sort by SPS descending; tie-break by rating; then show the top items in "For You" / the default Shop sort.

**Guardrails and defaults**

- Avoided colours are a **hard filter** for "For You" (still findable via search).
- Budget over +15% is down-ranked; far over budget is hidden from "For You".
- Owned items are excluded from "For You" (they stay in wardrobe).
- Cold start (no answers, no behaviour): show a "Popular in Hong Kong" list (rating-weighted) with a clear prompt to answer 10 questions — **no fake personalisation**.
- Behaviour is capped and decays, so one click cannot take over the list; the cap is the same ±20% idea already in the assistant.
- "Not for me" feedback lowers that subcategory's weight for the next ranking; "Reset personalisation" clears it.
- Only consented data is used; no body measurements are ever inferred for ranking.

## 4.3 Worked example — Person A vs Person B

Catalogue default order before any answers (what everyone sees): **p001** pink wrap dress, **p002** emerald slip dress, **p003** coral maxi dress, **p004** off-white linen shirt, **p005** sky-blue Oxford shirt.

### Person A — Chloe (Minimal · Smart Casual · Classic; Navy/Beige/White/Grey; avoid Pink/Coral/Red; Work/Weekend/Dinner; HK$300–1,500; wardrobe: p005, p010, p014, p008, p074; behaviour: searched "trench coat", "work shirt", viewed p069 ×2, p073 ×1, p009 ×1, saved p069)

| Rank | Product | Price (HKD) | Style /30 | Colour /20 | Occasion /15 | Budget /10 | Wardrobe /10 | Behaviour /15 | **SPS** |
|---|---|---|---|---|---|---|---|---|---|
| 1 | p073 海軍藍襯衫 Navy shirt | 616 | 30 | 20 | 15 | 10 | 5 | 3 | **83** |
| 2 | p069 奶油色外套 Cream coat | 1,474 | 30 | 8 | 15 | 10 | 5 | 13 | **81** |
| 3 | p013 真皮樂福鞋 Leather loafers | 1,030 | 30 | 8 | 15 | 10 | 5 | 0 | **68** |
| 4 | p071 藍色毛衣 Blue sweater | 694 | 15 | 12 | 15 | 10 | 10 | 0 | **62** |
| 5 | p065 黑色連身裙 Black dress | 928 | 15 | 8 | 15 | 10 | 10 | 0 | **58** |

Hidden by avoidance: p001 (Blush Pink), p003 (Coral), p023 (Burgundy), p025 (Crimson) — 4 items.

### Person B — Marco (Street · Sporty · Casual; Black/Navy/Grey/Olive; avoid Beige/Cream/Pink; Weekend/Outdoor; HK$150–800; wardrobe: p056, p057, p014, p039, p059; behaviour: searched "hoodie", "track pants", viewed p063 ×2, p064 ×2, p039 ×1, saved p064)

| Rank | Product | Price (HKD) | Style /30 | Colour /20 | Occasion /15 | Budget /10 | Wardrobe /10 | Behaviour /15 | **SPS** |
|---|---|---|---|---|---|---|---|---|---|
| 1 | p064 藍色衛衣 Blue hoodie | 460 | 30 | 12 | 15 | 10 | 10 | 13 | **90** |
| 1 | p063 灰色衛衣 Grey hoodie | 460 | 30 | 20 | 15 | 10 | 10 | 5 | **90** |
| 3 | p055 灰色T裇 Grey tee | 226 | 30 | 20 | 15 | 10 | 5 | 0 | **80** |
| 3 | p060 灰色短褲 Grey shorts | 304 | 30 | 20 | 15 | 10 | 5 | 0 | **80** |
| 5 | p058 黑色牛仔褲 Black jeans | 616 | 15 | 20 | 15 | 10 | 5 | 0 | **65** |

Hidden by avoidance: p001 (Blush Pink), p008 (Cream), p010 (Beige), p012 (Sand), p017 (Tan), p019 (Camel), p024 (Cream), p069 (Cream) — 8 items.

**Reading the two tables:** the top-5 sets share **zero** items; the same catalogue produces "navy shirt / cream coat / loafers" for one shopper and "hoodies / grey tee / grey shorts" for the other. Every point is traceable to an answer, a wardrobe fact or a behaviour event.

**Before vs after (one line for the slide):**

| | Default order (no answers) | Person A | Person B |
|---|---|---|---|
| Top 5 | p001, p002, p003, p004, p005 | p073, p069, p013, p071, p065 | p064, p063, p055, p060, p058 |
| Style match in top 5 | ~0–1 | 5/5 (Minimal/Smart Casual/Classic) | 5/5 (Street/Sporty/Casual) |
| Avoided items visible | 4 | 0 | 0 |

> Illustrative scores from the rule above, computed on the 57-item catalogue before the 16 Dec expansion to 107 clothes & trousers; the SPS implementation will re-rank the full catalogue and the final numbers will be captured in tests.

## 4.4 "Why this recommendation" — what the shopper sees

**On each card:** a small match badge ("88 match") and one reason chip ("Navy · your palette").

**"Why this?" drawer (shown in the demo):**

> **87 match for you**
> **Because you chose:**
> - **Minimal + Smart Casual + Classic** → style 30 / 30
> - **Navy Blue** is on your palette → colour 20 / 20
> - **Work** is one of your occasions → occasion 15 / 15
> - **HK$616 fits your HK$300–1,500 budget** → budget 10 / 10
> - **You do not own a shirt in this cut** → wardrobe 5 / 10
> - **You viewed this once** → behaviour 3 / 15
>
> We did **not** show 4 items because you asked to avoid Pink, Coral and Red.
> [Not for me] · [Reset personalisation]

**Copy examples (HK English + Traditional Chinese):**

| Context | English | 繁體中文 |
|---|---|---|
| Card chip | "Navy · your palette" | 「海軍藍 · 你嘅色系」 |
| Drawer heading | "Why this recommendation?" | 「點解推薦呢件？」 |
| Reason | "Because you chose Minimal and Navy." | 「因為你揀咗 Minimal 同海軍藍。」 |
| Avoid note | "Hidden: 4 items in colours you avoid." | 「已隱藏 4 件你避開嘅顏色。」 |
| Behaviour | "You viewed this twice and saved it." | 「你睇過兩次，仲收藏咗。」 |
| Cold start | "Answer 10 questions to personalise this list." | 「答 10 題，呢個列表會為你排序。」 |
| Reset | "Reset my personalisation" | 「重設個人化」 |

**Why this makes the questionnaire impact obvious:** the panel quotes the **literal answers** (not a vague "we think you'll like it"), shows the **points contributed**, and states what was **excluded** — so an evaluator can verify the link between data and output. It is also honest about limits: with no answers there is no personalised claim.

## 4.5 Evidence, honesty and measurement

- **A/B framework exists** (control vs personalised vs personalised + explanation arms); it has **0 real participants** today. Demo statement: "The framework and the explainability are live; the behavioural effect is what we still need to measure — 15–25 participants, 30 views per arm."
- **Offline evidence for this week:** deterministic ranking tests; A vs B top-5 difference; avoided-colour absence; explanation content; the persona tables above. These prove the *mechanism*, not user lift.
- **Recruiting plan:** 15–25 classmates on personal devices (LAN/hotspot), consent + 10-question onboarding + 30 product views; measure click-through, save rate and time-to-first-click.
- **Privacy:** preferences only; no sensitive inferences; PDPO — consent for personal data/photo, purpose statement, view/reset/delete, local photo processing.

## 4.6 Gap list to build (after this plan is approved)

1. **Per-account preference profile** — personas' styles, colours, avoid, occasions, budget, wardrobe, behaviour.
2. **SPS module + tests** (`lib/recommend.js` or similar) — deterministic, explainable, avoid filter, cold start.
3. **Home "For You" rail + Shop default sort "For You"** — replacing the default order; with match badge and "Why this?" drawer.
4. **Explanation strings + "show what changed"** — copy in EN + zh-HK; "Not for me" and reset.
5. **Wheel integration** — after onboarding; style boost; "see updated picks"; server-chosen outcome.
6. **Two seeded personas + a profile-answer screen** — for the demo (A fresh, B pre-seeded).
7. **Try-on history + saved looks** in wardrobe; price reminder trigger.
8. **PDPO consent centre** — consent flags and view/reset personalisation.
9. **(Stretch) 3D turntable preview** — build after core; go/no-go on 2 Jan.
10. **(Future) real-time camera → 3D** — blueprint + optional prototype only if all above are done.

---

# Next

**Status (16 Dec):** MVP scope, 3D build order, nice-to-have fallbacks, dates and the 107-item catalogue are confirmed; Set A and Set B UI concepts have been presented.

**Two choices before the build:**

1. **Which UI direction?** Keep Set A (existing dark purple) or choose one of Set B — **06 Ivory Editorial**, **07 Acid Grid**, **08 Deep Lagoon**, **09 Blush Atelier**, **10 Midnight Gold** — or mix them (e.g., palette from one, layout from another). The chosen direction can be applied across all screens.
2. **Go-ahead for Sections 5–9:** 5 Technical architecture · 6 MVP backlog & roadmap · 7 Presentation deck outline · 8 Risk & tradeoff matrix · 9 Coding-agent prompts.

No production code has been written for the plan itself; the 107-item catalogue is live (commit `d997339`).

---

# Appendix A — MVP scope in plain language

> Written to answer: *“I don’t understand — what exactly is in the MVP?”* Each item below is a **small feature we would build between 16 Dec and 5 Jan**, on top of what already exists. “Days” are rough solo-developer estimates for the backlog in Section 6.

| # | MVP item | What it means in one sentence | What exists today | What we would build | Why it matters for the demo | Rough effort | If we cut it |
|---|---|---|---|---|---|---|---|
| 1 | **SPS + For You + explanation** | A simple 100-point rule that ranks the catalogue for each shopper, shown on Home/Shop with a “because you chose…” panel. | Onboarding answers and pairwise survey answers are saved; a ranking nudge already runs inside the assistant/agent; Home/Shop default order is not personalised. | A small scorer module (style 30, colour 20, occasion 15, budget 10, wardrobe 10, behaviour 15); “For You” rail + Shop default sort; match badges; “Why this?” drawer; filter out avoided colours; cold start = Popular. | **This is the proof that answers change recommendations.** Without it the demo shows a questionnaire but nothing visibly changes. | 2–3 days · medium risk | Don’t cut. If time is short, ship Home rail + drawer only, skip the “show what changed” toggle. |
| 2 | **Wheel after onboarding** | After the 10 answers, spin the existing prize wheel; it gives a coupon **and** a style boost that visibly refreshes the picks. | A preference survey + server-chosen prize wheel (HK$1–10 coupon), already costed and benchmarked; survey lives on a separate page. | Move the wheel to the end of onboarding; add a wheel-granted style boost (+ e.g. Sporty) to the preference profile; show “updated picks” with rank arrows. | Turns the questionnaire into a rewarding, visible moment; proves preference weighting, not just a coupon. | 1–1.5 days · low risk | Keep the existing wheel as-is and only mention the boost; don’t cut the coupon. |
| 3 | **Two personas** | Two demo accounts — Chloe (minimal, office, navy/beige) and Marco (street, weekend, black/grey) — whose answers give visibly different recommendations. | Accounts already exist; onboarding/search history are per account; wardrobe/survey preferences/attention are shared demo data. | Seed two accounts with different answers, wardrobe, behaviour; add a small per-account preference profile so SPS reads the account first. | Lets us show **side-by-side proof** in one screen: same catalogue, two different lists. | 0.5–1 day · low–medium risk | Don’t cut; without it the demo is generic. Could simulate B by changing A’s answers live if seeding fails. |
| 4 | **Try-on history** | The wardrobe keeps the last looks you tried (garment + time) and lets you reopen them. | Wardrobe, wishlist, memory and Aesrec exist; try-on results are ephemeral and not stored. | Store try-on history entries per account (garment id + time; thumbnails stay local); show last 5 in “Wardrobe”; allow delete. | Makes the journey continuous: “I tried this on” → wardrobe → recommendation / Aesrec. | 0.5 day · low risk · **nice-to-have** | **Drop if time is short, it gets fiddly, or the laptop is struggling;** alternative = show saved items + style profile only. |
| 5 | **Store booking (demo)** | “Reserve a visit” — pick a store and a time slot for the selected item, get a demo booking code and a reminder. | Store locator, per-store stock and pickup guidance exist. | A small reservation form + record (store, slot, item, user, code) + notification; labelled “demo booking — no live merchant system”. | Closes the **online → physical store** loop in the story; otherwise the journey ends at the cart. | 1 day · low–medium risk · **nice-to-have** | **Drop if time is short or difficult;** alternative = locator + stock + pickup guidance with a non-interactive “Reserve a visit” slide. |
| 6 | **3D turntable (stretch)** | Rotate the AI try-on result on a 3D mannequin/card to see front / three-quarter / side. | Photo VTON + curated garments exist; no 3D viewer. | A lightweight turntable (Three.js or CSS 3D) using the VTON image; drag to rotate; 3 presets; labelled “AI-generated 3D preview (stretch)”; 2D fallback. | Bonus “wow”; directly answers the 3D-model VTON requirement on the slides. | 2–4 days · medium–high risk | **Built last (confirmed 16 Dec).** Go/no-go **2 Jan**; if not working — or the machine is struggling — deck shows the blueprint. |

**What is already built and simply needs to be shown (no build cost):** catalogue/PDP/cart/checkout + order status, wishlist, login/register/reset email/private account, photo VTON (CatVTON + 17 demo garments + privacy/delete), price forecast, AI assistant + widget + agent (Aesrec, travel, survey, friend feedback, capsule), social (feed, DM, groups, notifications), friends feedback consent flow, store locator/stock, dashboard, tests (332 Python + 35 Node + 6 SSE + 9 Mail).

**Decision rule for the next three weeks**

1. **Week 1 (17–23 Dec):** items 1 and 2 + start 3 (personalisation is the core of the story).
2. **Week 2 (27 Dec–2 Jan):** finish 3; build the **nice-to-haves 4 and 5 only if** the core is comfortable, the machine is coping and they are straightforward — otherwise use the alternatives above; **go/no-go on 3D on 2 Jan**.
3. **Week 3 (3–5 Jan):** content/demo polish, story rehearsal, reports; **freeze 5 Jan**.
4. **6 Jan:** full rehearsal. **8 Jan:** demo.
5. **If time slips or the laptop struggles:** drop **3D + real-time** first (blueprint slide), then **store booking**, then **try-on history** (both nice-to-have, with alternatives above). Do **not** cut items 1–3. If the machine cannot run the 3D stack comfortably, skip 3D outright — photo VTON, forecast and the agent still carry the demo.

---

# Appendix B — UI concepts

Five static mockups (HTML + PNG) illustrate the new surfaces; they are design proposals, not production code:

| # | Screen | File (in `design/mockups/`) | What it shows |
|---|---|---|---|
| 01 | Home — personalisation at first sight | `01-home.html` / `shots/01-home.png` | Profile card (answers + avoid list), For You rail with match badges and reason chips, and the “Because you chose / What we hid / Before → after” panel. |
| 02 | Shop — “Why this?” drawer | `02-shop-why.html` / `shots/02-shop-why.png` | Profile-applied filters, match badges, and the explainability drawer with the six SPS components and hidden avoids. |
| 03 | Finish & unlock — wheel + refreshed picks | `03-wheel-reveal.html` / `shots/03-wheel-reveal.png` | Last pairwise question, server-chosen style wheel, coupon + style boost, and “just refreshed for you” rank changes. |
| 04 | Product page — decision page | `04-pdp.html` / `shots/04-pdp.png` | Fit/size, “83 match” strip, AI try-on CTA, price forecast with buy/wait advisory (demo label), store stock + reserve, and “style it with your wardrobe”. |
| 05 | Try-on studio | `05-tryon-studio.html` / `shots/05-tryon-studio.png` | Before/after CatVTON result with AI label, privacy controls, delete photo, try-on history, 3D preview (stretch), and the future “live mirror” blueprint. |

**Set B — five colour + layout directions (16 Dec):**

| # | Direction | Palette | Screen / layout | File |
|---|---|---|---|---|
| 06 | **Ivory Editorial** | `#F5EFE4 · #1C1915 · #B84E27 · #6F8264 · #B08A4A` | Home — warm magazine: serif display, ranked editorial list, pull-quote why band, “50 new clothes” strip | `06-ivory-editorial.html` |
| 07 | **Acid Grid** | `#D8FF3E · #0B0B0B · #F5F1E6 · #2E4BFF · #FF5A26` | Shop + Why drawer — neo-brutalist: hard borders, offset shadows, ticker, chunky score bars | `07-acid-grid.html` |
| 08 | **Deep Lagoon** | `#041B24 · #45E8C9 · #A7F6E6 · #F5ECDB · #2E788F` | Product page — dark glass bento: floating pill nav, glass tiles, signal rings, forecast sparkline | `08-deep-lagoon.html` |
| 09 | **Blush Atelier** | `#FBF1EC · #C96F80 · #D9B97E · #3D2236 · #FFF9F5` | Wheel + reveal — soft centred lookbook: arch image pair, rose/champagne wheel, rounded cards | `09-blush-atelier.html` |
| 10 | **Midnight Gold** | `#0A0908 · #D4B06A · #F3ECE0 · #5B1E2B · #13110E` | Try-on studio — cinematic split: full-bleed image stage, serif editorial controls, gold hairlines | `10-midnight-gold.html` |

Set B uses the newly added catalogue items (p101 washed blue jacket, p106 white jeans, p095 green sweater, p076 beige top) and notes 107 items / 50 new. Gallery: `design/mockups/index-b.html`; screenshots on Drive → `FYP/UI Concepts/Set B - 5 colour directions/`.

Design language: Set A keeps the existing SmartMall dark palette (`#070A10` background, `#8B7BFF` brand, `#FF8A66` accent), product photography on light surfaces, pill chips, 16–18 px radii. Set B explores five alternatives (light editorial, neo-brutalist, dark glass, soft rose, midnight gold). All mockups use real catalogue images and the real CatVTON output from the 15 Dec test; figures are illustrative.

---

# Appendix C — confirmed decisions (16 Dec)

- Baseline: existing SmartMall build (107 items since 16 Dec). Demo date 8 Jan; build freeze 5 Jan; rehearsal 6 Jan.
- **MVP scope confirmed (16 Dec):** items 1–3 are core; **try-on history** and **store booking** are nice-to-have — drop if time is short, implementation is fiddly, or the laptop is not powerful enough, using the alternatives in Appendix A; **3D turntable built last**; real-time camera → 3D stays a future blueprint.
- **UI (16 Dec):** Set A dark purple + Set B five colour/layout directions presented; final direction to be chosen (can mix palette and layout).
- 3D: build the turntable **at the very end**; go/no-go 2 Jan. Camera-driven rotation only if the turntable is easy; otherwise blueprint.
- Personas: Chloe (A) and Marco (B), seeded for the demo — plan only until approved.
- Wheel: real coupon + style boost after onboarding.
- Demo setup: one laptop, two browser windows.
- Language: English plan/slides; UI copy remains bilingual (HK English + Traditional Chinese).
- Delivery: reply + Google Drive Word document (plus this file in the repo).
- Catalogue: expanded 16 Dec from 57 to 107 items (+50 clothes & trousers, p075–p124; Apparel 84 across 12 subcategories; 34 subcategories total). Added to the sizeable set: Top, Tshirt, Sweatshirt, Jeans, Shorts, Leggings, Track Pants. The CLIP visual index was rebuilt (105 photos indexed).
