# SmartMall — FYP Product Plan (Sections 1–9)

**Status:** Full plan **v2.2** — Sections 1–9 complete; **dark-mode option added + modules A–D, F, H built** (16 Dec, evening); two presenters / ~20 min incl. Q&A
**Date:** 16 Dec 2026 (v2.2) · **Demo target:** 8 Jan 2027 · **Build freeze:** 5 Jan · **Rehearsal:** 6 Jan · **UI direction:** 07 Acid Grid + pixel accents, **light default + dark-mode toggle** (selected 16 Dec) · **Presentation:** two presenters, ~20 min incl. Q&A
**Baseline:** the existing SmartMall build (**107 products** from 16 Dec — the original 57 plus 50 clothes & trousers, p075–p124; local CatVTON, price forecast, assistant/agent, social, accounts)
**Language:** English (UI copy examples in HK English + Traditional Chinese)

**Contents:** 1 Product Summary · 2 Demo Script · 3 Feature Specification · 4 Personalisation Logic · 5 Technical Architecture · 6 MVP Backlog & Roadmap · 7 Presentation Deck Outline · 8 Risk & Tradeoff Matrix · 9 Coding-Agent Prompts · Appendix A MVP in plain language · Appendix B UI concepts · Appendix C Confirmed decisions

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
| UI direction | **07 Acid Grid + pixel accents** — selected 16 Dec (neo-brutalist grid; pixel stars, checker rules, chunky ticker); applied via a reversible theme layer (`acid.css`), light default |
| Dark mode | **Added 16 Dec (user request):** header `DARK`/`LIGHT` toggle; persisted in `localStorage('smartmall-theme')`; dark tokens under `html[data-theme="dark"]`; light stays the default; `?theme=dark` previews without saving |
| Build status (16 Dec, evening) | **Built & verified:** Acid Grid + dark mode · SPS (`lib/recommend.js`, pure) · per-account recommendations/attention/feedback/consent API · Home + Shop For You + Why drawer · onboarding wheel (`#/unlock`) + server-chosen style boost · two personas seeder · try-on history (API/storage) · consent + data controls + guest→account migration. **Not built:** 3D turntable (go/no-go 2 Jan) · store booking (nice-to-have) · try-on-history wardrobe UI · deck. New tests: 80 SPS unit + 77 API + 41 browser checks; existing Python/Node suites re-run green |
| Sections 5–9 | **Delivered 16 Dec** in this document: architecture · backlog/roadmap · deck outline · risk & tradeoff matrix · coding-agent prompts |
| Presentation | **Two presenters, ~20 min total including Q&A** (≈16:20 presentation with the 8-min live demo + ≈3:40 Q&A). Speaker A: product, personalisation, evidence; Speaker B: design, architecture/AI, try-on, risks; scripted handovers in §7 |
| Two personas | **Built 16 Dec (evening):** seeded Chloe/Marco (`tools/seed_personas.mjs`); top-5s verified zero overlap; `reset_demo.py --fresh-a` readies Chloe for live onboarding |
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
| UI theme — Acid Grid + pixel accents | Old dark-purple theme | **✏️ theme layer + P0 screens** (P1 pages if time) | Polish / refinement |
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
| 0:35–1:20 | `#/welcome` — Person A onboarding | Answer as Chloe: Minimal + Smart Casual + Classic; Navy Blue, Beige, White, Grey; avoid Pink, Coral, Red; Work + Weekend + Dinner; budget HK$300–1,500; a few "which looks more you?" pairs. Submit → lands on the wheel. | Answers stored per account; ~10 questions in ~45 s; localStorage consent tick-box defaults on | Submit fails → retry once, then continue with seeded Chloe and show the saved answers; if host is slow, use `--fresh-a` + incognito |
| 1:20–2:05 | `#/unlock` wheel → refreshed picks → "Why this?" (A) | Spin the wheel: server-chosen coupon (HK$1–12) + **style boost** (a style Chloe did not pick). The reveal shows the unboosted → boosted top 5, rank arrows and biggest climbers. Open the first card's **"Why this?"** panel: 6 weighted rows sum to the match score, hidden colours, before/after. | "Because you chose Minimal + Smart Casual + Classic and Navy/Beige → Style 30, Colour 20, Occasion 15." 17 pink/coral/red items hidden. Unboosted top 5 = p073 navy shirt, p069 cream coat, p103 grey jacket, p017 Chelsea boots, p106 white jeans; with **+Cozy** the two knitwear items p093/p072 climb to #1/#2 (83→85, 85) | Wheel call fails → show the server reward card + ranking; explain the wheel is optional. If the boost styles differ on the day, read the actual arrows the reveal shows (they are computed from the diff, never scripted) |
| 2:05–2:40 | `#/login` → `#/account` | Log in A (guest onboarding + boost migrate to the account automatically when the login form is used); show **Account → Personalisation & privacy**: consent toggles, stored-data counts, JSON view, reset personalisation / clear all; private-account toggle. | Password policy, remember me, consent record; turning personalisation off flips Home/Shop to Popular immediately; guest bucket is cleared after migration | If logging in as seeded Chloe, her onboarding already exists so the guest state is not copied; login issue → use the prepared account |
| 2:40–3:15 | Window 2 (B) + Window 1 | Show who Marco is (Street/Sporty/Casual; Black/Navy/Grey/Olive; avoid Beige/Cream/Pink; Weekend/Outdoor/Gym; HK$150–800). Compare the two "For You" rails side by side. | A (seeded, +Cozy): p093 navy sweater, p072 white sweater, p073 navy shirt, p069 cream coat, p103 grey jacket. B: p064 blue hoodie, p063 grey hoodie, p055 grey tee, p060 grey shorts, p011 dark jeans. **Zero shared items**; 17 vs 16 hidden; both traceable to answers | B window logged out → log in from the card; if short on time, show B's pre-captured snapshot |
| 3:15–4:05 | `#/tryon` | A picks the cream coat (p069). Use saved photo / sample person. Run try-on (~20 s) → before/after. Read the privacy notice; press Delete photo to show control. | Real CatVTON on RTX 4070; AI-generated label; photo never stored server-side | Try-on offline → overlay preview fallback; say "it degrades gracefully — here is the fallback"; show the saved real result |
| 4:05–4:30 | `#/tryon` 3D (stretch) | If the 3D turntable is ready: drag to rotate, show three presets. If not: say "3D is our stretch goal — here is the blueprint" and move on. | Live rotation > 30 fps; label "AI-generated 3D preview" | Not ready → future-blueprint slide; no fake |
| 4:30–5:00 | PDP p031 / `#/forecast` | Open the ski jacket (or cream coat): price trend + "buy now / wait" advisory. Point to the "demo history, not live market" label. | Forecast + advisory; MAPE 0.34% on demo history; cross-platform price agent | Service down → linear-trend fallback; show the honest label |
| 5:00–5:30 | `#/closet` | Wardrobe: owned items, saved items, try-on history (last 5; per-account API + storage built; wardrobe UI integration is the remaining nice-to-have), style profile. "Try anytime" from the saved photo. | Wardrobe gaps → recommendations; Aesrec uses wardrobe; try-on history stores garment id + mode, never images | Wardrobe history UI not wired → show saved items + style profile and mention the API is built and tested |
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
| **Colour match** | 20 | Liked colour exact = 20; same colour family = 12; neutral family (black/white/grey/beige/cream/brown) = 8; else 0. **Avoided colour families are filtered out** (not shown in For You; still findable by search) | "Navy Blue is on your palette → Colour 20/20" |
| **Occasion** | 15 | 15 if the product's occasion tags overlap the user's chosen occasions (alias groups: Work=Office/Business/Interview/Formal; Weekend=Casual/Weekend; Dinner=Dinner/Date/Party; Outdoor=Outdoor/Hiking/Travel/Vacation/Ski; Gym=Gym); else 0 | "For Work and Dinner → Occasion 15/15" |
| **Budget** | 10 | 10 if the HKD price is inside the chosen range; 5 if within ±15%; else 0 | "Inside your HK$300–1,500 → Budget 10/10" |
| **Wardrobe fit** | 10 | 10 if the user owns nothing in that subcategory; 5 if they own one; 0 if they own two or more; **owned items are excluded** | "You own no sweater → Wardrobe 10/10" |
| **Behaviour** | 15 | 15 × min(1, capped points ÷ 6); view = 1, save = 3, product-specific search = 2; last 14 days, per account, cap 6. Free-text searches are recorded for memory/history but not scored per product (mapping a query to items is fuzzy and would make the "why" noisy) | "You viewed this twice and saved it → Behaviour 13/15" |

**Total = SPS 0–100 = sum of six components.** Sort by SPS descending; tie-break by rating desc, then id asc; then show the top items in "For You" / the default Shop sort. **Built:** `lib/recommend.js` is pure (no I/O, injected `now`); it ranks the 107-item catalogue in ~4.5 ms; `tools/test_recommendation.mjs` asserts the breakdown sums to the score for every scored item.

**Guardrails and defaults**

- Avoided colours are a **hard filter** for "For You" (still findable via search).
- Budget over +15% is down-ranked; far over budget is hidden from "For You".
- Owned items are excluded from "For You" (they stay in wardrobe).
- Cold start (no answers, no behaviour): show a "Popular in Hong Kong" list (rating-weighted) with a clear prompt to answer 10 questions — **no fake personalisation**.
- Behaviour is capped and decays, so one click cannot take over the list; the cap is the same ±20% idea already in the assistant.
- "Not for me" feedback applies a −15 penalty to that item's **subcategory** (floor 0) and is shown as an extra breakdown row; "Reset personalisation" clears it.
- The wheel boost is added to the style list for the style term only; the server picks it from styles the shopper did **not** choose, maximising visible movement in the top 5 (ties rotate from the winning wheel segment).
- Cold start does **not** hide avoided-colour or owned items: no claim has been made about this shopper yet, so the full catalogue is shown in Popular order with `match: null`.
- Only consented data is used; no body measurements are ever inferred for ranking.

## 4.3 Worked example — Person A vs Person B (actual 107-item run, 16 Dec)

Catalogue default order before any answers (what everyone sees): **p001** pink wrap dress, **p002** emerald slip dress, **p003** coral maxi dress, **p004** off-white linen shirt, **p005** sky-blue Oxford shirt.

> **Status:** these numbers are no longer illustrative — they are the exact output of `lib/recommend.js` on the 107-item catalogue, asserted by `tools/test_recommendation.mjs` (80 checks) and `tools/test_recommend_e2e.py` (77 checks). The 57-item illustrative tables from v2.1 were replaced after the 16 Dec expansion; the old p013/p071/p065 ranks are no longer in the top 5 because the new 50 items (e.g., p103 Nike grey jacket, p017 Chelsea boots, p106 white jeans) out-score them on the same rule.

### Person A — Chloe (Minimal · Smart Casual · Classic; Navy Blue/Beige/White/Grey; avoid Pink/Coral/Red; Work/Weekend/Dinner; HK$300–1,500; wardrobe: p005, p010, p014, p008, p074; attention: viewed p069 ×2, p073, p009; saved p069; searches "trench coat", "work shirt" logged but not scored)

| Rank | Product | Price (HKD) | Style /30 | Colour /20 | Occasion /15 | Budget /10 | Wardrobe /10 | Behaviour /15 | **SPS** |
|---|---|---|---|---|---|---|---|---|---|
| 1 | p073 海軍藍襯衫 Navy shirt | 616 | 30 | 20 | 15 | 10 | 5 | 3 | **83** |
| 2 | p069 奶油色外套 Cream coat | 1,474 | 30 | 8 | 15 | 10 | 5 | 13 | **81** |
| 3 | p103 灰色外套 Grey Nike jacket | 1,318 | 30 | 20 | 15 | 10 | 5 | 0 | **80** |
| 4 | p017 切爾西短靴 Chelsea boots | 1,162 | 30 | 12 | 15 | 10 | 10 | 0 | **77** |
| 5 | p106 白色牛仔褲 White jeans | 538 | 15 | 20 | 15 | 10 | 10 | 0 | **70** |

Hidden by avoidance: **17 items** — p001 (Blush Pink), p003 (Coral), p023 (Burgundy), p025 (Crimson), p075 (Maroon), p079/p080 (Pink), p083/p087/p088 (Red), p097 (Rust), p100 (Red), p102 (Red), p104 (Crimson), p120/p121/p122 (Pink/Red). Owned items p005, p010, p014, p008, p074 are excluded (not counted as hidden). Colour families make the avoid filter work across names: Maroon/Burgundy/Crimson/Rust all sit in the Red family; Blush Pink in Pink; Coral separate.

### Person B — Marco (Street · Sporty · Casual; Black/Navy Blue/Grey/Olive; avoid Beige/Cream/Pink; Weekend/Outdoor/Gym; HK$150–800; wardrobe: p056, p057, p014, p039, p059; attention: viewed p063 ×2, p064 ×2, p039; saved p064; searched "hoodie", "track pants")

| Rank | Product | Price (HKD) | Style /30 | Colour /20 | Occasion /15 | Budget /10 | Wardrobe /10 | Behaviour /15 | **SPS** |
|---|---|---|---|---|---|---|---|---|---|
| 1 | p064 藍色衛衣 Blue hoodie | 460 | 30 | 12 | 15 | 10 | 10 | 13 | **90** |
| 1 | p063 灰色衛衣 Grey hoodie | 460 | 30 | 20 | 15 | 10 | 10 | 5 | **90** |
| 3 | p055 灰色T裇 Grey tee | 226 | 30 | 20 | 15 | 10 | 5 | 0 | **80** |
| 3 | p060 灰色短褲 Grey shorts | 304 | 30 | 20 | 15 | 10 | 5 | 0 | **80** |
| 5 | p011 修身牛仔褲 Dark-indigo jeans | 562 | 30 | 12 | 15 | 10 | 10 | 0 | **77** |

Hidden by avoidance: **16 items** — p001 (Blush Pink), p008 (Cream), p010 (Beige), p012 (Sand), p017 (Tan), p019 (Camel), p024 (Cream), p069 (Cream), p076 (Beige), p079/p080 (Pink), p088 (Red), p097 (Rust), p104 (Crimson), p120 (Pink), p121 (Red). The views of p039 (owned) are ignored for scoring because owned items are excluded.

**Reading the two tables:** the top-5 sets share **zero** items; the same catalogue produces "navy shirt / cream coat / grey jacket / Chelsea boots / white jeans" for one shopper and "two hoodies / grey tee / grey shorts / dark jeans" for the other. Every point is traceable to an answer, an owned item or a recent view/save. Note p103/p017/p106 are from the new 50-item batch — the expansion visibly changes what the engine can recommend.

### After the wheel — Chloe with **+Cozy** (seeded demo state, 16 Dec)

The server chose **Cozy** (one of the styles Chloe did not pick; see §5.7 for how it is chosen) and a coupon. The reveal compares the unboosted top 5 with the boosted one:

| | Top 5 |
|---|---|
| Before boost | p073 83 · p069 81 · p103 80 · p017 77 · p106 70 |
| After **+Cozy** | **p093 海軍藍毛衣 85** · **p072 白色毛衣 85** · p073 83 · p069 81 · p103 80 |

Because p093 and p072 carry Cozy + Minimal tags, their style term goes 15 → 30 and they jump from outside the top 5 to #1/#2; p017 and p106 drop out. Across the full catalogue 73 items move, e.g., p039 #73→#47, p092 #47→#22, p095 #48→#23, p006 #43→#19. The movers list is computed from the real before/after order — the script never hard-codes them. On the live demo the boost style can be Elegant, Cozy or Street (the server picks the candidate with the largest visible movement); all three change the top 5.

**Before vs after (one line for the slide):**

| | Default order (no answers) | Person A (unboosted) | Person A (seeded, +Cozy) | Person B |
|---|---|---|---|---|
| Top 5 | p001, p002, p003, p004, p005 | p073, p069, p103, p017, p106 | p093, p072, p073, p069, p103 | p064, p063, p055, p060, p011 |
| Shared with other persona | — | 0 | 0 | 0 |
| Avoided items shown | all | 0 | 0 | 0 |
| Hidden by palette | 0 | 17 | 17 | 16 |

**How to reproduce:** `node tools/seed_personas.mjs` (prints both top-5s and exits non-zero if they fail), then `node tools/test_recommendation.mjs` and `.venv\Scripts\python.exe tools\test_recommend_e2e.py`.


## 4.4 "Why this recommendation" — what the shopper sees

**On each card:** a small match badge ("88 match") and one reason chip ("Navy · your palette").

**"Why this?" drawer (shown in the demo):**

> **83 match for you** — p073 海軍藍襯衫
> **Because you chose:**
> - **Smart Casual + Classic** → style 30 / 30 ("You chose Smart Casual + Classic — matches 2 of 2 style tags")
> - **Navy Blue** is on your palette → colour 20 / 20
> - **Work / Weekend / Dinner** is one of your occasions → occasion 15 / 15
> - **HK$616 fits your HK$300–1,500 budget** → budget 10 / 10
> - **You own one shirt; this is another option** → wardrobe 5 / 10
> - **You viewed this once** → behaviour 3 / 15
>
> We did **not** show **17 items** because you asked to avoid Pink, Coral and Red — still findable by search.
> Default order → For you: p001, p002, p003 → p073, p069, p103, p017, p106
> [Not for me] · [Edit answers] · [Reset personalisation]

**Copy examples (HK English + Traditional Chinese):**

| Context | English | 繁體中文 |
|---|---|---|
| Card chip | "Navy · your palette" | 「海軍藍 · 你嘅色系」 |
| Drawer heading | "Why this recommendation?" | 「點解推薦呢件？」 |
| Reason | "Because you chose Minimal and Navy." | 「因為你揀咗 Minimal 同海軍藍。」 |
| Avoid note | "Hidden: 17 items in colours you avoid." | 「已隱藏 17 件你避開嘅顏色。」 |
| Behaviour | "You viewed this twice and saved it." | 「你睇過兩次，仲收藏咗。」 |
| Cold start | "Answer 10 questions to personalise this list." | 「答 10 題，呢個列表會為你排序。」 |
| Reset | "Reset my personalisation" | 「重設個人化」 |
| Wheel boost | "Because the wheel added Cozy." | 「因為輪盤加咗 Cozy。」 |
| Before → after | "Default: p001 · p002 · p003 → For you: p073 · p069 · p103" | 「預設：p001 · p002 · p003 → 為你：p073 · p069 · p103」 |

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

# 5. Technical Architecture

## 5.1 Principles and constraints

| Principle | What it means in practice |
|---|---|
| **Extend, don't rebuild** | The 8 Jan build adds modules to the existing Node + vanilla-JS app (107-item catalogue, 26 views, CatVTON, Prophet, CLIP, agent, social). Existing tests must stay green. |
| **Local-first, zero cloud cost** | Everything runs on the demo laptop: Node `:3000`, CLIP `:8001`, Prophet `:8002`, CatVTON `:8003`, Ollama `:11434`. No paid API, no CDN, no external font at runtime. |
| **Explainable and deterministic** | SPS scores, reasons and rank changes are computed from stated rules; same inputs → same order. No randomness in ranking, no LLM-written numbers. |
| **Honest by construction** | Every synthetic/demo claim is labelled in the UI and on the slides; fallbacks are explicit; the A/B framework is presented with 0 real participants. |
| **Privacy by design** | Photos stay in the browser and go only to the local CatVTON service; per-account preference data is editable and resettable; try-on history stores garment ids + timestamps, not images. |
| **Additive, reversible** | New data is stored inside existing JSON files with a migration; new UI is a theme layer over `styles.css`; features are gated so `git revert` of one epic does not break the rest. |
| **No new runtime dependencies** | Only `node:*` built-ins + existing `.venv` Python packages. The 3D turntable is CSS 3D (no Three.js dependency); a local copy of Three.js is optional and only if the CSS route fails. |

## 5.2 Architecture at a glance

```
┌──────────────────────────── Browser (one laptop, normal + incognito) ────────────────────────────┐
│  public/index.html  →  public/js/app.js (hash router, 26 views)                                   │
│  views/: home · shop · product · welcome · survey · tryon · closet · stores · agent · assistant    │
│          cart · order · account · wishlist · feed · messages · notifications · dashboard · …      │
│  public/css/styles.css + acid.css (Acid Grid + pixel tokens)   public/js/pixel.js (sprite)       │
│  chatWidget.js · socialBus.js · closetPhoto.js (photo stays in localStorage) · cart.js           │
└───────────────┬───────────────────────────────────────────────────────────────┬──────────────────┘
                │ fetch /api/*  (JSON, cookie sm_session)                       │ SSE /api/events
                ▼                                                               ▼
┌──────────────────────────── Node server (server.js — zero-dependency http) ───────────────────────┐
│  Routing table (parts[1]) · static files · session cookie · rate limits · per-account checks       │
│                                                                                                   │
│  Personalisation (NEW)                     Existing domain modules                                 │
│  lib/recommend.js  SPS scorer, reasons     lib/store.js       catalogue (107), profile, currency   │
│  lib/userState.js  per-account state       lib/auth.js        scrypt, sessions, reset email        │
│  lib/bookings.js   demo visit records      lib/survey.js      survey + wheel + coupon              │
│  lib/turntable?    view-only (client)      lib/engagement.js  attention (analytics + per-account)  │
│  lib/consent      inside user-state        lib/orders.js      demo cart → order → 4-stage status   │
│                                            lib/social.js + sse.js  feed, DM, groups, notifications │
│                                            lib/stores.js      HK stores, stock, pickup            │
│                                            lib/returnPredict.js · memory.js · support.js         │
│                                            lib/agent/*        assistant, Aesrec, tools, router      │
│                                            lib/share        friend feedback shares                 │
└───────┬───────────────────────┬───────────────────────┬───────────────────────┬──────────────────┘
        │ HTTP (local)          │ HTTP                  │ HTTP                  │ HTTP
        ▼                       ▼                       ▼                       ▼
  CLIP :8001              Prophet :8002           CatVTON :8003           Ollama :11434
  Marqo-FashionSigLIP     Meta Prophet + sale     instruct-pix2pix fp16   qwen2.5:3b
  105/107 indexed         calendar (40 series)    768×1024, 20 steps      intent routing only
  → colour fallback       → linear fallback       → overlay fallback      → rules fallback
        │
        ▼
  data/  products.json · user-state.json · social.json · bookings.json (NEW) · price-history.json
         clip-index.faiss + clip-index-meta.json · analytics.db · tryon-garments.json · profile.json
         users.json + sessions.json (gitignored)
```

**Layer responsibilities**

| Layer | Component | Owns | New / changed for 8 Jan |
|---|---|---|---|
| UI shell | `app.js`, `ui.js`, `i18n.js`, `styles.css`, `acid.css`, `pixel.js` | routing, i18n, layout, theme, components | **Acid Grid + pixel theme layer**, ticker, match badge, Why drawer, pixel sprite |
| Views | `home.js`, `shop.js`, `product.js`, `welcome.js`, `survey.js`, `tryon.js`, `closet.js`, `stores.js`, `account.js`, … | screens & client state | For You rail, Shop sort, Why drawer, finish-and-unlock wheel, try-on history, booking form, consent centre, 3D preview |
| API | `server.js` | auth, validation, per-account isolation, routing | `/api/recommendations*`, `/api/attention`, `/api/wheel/unlock`, `/api/tryon/history`, `/api/bookings`, `/api/consent` |
| Personalisation | `lib/recommend.js` (NEW), `lib/userState.js`, `lib/engagement.js` | profile vector, attention, scoring, reasons, hidden avoids, before/after | SPS scorer, per-account preferences/attention, feedback, reset, diversity guard |
| Personalisation data | `data/user-state.json` | per-account onboarding, history, preferences, attention, try-on history, consent | `preferences`, `attention`, `tryonHistory`, `consent` fields + migration |
| Wheel | `lib/survey.js`, `survey.js`, `welcome.js` | session, answers, server-chosen reward, coupon | onboarding → finish-and-unlock step; `POST /api/wheel/unlock` returns coupon + style boost |
| Bookings | `lib/bookings.js` (NEW), `stores.js`, `product.js` | demo reservations, codes, cancel | nice-to-have (cut if short) |
| AI services | `ai-service/*.py` | CLIP, Prophet, CatVTON; Ollama external | unchanged except Prophet sale-event window fix (done 16 Dec) |
| Demo ops | `tools/seed_personas.mjs`, `tools/demo_preflight.py`, `tools/reset_demo.py` (NEW) | repeatable demo state, health, backup/restore | persona seeding, pre-flight, clean reset |
| Tests | `tools/test_*.py`, `tools/test_*.mjs` | 380+ checks | new recommendation, wheel-boost, personas, history, booking, UI smoke tests |

## 5.3 Key request flows

**A. Home / Shop "For You"**

1. Browser loads products (existing `GET /api/products`) and calls `GET /api/recommendations?scope=home` (or `shop`).
2. Server resolves the account from the `sm_session` cookie (or `guest`); loads `userState` → onboarding, `preferences`, `attention`; loads catalogue via `getProducts()`.
3. `lib/recommend.js` builds the profile vector, scores all 107 items, applies avoid filter / owned exclusion / diversity guard, sorts, and returns top items with `match`, `reasons[]`, `breakdown[]`, plus `hidden`, `before`, `profileSummary`, `coldStart`.
4. View renders match badge, reason chips and the "Why this?" drawer; the drawer uses the same `breakdown` that produced the score (no separate copy).
5. `before` = default order (rating-weighted popularity for cold start; catalogue default `p001…` for the demo "default order" toggle). `hidden` = avoided-colour items with ids/colours and count.

**B. Onboarding → wheel → refreshed picks**

1. `#/welcome` answers 10 questions and `POST /api/onboarding` (existing, per account).
2. "Finish & spin" posts the onboarding context to `POST /api/wheel/unlock`. The server creates/uses a survey session, chooses the outcome server-side (existing weighted logic in `lib/survey.js`), issues the coupon, picks a style boost from the wheel segment, and writes `preferences.wheelBoost = { style, label, at }` plus the coupon code.
3. Response: `{ ok, coupon: { code, amount }, boost: { style, label }, refresh: true }`.
4. Client shows the reveal card and calls `GET /api/recommendations?scope=home&compare=1` — the response includes `before` (without boost) and `after` order so the "Just refreshed / ↑ n places" arrows are computed from real rankings, not hard-coded.
5. Coupon applies at the cart (existing coupon handling).

**C. Behaviour capture**

- Product view, search submit and wishlist save call `POST /api/attention` with `{ kind: 'view' | 'search' | 'save', productId?, query? }` (fire-and-forget; guest bucket allowed).
- Server appends to `userState.attention` per account, capped at the last 200 events, 14-day window used by SPS (view = 1, save = 3, product-specific search = 2, cap 6 points; free-text searches are logged but not scored).
- Existing analytics/engagement remains for the dashboard; SPS reads the per-account log (falling back to 0, never to another account's data).

**D. Try-on history (nice-to-have)**

- On a successful photo VTON (or album frame), client posts `{ garmentId, mode: 'photo' | 'album' }` to `POST /api/tryon/history` (result image is **not** sent or stored; thumbnail is rendered from the catalogue image).
- `GET /api/tryon/history` returns the last 5 entries for the account; `DELETE /api/tryon/history` clears them; wardrobe shows them with an "AI try-on" label and a delete action.
- If CatVTON is offline, no history entry is created.

**E. Store visit booking (nice-to-have)**

- From a PDP or store page: pick store with stock → choose date + slot → `POST /api/bookings` with `{ storeId, date, slot, productId, size }`.
- Server validates the store/slot and stock, creates `{ code: 'SMV-XXXX', status: 'reserved', ... }` in `data/bookings.json`, and sends an in-app notification (existing notification helper + SSE).
- `GET /api/bookings` lists the account's bookings; `DELETE /api/bookings/:code` cancels. All UI carries the label "demo reservation — not a live merchant system".

**F. 3D turntable preview (last-priority stretch)**

- Client-only: after a successful try-on, the result image is passed to `public/js/turntable.js`, which renders a layered 2.5D stage (background halo, silhouette layer, result card, foreground rim) inside a CSS-perspective container. Drag rotates the card ±35°; presets snap to Front / ¾ / Side; optional slow auto-rotate. No server, no model, no extra GPU.
- If the user drags on touch, pointer events are used; if `prefers-reduced-motion`, auto-rotate is off. The "3D preview" affordance only appears when a try-on result exists; if the module fails to initialise, the plain 2D result remains.

**G. Failure paths (unchanged principle: degrade honestly)**

| Dependency | Normal | Fallback | UI label |
|---|---|---|---|
| CLIP `:8001` | 105 indexed, 8–24 ms query | colour fallback | "visual search · colour fallback" |
| Prophet `:8002` | 30-day forecast + advisory | in-process linear trend | "trend fallback" |
| CatVTON `:8003` | 768×1024, 20 steps, ~20 s | overlay preview / honest "service unavailable" | "AI-generated" / "preview only" |
| Ollama `:11434` | LLM intent routing (narrow) | rules router | `source: rules` |
| 3D module | drag turntable | 2D result | "3D preview (2.5D)" |
| Store booking | demo record | locator + stock + pickup guidance | "demo reservation" |

## 5.4 Module map (new & changed files)

| File | Status | Responsibility |
|---|---|---|
| `lib/recommend.js` | **NEW** | Pure SPS: profile builder, colour family map, scoreProduct, reasons, rankProducts, avoid/owned/diversity filters, cold start, before/after. No I/O — unit-testable. |
| `lib/userState.js` | changed | Add `preferences` (styles/colours/avoid/occasions/budget/wheelBoost/feedback), `attention[]`, `tryonHistory[]`, `consent`; migration from old shape; getters/setters; `resetAll` extended. |
| `lib/survey.js` | changed | Reuse session/wheel/coupon; add `unlock({ onboarding, account })` → `{ coupon, boost }`; keep existing survey endpoints intact. |
| `lib/bookings.js` | **NEW** (nice-to-have) | JSON-backed reservations: validate store/stock/slot, code generator, list/cancel, demo flag. |
| `server.js` | changed | New endpoints (5.6); record attention hooks in existing product/wishlist handlers; consent; no change to existing route contracts. |
| `public/js/views/home.js` | changed | "For you" rail + profile card + why band; banner only when not onboarded; uses `/api/recommendations`. |
| `public/js/views/shop.js` | changed | Default sort "For you"; match badges; reason chips; "Why this?" drawer; hidden note; before/after; "Not for me"; reset link. |
| `public/js/views/product.js` | changed | Match strip + Why link; attention view/save; booking entry; try-on entry; Acid Grid styling. |
| `public/js/views/welcome.js` / `survey.js` | changed | Finish-and-unlock step (wheel + coupon + boost); "See my updated picks"; existing survey flow preserved. |
| `public/js/views/closet.js` | changed | Try-on history (last 5) + delete; saved looks; style profile. |
| `public/js/views/stores.js` | changed | Reserve-a-visit form + booking list/cancel (nice-to-have); demo label. |
| `public/js/views/tryon.js` | changed | 3D preview entry, history hook, Acid Grid restyle; keep privacy/delete/fallback. |
| `public/js/views/account.js` | changed | Consent centre: personalisation consent, photo notice, "My data", reset personalisation, delete try-on history, privacy link. |
| `public/js/turntable.js` | **NEW** (stretch) | CSS 2.5D turntable: layered card, pointer drag, presets, auto-rotate, reduced motion, destroy on route change. |
| `public/js/pixel.js` | **NEW** | Injects/reuses the inline pixel sprite (stars, checker, arrows) and helper for pixel labels. |
| `public/css/acid.css` | **NEW** | Theme layer: tokens, shell, nav, ticker, buttons/chips/cards/badges, score bars, drawer, wheel, tables; loaded after `styles.css`. |
| `public/css/styles.css` | changed | Token extraction (`:root` variables), remove hard-coded purple where it leaks into components, responsive fixes; keep class names stable to limit churn. |
| `public/assets/pixel-sprite.svg` | **NEW** | Pixel star / plus / checker / arrow sprites used via inline `<svg><use>` or CSS mask. |
| `tools/seed_personas.mjs` | **NEW** | Idempotent persona seeder (accounts, onboarding, preferences, wardrobe ids, attention); prints each persona's top 5 from `/api/recommendations` as demo evidence. |
| `tools/demo_preflight.py` | **NEW** | One command: web health, CLIP/Prophet/CatVTON/Ollama status, index count, product count, personas present, onboarding state, demo state clean, fallback screenshots present. |
| `tools/reset_demo.py` / backup | **NEW** | Backup/restore `data/` demo files; clear test accounts/social/notifications; reset guest state; leave personas. |
| `tools/test_recommendation.mjs` | **NEW** | Unit tests for SPS (determinism, weights, avoid, budget, owned, wheel boost, cold start, reasons sum). |
| `tools/test_recommend_e2e.py` | **NEW** | API/e2e: personas differ, hidden avoids, why breakdown, feedback/reset, attention cap, before/after, auth isolation. |
| `tools/test_acid_ui_e2e.py` | **NEW** | Smoke: tokens present, pixel sprite, key routes render, no old purple hex on P0, accessible labels, no console errors (headless). |
| `tools/test_tryon_history_e2e.py`, `tools/test_booking_e2e.py` | **NEW** (if built) | CRUD, privacy, calendar-valid slots, cancel, demo labels. |
| `tools/test_wheel_boost_e2e.py` | **NEW** | Unlock → coupon + boost → ranking change + reason; existing survey tests unchanged. |

**Built file map (v2.2, 16 Dec evening)** — what the prompts below produced in this build pass:

| File | Status | What it does |
|---|---|---|
| `lib/recommend.js` | NEW · built | Pure SPS: colour families, occasion groups, profile builder, 6-part score, bilingual reasons, diversity guard, cold start, not-for-me penalty, wheel-boost before/after + movers |
| `lib/userState.js` | changed · built | Per-account `preferences` (wardrobeIds, wheelBoost, notForMe), `attention[]` (cap 200), `tryonHistory[]` (cap 5, no images), `consent`; additive migration; `resetPersonalisation`, `migrateGuestTo` |
| `lib/survey.js` | changed · built | `unlock()` — server-chosen coupon (existing wheel odds) + style boost chosen from unselected styles to maximise visible movement; existing survey endpoints unchanged |
| `server.js` | changed · built | `/api/recommendations` (+feedback/reset), `/api/attention`, `/api/consent`, `/api/me/preferences|data|reset`, `/api/tryon/history`, `/api/wheel/unlock`; search attention hook; guest→account migration on login/register when asked |
| `public/css/acid.css` | NEW · built | Acid Grid theme layer (light tokens + `html[data-theme="dark"]`), component overrides, ticker/checker, For You / Why drawer / wheel / consent styles |
| `public/js/pixel.js` | NEW · built | Theme toggle (persist/restore), button state, theme-color meta, ticker marquee setup |
| `public/js/recommendUI.js` | NEW · built | API fetch, match/reason chips, Why drawer, before/after band, Not-for-me / edit / reset actions |
| `public/js/views/unlock.js` | NEW · built | `#/unlock`: animated server-chosen wheel → coupon + boost + refreshed picks + movers; idempotent for seeded accounts |
| `public/js/views/{home,shop,welcome,login,account,product}.js`, `public/js/ui.js`, `public/js/wishlist.js`, `public/js/chart.js`, `public/index.html` | changed · built | For You rail + profile band; ranked shop + search; consent tick-box + unlock redirect; guest migration flag; privacy panel; attention hooks; match badges; chart theme vars; ticker/toggle/theme bootstrap |
| `tools/seed_personas.mjs`, `tools/reset_demo.py` | NEW · built | Idempotent personas (Chloe/Marco) with fixture assertions; `--status/--personas/--fresh-a/--backup/--restore/--social` |
| `tools/test_recommendation.mjs`, `tools/test_recommend_e2e.py`, `tools/test_ui_e2e.mjs` | NEW · built | 80 SPS unit checks · 77 API checks · 41 browser checks (theme, Why drawer, shop, persona contrast, wheel flow, migration) |
| `lib/bookings.js`, `public/js/turntable.js`, wardrobe try-on-history UI, `tools/test_acid_ui_e2e.py` (standalone), deck | not built | Nice-to-have / stretch / remaining: booking, 3D turntable, wardrobe history UI, final deck. The browser test covers the Acid UI checks directly. |

## 5.5 Data model and storage

**`data/user-state.json`** (additive, backwards compatible):

```json
{
  "accounts": {
    "<accountId>": {
      "onboarding": { "categories": [], "styles": [], "colours": [], "avoidColours": [], "occasions": [], "materials": [], "budget": { "min": 300, "max": 1500 }, "pairs": [] },
      "onboardedAt": "2026-12-16T…",
      "history": [ … existing search/assistant history … ],
      "preferences": {
        "wardrobeIds": ["p005", "p010"],
        "wheelBoost": { "style": "Sporty", "label": "Style boost", "at": "2026-12-16T…" },
        "feedback": { "notForMe": ["p065"] },
        "budgetMode": "buy"
      },
      "attention": [ { "kind": "view", "productId": "p069", "at": 1797… } ],
      "tryonHistory": [ { "garmentId": "p001", "mode": "photo", "at": "2026-12-16T…" } ],
      "consent": { "personalisation": true, "photo": true, "friendSharing": false, "at": "2026-12-16T…" }
    },
    "guest": { … }
  }
}
```

- **Migration:** on load, if `preferences`/`attention`/`tryonHistory`/`consent` are missing, default them; old single-account shape (`{onboarding, history}`) is migrated to `{ accounts: { guest: … } }` by the existing migration helper and extended the same way. No data loss.
- **Caps:** `attention` last 200; `tryonHistory` last 5; `feedback.notForMe` last 50; `history` unchanged. `budget` is stored in **HKD** (as the welcome survey asks); SPS converts product USD → HKD (`× 7.8`, same rate as the rest of the site).
- **Persona wardrobe:** `preferences.wardrobeIds` is an optional per-account wardrobe override used by SPS; if absent, SPS uses the shared demo wardrobe (`data/profile.json`, 6 items) for the "owned" rule. Agent/Aesrec continue to read the shared demo profile (honest limitation; noted on the demo slide, not hidden).
- **`data/bookings.json`** (NEW, nice-to-have): `{ "bookings": [ { "code": "SMV-7K2Q", "account": "…", "storeId": "tst", "productId": "p073", "size": "M", "date": "2026-12-22", "slot": "15:00", "status": "reserved", "createdAt": "…" } ] }`.
- **Not stored:** try-on photos and results; payment data (demo checkout only); trial data in the A/B framework beyond the existing arm assignment.
- **No schema library / DB migration tool** — JSON + small migration functions match the existing repo style; `analytics.db` untouched.

## 5.6 API surface

**New or changed endpoints** (all JSON; cookies as today; guest allowed where noted):

| Method | Path | Body / query | Returns | Auth |
|---|---|---|---|---|
| GET | `/api/recommendations` | `scope=home\|shop\|all`, `limit` (≤200), `compare=1` | `{ ok, scope, generatedAt, consent:{personalisation}, items:[{...product, match, rank, breakdown:[6 parts], reasons:[{key,en,zh}]}], hidden:{count, ids, colours}, owned:{count, ids}, before:[ids], after:[ids], boost:{style, before, after, moved} \| null, mode:'sps'\|'popular', coldStart, profile:{styles, colours, avoidColours, occasions, budget, wheelBoost, wardrobeCount, attentionCount, hasAnswers, coldStart} }` · **built** |
| POST | `/api/attention` | `{ kind: view\|search\|save, productId?, query? }` | `{ ok, count }`; 400 on bad kind / unknown product / empty event · **built** |
| POST | `/api/recommendations/feedback` | `{ productId, action: "not_for_me" }` | `{ ok, notForMe:[ids] }`; 400 on unknown product/action · **built** |
| POST | `/api/recommendations/reset` | `{ all?: boolean }` | `{ ok }` — clears onboarding + preferences + attention + wheelBoost (+ try-on history); `all:true` also clears search history + consent · **built** |
| PUT | `/api/me/preferences` | `{ wardrobeIds: [ids] }` | `{ ok, preferences }`; auth required; ids validated against the catalogue · **built** (used by the persona seeder) |
| POST | `/api/wheel/unlock` | `{}` | `{ ok, index, segment, coupon:{code, kind, amountHkd, expiresInHours, source:'onboarding-wheel'}, boost:{style, label}, odds }`; second call → `{ ok, alreadyUnlocked:true, boost, coupon:null }`; server picks coupon from published odds and the boost style from unselected styles · **built** |
| GET / POST / DELETE | `/api/tryon/history` | POST `{ garmentId, mode: "photo"\|"album" }` | `{ ok, items:[{garmentId, name, name_zh, image, at, mode}] }` (max 5, newest first, no images stored); garment must be in `data/tryon-garments.json` · **built (API/storage; wardrobe UI pending)** |
| GET / PUT | `/api/consent` | PUT `{ personalisation, photo, friendSharing }` | `{ ok, consent:{personalisation, photo, friendSharing, at} }`; personalisation off → recommendations return cold-start Popular and say so · **built** |
| GET | `/api/me/data` | — | `{ ok, account:{id, name}, personalisation:{onboarding, onboardedAt, preferences, attention, tryonHistory, consent, historyCount} }`; no password/hash/token; auth required · **built** |
| POST | `/api/me/reset` | `{ scope: "personalisation" \| "all" }` | `{ ok, scope }`; auth required · **built** |
| GET / POST / DELETE | `/api/bookings` (+ `/:code`) | POST `{ storeId, date, slot, productId, size }` | `{ ok, booking:{code, …} }` / list / `{ ok }` | required | **not built** (nice-to-have) |
| POST | `/api/auth/login`, `/api/auth/register` | optional `migrateGuest: true` | When true and the account has no personalisation yet, the guest bucket's onboarding/preferences/attention/try-on history move to the account and the guest bucket is cleared · **built** |

**Unchanged:** `/api/products`, `/api/onboarding` (POST/GET), `/api/assistant`, `/api/agent/*`, `/api/forecast/*`, `/api/visual-search`, `/api/tryon/*`, `/api/stores/*`, `/api/survey/*`, `/api/auth/*`, `/api/social/*`, `/api/notifications`, `/api/orders`, `/api/return-risk/*`, `/api/events` (SSE). Existing clients continue to work.

**Validation rules (built):** `productId` must exist; `kind` from allow-list; `attention` needs a productId or query; feedback limited to existing products; wardrobe ids validated against catalogue; try-on garment must be in the demo garment list; `limit` clamps to 1–200. **Booking** (not built) would require valid store, future date ≤ 14 days, slot from allowed set, product in stock at that store (existing stock helper); try-on history only for garment ids in `data/tryon-garments.json` and only when CatVTON was online; all writes are per-account; body size cap as today.

## 5.7 SPS algorithm specification

```
SPS(user, product)  →  0…100  =  style + colour + occasion + budget + wardrobe + behaviour

style      = round(30 × matched_style_tags / product_style_tags)       # exact tag match, case-insensitive
colour     = 20 if colourName ∈ liked                 (exact)
           = 12 if colour_family(colourName) ∈ liked_families
           = 8  if colour_family(colourName) == "neutral"        # neutral = black, white, grey, beige, cream, brown
           = 0  otherwise
           # avoided colour family → product excluded from For You (not scored; search still finds it)
           # families: blue(navy/sky/dark indigo…), pink, coral, red(maroon/burgundy/crimson/rust),
           # beige(sand/khaki/tan/camel), cream, white(off-white), grey, charcoal, brown, green, olive,
           # teal, purple, yellow, orange, peach, gold, silver, multi; charcoal is NOT neutral/grey
occasion   = 15 if any(product.occasion) ∈ occasion_groups(user.occasions) else 0
             # groups: Work={Work,Office,Business,Interview,Formal}; Weekend={Weekend,Casual};
             # Dinner={Dinner,Date,Party}; Outdoor={Outdoor,Hiking,Travel,Vacation,Ski}; Gym={Gym}
budget     = 10 if budget.min ≤ price_hkd ≤ budget.max
           = 5  if within ±15 % of the range
           = 0  otherwise
             # price_hkd = round(price_usd × 7.8)
wardrobe   = 10 if user owns 0 items in product.subcategory
           = 5  if owns 1
           = 0  if owns ≥2 or product is owned
             # owned products are excluded from For You entirely
behaviour  = round(15 × min(1, cap(points, 6) / 6))
             # view=1, save=3, product-specific search=2; last 14 days, per account, cap 6
             # free-text searches are logged for memory/history but not scored per product
```

**Wheel boost:** if `preferences.wheelBoost.style` is set, it is added to the user's style list for the `style` term only (so a Sporty boost can lift a Sporty item from 0 → 15 style points), and every reason list cites "Because the wheel added X". **How the boost is chosen (built):** `POST /api/wheel/unlock` first draws the coupon from the existing published odds, then evaluates every style the shopper did not choose (styles outside preferences and onboarding) by re-ranking the catalogue: it prefers the candidate that puts the most new items into the top 5, then the most new entries into the top 20, then the most overall movement; ties rotate from the winning segment. On the seeded Chloe this selects **Cozy** (p093/p072 jump to #1/#2); on live runs it picks Elegant, Cozy or Street — all visibly change the list. The response includes `boost:{style, before, after, moved}` and the reveal draws its arrows from that diff.

**Ordering and guards**

1. Filter: avoid-colour families; owned items; (optionally) category filter from Shop.
2. Score every remaining item; sort by `SPS desc`, tie-break `rating desc`, then `id asc` (deterministic).
3. Diversity guard: in a curated top list (Home / reveal, limit ≤ 10), at most 2 items per subcategory in the top 5; long lists (Shop, limit > 10) stay strictly score-ordered.
4. `before` = default catalogue order (`p001…`); `after` = returned ids. `boost.before` / `boost.after` = curated top-5 before and after the wheel boost; `boost.moved` = rank movements across the full strict order (all non-excluded items).
5. `hidden`: products removed by the avoid filter — `{count, ids, colours}` for the UI note (17 for Chloe, 16 for Marco on the 107-item catalogue); `owned:{count, ids}` is reported separately so owned items are never called "hidden".
6. **Cold start** (`!hasAnswers && no behaviour && no wheelBoost && no own wardrobeIds`): return Popular with `coldStart: true`, `mode: 'popular'`, `match: null` on every item and no avoid/owned filtering (nothing is claimed yet); UI shows "Answer 10 questions to personalise" and never claims personalisation.
7. **"Not for me":** every item in that product's **subcategory** takes a −15 penalty for that account (floor 0) on subsequent rankings and gains a `feedback` breakdown row; recorded in `feedback.notForMe` (max 50).
8. **Reset:** clears onboarding + preferences/feedback/attention/wheelBoost + try-on history → cold start; `all:true` also clears search history and consent. Guest answers can be migrated to a fresh account on login/register (`migrateGuest: true`) and the guest bucket is then cleared.

**Implementation notes (built 16 Dec, v2.2):**

- `lib/recommend.js` exports `colourFamily`, `colourFamilies`, `occasionGroupsFor`, `buildProfile`, `scoreProduct`, `reasonsFor`, `rankProducts`, `rankForAccount`, `popularOrder`, `catalogueOrder`, `profileSummary`.
- `buildProfile` accepts `{ onboarding, preferences, profile, attention, now }`; it falls back to the shared demo profile's wardrobe only when the account has no `wardrobeIds` of its own, and that fallback does **not** count as personalisation for cold start.
- Attention: `view`=1, `save`=3, product-specific `search`=2; events outside the last 14 days are ignored; cap 6 points → 15; rounding is `Math.round`.
- `rankProducts` returns `{ items, hidden, owned, before, after, boost, mode, coldStart, profile }`; each item carries `match`, `rank`, `breakdown` (6 rows, or 7 with feedback), `reasons` (bilingual). `sum(breakdown.points) === match` is asserted for every scored item in the fixture runs.
- The Home rail (`limit ≤ 10`) uses the diversity guard; Shop (`limit=200`) is strict score order. `scope` is accepted and echoed.
- Cold start skips the scored path entirely, so the Popular list shows the whole catalogue (107) and no match badges.

**Reason strings** are generated from the same breakdown that produced the score, e.g.

| Component | English | 繁體中文 |
|---|---|---|
| Style | "You chose Minimal + Classic — both tags match." | 「你揀咗 Minimal 同 Classic，兩個標籤都啱。」 |
| Colour | "Navy is on your palette." | 「海軍藍係你嘅色系。」 |
| Occasion | "Tagged Work — one of your occasions." | 「標籤係 Work，係你揀嘅場合之一。」 |
| Budget | "HK$616 fits your HK$300–1,500 budget." | 「HK$616 喺你 HK$300–1,500 預算之內。」 |
| Wardrobe | "You own no jumper — this fills a gap." | 「你未有針織衫，呢件啱啱補位。」 |
| Behaviour | "You viewed this twice and saved it." | 「你睇過兩次，仲收藏咗。」 |
| Avoid note | "Hidden: 17 items in colours you avoid." | 「已隱藏 17 件你避開嘅顏色。」 |
| Wheel boost | "Because the wheel added Sporty." | 「因為輪盤加咗 Sporty。」 |

The drawer displays the six breakdown rows plus the avoid note; a test asserts the breakdown sums to the badge score.

## 5.8 UI architecture: Acid Grid + pixel accents

**Chosen direction (16 Dec):** 07 **Acid Grid + pixel accents** — neo-brutalist grid with pixel stars, checker rules and a chunky ticker.

| Token | Value | Use |
|---|---|---|
| `--ink` | `#0B0B0B` | text, borders, dark bars |
| `--paper` | `#F5F1E6` | page background |
| `--lime` | `#D8FF3E` | primary accent, badges, buttons, ticks |
| `--blue` | `#2E4BFF` | focus, links, selected shadows, new badges |
| `--orange` | `#FF5A26` | warnings, avoided-colour notes, "nice-to-have" tags |
| `--white` | `#FFFFFF` | card surface |
| `--muted` | `#5E594E` | secondary text |
| border | `2–3px solid var(--ink)` | cards, buttons, inputs, chips |
| shadow | `3–8px` offset, `0 blur` | cards, buttons, drawer, wheel card |
| radius | `0–4px` (pixel corners), `999px` only for pills | deliberate non-round style |
| display font | `"Arial Black", "Segoe UI", Impact, sans-serif` | uppercase headings, prices, badges |
| UI font | `"Segoe UI", Arial, sans-serif` | body, forms |
| mono | `Consolas, "Courier New", monospace` | labels, ticker, tables, SPS numbers |
| pixel kit | inline SVG stars/plus, 10 px checker rules | ticker separators, section rules, selected markers |

**Implementation strategy**

- `styles.css` keeps its class names and structural layout; extract colour values into CSS variables, then load `acid.css` **after** it to override tokens + component visuals. This limits churn across 26 views and keeps a one-file rollback (`<link>` removal) if a page breaks.
- New shared components centralised in `ui.js`: ticker, match badge, reason chip, score bars, why drawer, pixel label, demo tag ("DEMO", "AI-GENERATED", "NICE-TO-HAVE", "STRETCH").
- **Rollout order (P0 → P1):** P0 = home, shop, product, welcome, survey/wheel, try-on, closet, stores, assistant/agent + chat widget, cart/order; P1 = login/account, wishlist, feed, messages, notifications, support, visual, forecast, priceagent, memory, aesthetic, dashboard, share.
- **Accessibility:** contrast pairs checked (ink on paper, ink on lime, white on blue, ink on white); focus ring `outline: 3px solid var(--blue); outline-offset: 2px`; ticker pauses on hover and under `prefers-reduced-motion`; no colour-only meaning (match scores and reasons have text); hit targets ≥ 40 px; forms keep labels; alt text from product names.
- **Responsive:** designed for 1440×900 and 1920×1080 (demo + projector); graceful down to 1024 px (2-col grids), single column at 720 px. No mobile-first rebuild in the 3 weeks; the two-persona demo is on one laptop.
- **Performance:** CSS-only theme, no runtime font requests; `loading="lazy"` for below-fold product images; pixel sprites inline; animations limited to ticker/auto-rotate and respect reduced motion.
- **Honesty styling:** every demo/synthetic label is a visible tag in the same visual language (mono caps on lime/blue/orange/black), so evaluators can tell what is real at a glance.

**Dark mode (added 16 Dec, v2.2 — user request)**

- **Toggle:** a `DARK` / `LIGHT` button sits in the header before the language switch (`#theme-toggle`, `aria-pressed`, bilingual title/aria-label). Clicking it flips the theme instantly; the choice persists in `localStorage('smartmall-theme')` and is re-applied by an inline `<head>` script before first paint (no flash). Light is the default.
- **Preview:** `?theme=dark` / `?theme=light` previews a theme without changing the saved preference.
- **Implementation:** `public/css/acid.css` keeps the light tokens on `:root` and overrides them under `html[data-theme="dark"]`; `public/js/pixel.js` owns the toggle, meta `theme-color`, and ticker setup. `meta name="theme-color"` follows the theme.
- **Dark tokens (Acid):** page `#0E0E0C` · card `#171713` · card-2 `#22221C` · ink `#F4EFE3` · ink-2 `#D6CFC0` · muted `#A29B8C` · border `#EDE7D8` · divider `#3A3A30` · lime `#D8FF3E` (unchanged) · blue `#8A9EFF` · orange `#FF7A4D` · on-lime/on-orange `#0B0B0B` · on-blue `#0B0B0B` · shadow `#000` · soft-blue `#1D2140` · soft-orange `#3A2118` · soft-lime `#2A3210`.
- **Contrast & assets:** ink on paper, ink on lime, dark-blue text on dark, muted labels and lime bars in the Why drawer were checked on the 1440×900 screenshots; product photos keep white/near-white tiles in both themes so studio cut-outs stay readable; charts (`public/js/chart.js`) now use CSS variables (blue history, orange forecast, paper divider) so they re-theme without re-rendering.
- **Coverage:** all P0 screens + login/account/wishlist/agent/cart were checked in light and dark; the verifier `tools/test_ui_e2e.mjs` asserts default-light → dark → persisted → light plus computed background/card colours. Theme defaults to light for the demo; presenters can flip to dark during the visual walkthrough and back without reloading.

**Build status (16 Dec, v2.2):** `acid.css` (~1,400 lines), `pixel.js`, `recommendUI.js`, `unlock.js`; screenshots captured in `.cache/shots_acid/` (light + dark; ignored by git — copies go to Drive); browser test `tools/test_ui_e2e.mjs`; the old standalone `test_acid_ui_e2e.py` idea is superseded by the browser suite.

## 5.9 3D turntable and real-time blueprint

**Chosen approach (stretch, built last): CSS 2.5D turntable** — no Three.js dependency, no new model, no extra GPU.

- Input: the current CatVTON result image (data URL held in memory; never uploaded to a new service).
- DOM: `.turntable` → `.tt-layer.tt-back` (soft halo/ellipse), `.tt-layer.tt-silhouette` (blurred, offset copy), `.tt-card` (the result image with a subtle "garment" cut-out if segmentation is available), `.tt-layer.tt-rim` (highlight edge). Perspective on the container; drag changes `rotateY(±35°)` with easing; presets snap front / ¾ / side; a small angle indicator; optional auto-rotate (pauses on hover / reduced motion).
- Honest labelling: "3D preview (2.5D) — AI-generated look, not a 3D garment reconstruction"; go/no-go 2 Jan; on failure, the 2D result stays and the deck shows the blueprint.
- Optional upgrade (only if 2.5D is done by 2 Jan and easy): a locally copied Three.js module rendering the same image on a mannequin/card mesh. No CDN, no network.
- Real-time camera → 3D (**future blueprint**): on-device face/shoulder direction signal (e.g., portrait landmark model or frame-difference/optical flow) → rotates the turntable; frames never uploaded; windowed, consent prompt, camera indicator; latency target ≤ 300 ms; not built for 8 Jan.

## 5.10 Reliability, security and privacy

- **Auth & isolation:** existing scrypt + per-user salt + server sessions (7/30 days) + HttpOnly SameSite=Lax cookie + rate limits; new endpoints resolve the account with the existing `sessionFromRequest`; every read/write is scoped to that account or the `guest` bucket; no endpoint accepts an account id from the body.
- **Input validation:** allow-lists for kinds/actions/scopes; product ids verified against the catalogue; booking dates/slots verified; body size caps as today; JSON parse errors → 400.
- **PDPO-aligned design (not legal advice):** consent flags for personalisation, photo use and friend sharing; a "My data" view showing what is stored; reset personalisation; delete try-on history; photos are processed locally and not persisted server-side; no sensitive inferences (no body measurements in SPS/agent); retention caps on attention/history/feedback.
- **Data honesty:** price series synthetic; booking demo; A/B 0 participants; try-on AI-generated; 3D labelled 2.5D; friend feedback only after explicit confirmation; sources credited (Myntra research dataset; CatVTON CC BY-NC-SA 4.0; Marqo-FashionSigLIP Apache 2.0; Prophet MIT; Ollama models per their licences).
- **Maps/fonts:** existing store map links; no new third-party embeds; system fonts only.

## 5.11 Performance budget and test strategy

| Path | Target | How verified |
|---|---|---|
| SPS score, 107 items | < 10 ms | unit test timing + API test |
| `GET /api/recommendations` | < 80 ms local | e2e check |
| Home/Shop first paint | < 1.5 s local | manual + headless smoke |
| CLIP query | 8–24 ms (existing) | existing tests |
| CatVTON try-on | ~20–22 s (RTX 4070, 20 steps) | existing `test_tryon_e2e.py` |
| LLM route (warm) | ~0.1–4 s | existing router/agent tests |
| 3D drag | ≥ 30 fps on the laptop | manual + perf note; CSS-only fallback |
| Tick anim | no layout thrash; pause on reduced motion | CSS inspection |

**Test plan (target ~380–400 checks; keep the 332 Python + 35 Node + 6 SSE + 9 Mail baseline green):**

- `tools/test_recommendation.mjs` — pure SPS unit tests (~22): each weight, sum = total, determinism, avoid, budget boundaries ±15 %, owned exclusion, diversity guard, wheel boost, cold start, feedback penalty, reset.
- `tools/test_recommend_e2e.py` — API/e2e (~24): persona A vs B top-5 differ; avoided colours absent; hidden count & note; breakdown sums; reasons quote answers; "not for me" reorders; reset → cold start; attention cap & 14-day window; guest vs account isolation; before/after compare; unauthenticated write rejected where required.
- `tools/test_wheel_boost_e2e.py` — unlock returns server-chosen coupon + boost; boost stored; ranking changes by ≥1 position (or new top-5 entry) and the reason cites it; existing survey tests unchanged.
- `tools/test_persona_seed_e2e.py` — seeder idempotent; accounts can log in; answers visible; top-5 printed & stable; reset script restores.
- `tools/test_tryon_history_e2e.py` / `tools/test_booking_e2e.py` — only if built (CRUD, privacy, validation, labels).
- `tools/test_acid_ui_e2e.py` — headless: key routes return 200; `acid.css` tokens present; no `#8B7BFF`/`#070A10` on P0; pixel sprite in DOM; match badge/why drawer present; focus styles; no console errors.
- Existing suites re-run: site regression, storefront, userstate, forecast, stores, auth, survey, social, visual, experiment, aesthetic, widget (:3100), analytics (:3100), agent (67), try-on; Node api/engagement/followup/onboarding_rank/router(13)/SSE/mail. Update the runbook counts after the full run.

## 5.12 Demo environment and operations

- **Runtime:** one Windows laptop, RTX 4070 12 GB; Chrome normal window (Person A) + Incognito (Person B); localhost only for the demo; optional LAN/hotspot for friends is not needed for the 8 Jan story.
- **Startup:** `start-with-ai.bat` (web + CLIP + Prophet + CatVTON) + Ollama; warm-up: one assistant prompt + one try-on before the session; close other GPU apps.
- **Pre-flight (`tools/demo_preflight.py`):** product count 107, CLIP indexed 105, Prophet online (40 products), CatVTON online, Ollama reachable, personas present and onboarded, booking/try-on history state, no stray test accounts/social, fallback screenshots present, time-stamped report to `.cache/preflight.txt`.
- **State safety:** before the demo, back up `data/` demo files (`.cache/demo_backup/`); `tools/reset_demo.py` restores personas + clean social; never run test suites during a live demo.
- **Forecast refresh (~4 Jan):** `tools/build_price_history.py` → restart Prophet → `tools/eval_forecast.py`; update README/plan numbers if they change; keep the synthetic label.
- **Fallback kit:** pre-captured screenshots/video frames for VTON result, forecast chart, agent reply, friend notification, store stock; a printed one-page runbook with accounts, demo steps and fallback lines.

# 6. MVP Backlog and Roadmap

## 6.1 Planning assumptions

- **Solo developer** (the FYP author); estimates are focused person-days; ~**13–15 productive days** available between Thu 17 Dec 2026 and Tue 5 Jan 2027 (Christmas / New Year reduce capacity).
- **Hard dates (confirmed 16 Dec):** build freeze **5 Jan**, rehearsal **6 Jan**, spare **7 Jan**, demo **8 Jan**.
- **Environment:** local laptop + RTX 4070 12 GB; no cloud spend; existing 107-item catalogue, tests and AI services as of 16 Dec (`d997339`).
- **UI direction chosen 16 Dec:** **07 Acid Grid + pixel accents**, applied across screens via a theme layer.
- **Confirmed scope:** SPS + For You + explanation, wheel after onboarding, two personas = **core**; try-on history and store booking = **nice-to-have** (drop if time is short, fiddly, or the laptop struggles); 3D turntable = **built last** (go/no-go 2 Jan); real-time camera → 3D = **future blueprint**.

## 6.2 Priority and cut rules

| Priority | Meaning | Items |
|---|---|---|
| **P0 — core** | Demo cannot tell the story without it | Theme foundation + P0 screens; SPS + For You + "Why this?"; onboarding → wheel boost; personas; pre-flight/runbook/tests |
| **P1 — important** | Strong value; drop before P0 | Remaining theme pages; try-on history; store booking; PDPO consent centre; demo polish/screenshots; forecast refresh |
| **P2 — stretch** | Only after P0 + P1 are done and comfortable | 3D turntable (built last); optional camera-driven rotation; optional Three.js upgrade |
| **Out** | Not built for 8 Jan | Real-time digital mirror, true 3D reconstruction, friend graph/group analytics, live merchant booking, live price feeds, voice, mobile-native app |

**Cut order if sliding (confirmed 16 Dec):** 3D + real-time → store booking → try-on history → P1 theme pages (keep P0 screens + functionality). **Never cut:** SPS + For You + why, wheel boost, personas, honest labels, tests/pre-flight. **Machine constraint:** if the laptop cannot run the 3D/CatVTON stack comfortably, skip 3D outright (photo VTON + forecast + agent still carry the demo) and keep the blueprint slide.

## 6.3 Epics and stories

Sizes: 0.25 = a couple of hours; 0.5 = half a day; 1 = one focused day. "DoD" = §6.7.

**Build status (v2.2, 16 Dec evening)** — what is actually built vs planned:

| Epic | Status | Evidence / remaining |
|---|---|---|
| A — Acid Grid + pixel (+ dark mode) | **Built** | `acid.css`, `pixel.js`, ticker/checker, dark toggle; P0 + account/agent restyled; `tools/test_ui_e2e.mjs` |
| B — SPS + For You + explanation | **Built** | `lib/recommend.js`, APIs, Home rail, ranked Shop, Why drawer, explainer band; 80 unit + 77 API + browser checks |
| C — Wheel after onboarding + style boost | **Built** | `#/unlock` + `POST /api/wheel/unlock`, coupon, server-chosen boost, reveal with before/after arrows + movers; idempotent for seeded accounts |
| D — Two personas + reset | **Built** (reset script built; `--fresh-a`) | `tools/seed_personas.mjs`, `tools/reset_demo.py`; 0 overlap assertion; answers visible in Why drawer + Account data view |
| E — Try-on history | **API/storage built; wardrobe UI pending** | `/api/tryon/history` (5 max, no images) + per-account storage; wiring into `#/closet` is the remaining nice-to-have |
| F — Store visit booking | **Not built** (nice-to-have) | Fallback: locator + stock; say booking is next sprint |
| G — 3D turntable | **Not started** (go/no-go 2 Jan) | CSS 2.5D plan in §5.9 |
| H — PDPO consent & data control | **Built** | Onboarding consent tick-box, Account → Personalisation & privacy (toggles, counts, JSON view, reset personalisation / clear all), `/api/consent`, `/api/me/data`, `/api/me/reset`, guest→account migration |
| I — Demo readiness | **In progress** | Runbook v2, personas, plan v2.2, tests green; preflight script, backup/restore (`reset_demo.py --backup/--restore`) and deck remain |
| J — Future blueprint | Blueprint only | Unchanged |


### Epic A — Acid Grid + pixel design system (P0, 2.0–2.5 d; **built**, incl. user-requested dark mode)

| ID | Story | Est | Depends | Acceptance / evidence |
|---|---|---|---|---|
| A1 | As the team, we want Acid Grid tokens, pixel sprite and core components so every screen can adopt one visual language. | 0.5 | — | `acid.css` tokens + `pixel.js` + `pixel-sprite.svg`; buttons/chips/cards/badges/ticker/focus states; no runtime font/CDN; rollback = remove one `<link>`. |
| A2 | As a visitor, I want the P0 screens (Home, Shop, Product, Welcome, Wheel, Try-on, Closet, Stores, Assistant/Agent, Cart/Order) restyled so the demo looks like one product. | 1.0–1.5 | A1 | 1440×900 screenshots; no old purple hex on P0; pixel accents visible; existing interactions and tests unchanged. |
| A3 | As a visitor, I want the P1 pages (Login/Account, Wishlist, Feed, Messages, Notifications, Support, Forecast, Visual, Price Agent, Memory, Aesthetic, Dashboard, Share) restyled for consistency. | 0.5 | A1 | Screenshot sheet; smoke test renders each route; no layout regressions. |
| A4 | As the team, we want accessibility and responsive checks so the theme does not break usability on a projector or a narrow window. | 0.25 | A2 | Contrast pairs pass; focus ring visible; ticker pauses under reduced motion; 1024 px and 1440 px layouts acceptable. |

### Epic B — Personalisation 2.0: SPS + For You + explanation (P0, 2.5–3 d)

| ID | Story | Est | Depends | Acceptance / evidence |
|---|---|---|---|---|
| B1 | As the team, we want a pure, deterministic SPS module so ranking and explanations come from one rule set. | 1.0 | — | `lib/recommend.js` no I/O; 6 components + guards per §5.7; `test_recommendation.mjs` ≥ 20 checks pass. |
| B2 | As a returning shopper, I want my onboarding, wheel boost, wardrobe ids and attention stored on my account so the ranking reflects me, not the last visitor. | 0.5 | B1 | `userState` fields + migration; `POST /api/attention`; guest bucket; isolation test; no loss of old data. |
| B3 | As the team, we want recommendation APIs so the UI never computes scores itself. | 0.5 | B1, B2 | `GET /api/recommendations` (home/shop/compare); feedback + reset endpoints; breakdown sums; hidden/before/after; e2e ≥ 20 checks. |
| B4 | As a shopper, I want a "For you" rail on Home and a default "For you" sort in Shop with match badges and a "Why this?" drawer. | 1.0 | A2, B3 | A/B top-5 differ ≥ 3; avoided colours absent; reason chips; drawer rows = breakdown; hidden note; before→after toggle; "Not for me"; reset. |
| B5 | As a shopper, I want the explanation and empty states in EN + 繁體中文 and readable on a projector. | 0.25 | B4 | Bilingual strings; cold-start state ("Answer 10 questions…"); loading/error states; no "fake personalisation". |

### Epic C — Wheel after onboarding + style boost (P0, 1.0–1.5 d)

| ID | Story | Est | Depends | Acceptance / evidence |
|---|---|---|---|---|
| C1 | As a first-time shopper, after the 10 answers I want a finish-and-unlock step with the style wheel so the questionnaire ends with a reward. | 0.5 | A2 | `#/welcome` → finish-and-unlock → spin; skip/close works; existing `#/survey` flow still works. |
| C2 | As the team, we want the wheel outcome chosen server-side and stored as a coupon + style boost so the reward is fair and visibly changes the ranking. | 0.5 | B2, C1 | `POST /api/wheel/unlock`; outcome server-chosen; `preferences.wheelBoost`; existing coupon issuance; test: boost changes order by ≥ 1 position and reason cites it. |
| C3 | As a shopper, I want "Just refreshed for you" rank arrows so I can see the wheel changed my picks. | 0.25 | B4, C2 | `GET /api/recommendations?compare=1`; arrows from real diff; coupon applies at cart; cost/odds note visible. |

### Epic D — Two personas: Chloe and Marco (P0, 0.5–1 d)

| ID | Story | Est | Depends | Acceptance / evidence |
|---|---|---|---|---|
| D1 | As the presenter, I want two seeded accounts with different answers, wardrobes, wheel boosts and behaviour so I can prove personalisation side by side. | 0.25 | B2, C2 | `tools/seed_personas.mjs` idempotent; accounts `chloe@smartmall.demo` / `marco@smartmall.demo` (pwd `DemoPersona1234`); prints each top 5 from the API. |
| D2 | As an evaluator, I want to see each persona's answers so the ranking is traceable to data. | 0.25 | B4, D1 | Profile/answers view (or Why drawer summary); runbook lists answers; B pre-seeded, A fresh for the live onboarding. |
| D3 | As the presenter, I want a clean reset/re-seed so rehearsals and the demo start from the same state. | 0.25 | D1 | `tools/reset_demo.py --personas`; repeatable top-5; no test accounts/social left. |

### Epic E — Try-on history (P1 nice-to-have, 0.5 d)

| ID | Story | Est | Depends | Acceptance / evidence |
|---|---|---|---|---|
| E1 | As a shopper, I want my last five try-ons in the wardrobe so the journey continues after the fitting room. | 0.5 | B2, A2 | Per-account `tryonHistory` (garment id + time + mode; no images); wardrobe section; delete; API tests; no entry when CatVTON offline. **Cut if behind by 31 Dec; fallback = saved items + style profile.** |

### Epic F — Store visit booking (P1 nice-to-have, 1.0 d)

| ID | Story | Est | Depends | Acceptance / evidence |
|---|---|---|---|---|
| F1 | As a shopper, I want to reserve a store visit for an item in stock and get a demo booking code. | 1.0 | A2 | `lib/bookings.js`; valid store/slot/stock; code `SMV-XXXX`; notification; cancel; labels "demo reservation — not a live merchant system"; tests. **Cut if behind by 31 Dec; fallback = locator + stock + pickup slide.** |

### Epic G — 3D turntable preview (P2 stretch, 2.0–4.0 d, go/no-go 2 Jan)

| ID | Story | Est | Depends | Acceptance / evidence |
|---|---|---|---|---|
| G1 | As the team, we want a go/no-go prototype of a 2.5D turntable from a VTON result so we can judge the wow-factor honestly. | 1.0 | A2 | CSS 2.5D: layered card, drag ±35°, presets, auto-rotate optional; labelled "3D preview (2.5D)". |
| G2 | As a shopper, I want to rotate the look on the try-on result to see the silhouette from more angles. | 0.5–1.0 | G1 | Entry on result; pointer/touch; ≥ 30 fps; 2D fallback; reduced motion respected; no new GPU load. |
| G3 | As the team, we want an honest fallback and a future blueprint if 3D does not make the cut. | 0.5 | G1 | Go/no-go 2 Jan; on no-go, 2D result + deck slide; optional camera rotation only if G1–G2 are done and easy. |

### Epic H — PDPO consent and data control (P1, 0.5 d)

| ID | Story | Est | Depends | Acceptance / evidence |
|---|---|---|---|---|
| H1 | As a shopper, I want to see what personal data is used, change consent, reset personalisation and clear my try-on history. | 0.5 | B2 | Consent flags; `GET /api/me/data`; reset; delete history; plain-language EN/zh copy; screenshots in account page. |

### Epic I — Demo readiness (P0, 1.5–2.0 d)

| ID | Story | Est | Depends | Acceptance / evidence |
|---|---|---|---|---|
| I1 | As the presenter, I want one pre-flight command and a backup/restore so a failed step cannot sink the demo. | 0.25 | all | `tools/demo_preflight.py` reports health/counts/personas/state; backup + restore; fallback screenshots folder. |
| I2 | As the presenter, I want the runbook updated for Acid Grid, personas, new numbers and fallback lines. | 0.5 | all | `DEMO_RUNBOOK.md` v2; account card; 8-min script; 5-min cut; fallback table. |
| I3 | As the team, we want the full test suite green and the docs/counts updated. | 0.5 | all | Full run; counts updated; README/plan/FAQ/weekly report consistent; `git status` clean. |
| I4 | As the team, we want the deck's evidence numbers pulled from real runs. | 0.5 | I3 | Numbers table: tests, NDCG, MAPE (refreshed), CLIP Recall, agent checks, catalogue 107, A/B 0 participants. |
| I5 | As the team, we want the synthetic price history refreshed before the demo. | 0.25 | — (~4 Jan) | `build_price_history.py` + Prophet restart + `eval_forecast.py`; update numbers if changed; labels stay. |

### Epic J — Future blueprint (no build)

Real-time camera → 3D digital twin; true 3D garment reconstruction; live merchant booking; real price feeds; friend graph; production payments. Presented on the roadmap slide only.

## 6.4 Schedule (17 Dec 2026 → 8 Jan 2027)

| Period | Dates | Focus | Done when |
|---|---|---|---|
| **Week 1** | Thu 17 – Wed 23 Dec | A1, A2 (P0 screens), B1–B5, C1–C3, D1–D3 | **M1 (23 Dec):** on `:3000`, Chloe and Marco log in; A/B For You rails differ; Why drawer works; wheel unlock → refreshed picks; P0 screens in Acid Grid. Commit + screenshots. |
| **Christmas break** | Thu 24 – Sun 27 Dec | Rest / light buffer only | — |
| **Week 2** | Mon 28 Dec – Sat 2 Jan | A3 (P1 pages), H1, E1, F1 (only if comfortable), G1 prototype, I1 pre-flight; **2 Jan go/no-go** | **M2 (30 Dec):** core complete + nice-to-have decision. **M3 (2 Jan):** 3D go/no-go; feature freeze for new work. |
| **Week 3** | Sun 3 – Tue 5 Jan | G2–G3 (only if go), I2–I5, polish, full tests, runbook, deck evidence, forecast refresh; **freeze 5 Jan** | **M4 (5 Jan):** build frozen; tests green; docs/deck numbers ready. |
| **Rehearsal** | Wed 6 Jan | **Two-presenter full 20-min run** (slides + 8-min demo + 4-min Q&A drill) twice; fix blockers only; stop-the-line list | **M5 (6 Jan):** rehearsal passed; handovers, fallback kit and Q&A owners verified. |
| **Spare** | Thu 7 Jan | Buffer; small copy/visual fixes; final backup & pre-flight | Demo state backed up; cards printed. |
| **Demo** | Fri 8 Jan | Deliver | — |

## 6.5 Milestones and gates

| Gate | Date | Pass condition | If not met |
|---|---|---|---|
| **M1 — Personalisation demoable** | 23 Dec | SPS + For You + Why + wheel boost + Chloe/Marco work end-to-end on P0 screens; tests for B/C/D pass | Drop P1 theme pages and both nice-to-haves immediately; focus only on core + theme P0 |
| **M2 — Core complete / nice-to-have decision** | 30 Dec | P0 theme done; all core tests green; decide E/F in/out based on remaining days + machine comfort | Cut E/F per fallbacks; keep 3D decision on 2 Jan |
| **M3 — 3D go/no-go** | 2 Jan | A 2.5D turntable demoable in ≤ 2 more hours of polish, ≥ 30 fps, labelled, with fallback | No-go: keep 2D; deck shows blueprint; do not start camera work |
| **M4 — Freeze** | 5 Jan | Feature freeze; 380+ checks green; runbook + deck numbers + fallback kit ready; demo state backed up | Freeze functionality anyway; fix only demos and tests on 6–7 Jan |
| **M5 — Rehearsal** | 6 Jan | 8-min run completed twice within time; all fallback lines rehearsed | Cut optional demo beats (3D, history, booking) and use the 5-minute cut |

## 6.6 Effort summary

| Workstream | P0 core | P1 | P2 | Notes |
|---|---|---|---|---|
| Theme (A) | 1.5–2.0 d (A1–A2) | 0.5–0.75 d (A3–A4) | — | Token layer limits risk |
| Personalisation (B) | 2.5–3.0 d | — | — | Highest-value + highest-logic risk |
| Wheel (C) | 1.0–1.5 d | — | — | Reuses existing wheel/coupon |
| Personas (D) | 0.5–1.0 d | — | — | Seeder + answers view |
| Nice-to-haves (E, F) | — | 1.5 d | — | Only if comfortable |
| Consent (H) | — | 0.5 d | — | P1 but quick |
| 3D (G) | — | — | 2.0–4.0 d | Go/no-go 2 Jan |
| Demo readiness (I) | 1.5–2.0 d | — | — | Pre-flight, runbook, tests, deck data, forecast |
| **Total** | **≈ 7.0–9.5 d** | **≈ 2.5–2.75 d** | **2–4 d** | Available ≈ 13–15 d → **3–5 d buffer/cut room** |

## 6.7 Definition of Done (every story)

1. Code merged on a feature branch; small, descriptive commits; no unrelated changes.
2. Acceptance criteria in the story met; **new tests** added and existing tests green.
3. EN + 繁體中文 copy where the UI is bilingual; demo/synthetic labels present.
4. Per-account isolation / validation / fallback verified where applicable.
5. Manual happy-path + one failure-path check; screenshot saved for the demo evidence folder.
6. Docs touched if behaviour or counts changed (`README.md`, `DEMO_RUNBOOK.md`, `FYP_PRODUCT_PLAN.md`, `report_faq.json`).
7. No new runtime dependency, no CDN, no paid API, no generated imagery, no invented numbers.

## 6.8 Daily rhythm and risk triggers

- **Daily (15 min):** run `tools/verify_clothes50.py` + the new epics' tests; update a one-line status (done / next / blocked); check M-gate countdown.
- **Triggers:**
  - *23 Dec M1 not met* → cut P1 theme + E/F; keep 3D decision as planned.
  - *Any core test red for > 1 hour* → stop feature work; fix or revert that story; no half-built UI on the demo path.
  - *Machine lag / VRAM contention* → run demo flow with services sequential; if still unstable, skip 3D and keep photo VTON only.
  - *Theme breaking a view* → revert that view to `styles.css` default; do not block core features on visual polish.
  - *A build step "almost works" for > 1 day* → cut it (nice-to-have rule) and use the fallback line.

## 6.9 Test plan and commands

```powershell
# unit / API / e2e (run from the repo root; services up)
.venv\Scripts\python.exe tools\test_recommend_e2e.py
.venv\Scripts\python.exe tools\test_wheel_boost_e2e.py
.venv\Scripts\python.exe tools\test_persona_seed_e2e.py
.venv\Scripts\python.exe tools\test_acid_ui_e2e.py
node tools\test_recommendation.mjs
node tools\test_onboarding_rank.mjs
node tools\test_router_llm.mjs 11435          # with tools/mock_llm_server.py
.venv\Scripts\python.exe tools\verify_clothes50.py

# regression (existing 332 Python + 35 Node + 6 SSE + 9 Mail)
.venv\Scripts\python.exe tools\test_site_regression.py
.venv\Scripts\python.exe tools\test_storefront_e2e.py
.venv\Scripts\python.exe tools\test_userstate_e2e.py
.venv\Scripts\python.exe tools\test_agent_e2e.py
.venv\Scripts\python.exe tools\test_tryon_e2e.py
# … plus stores, auth, survey, forecast, visual, social, experiment, aesthetic, widget/:3100, analytics/:3100

# demo operations
.venv\Scripts\python.exe tools\clean_test_accounts.py
node tools\seed_personas.mjs
.venv\Scripts\python.exe tools\demo_preflight.py
```

- **Targets:** ~380–400 total checks (from 332 baseline + new suites); 0 failures; documented exceptions only (e.g., `test_clip_search` is an eyeball benchmark, 9/10 threshold pass).
- **Evidence captured for the deck:** test counts, A/B top-5, why breakdown, wheel rank change, SPS unit outputs, latency, CLIP index, forecast eval, VTON timing.

## 6.10 Deliberately out of scope for 8 Jan

True 3D garment reconstruction; real-time camera-driven mirror; generative video try-on; live merchant booking; live market price feeds; friend graph/group voting analytics; production payment/fulfilment; OAuth/email verification; mobile-native app; large-scale A/B with real participants. All appear on the roadmap/future slide, clearly separated from what is live.

# 7. Presentation Deck Outline

## 7.1 Format, presenters and timing

- **Format (confirmed 16 Dec):** **two presenters**, **~20 minutes total including Q&A**. Target split: **presentation ≈ 16:20** (opening slides 4:20 + **8:00 live demo** + closing slides 3:40) + **Q&A ≈ 3:40**, hard stop at **20:00**. If the panel runs long on questions, the cut list in §7.5 protects the close.
- **Deck:** 16:9; **14 main slides + 7 appendix slides**; ≈ 6:40 of slide time + 8:00 demo. Every slide has an **owner** and a scripted handover.
- **Presenters:**
  - **Speaker A — Product, personalisation & evidence:** problem, one-sentence product, SPS logic, the "learns you / explains" part of the demo, wardrobe + chatbot, trust ledger, evidence, close. **Owns the timer and the Q&A lead.**
  - **Speaker B — Experience, engineering & AI:** baseline→new, Acid Grid + pixel design, the "contrast / try / close the loop" part of the demo, architecture, try-on/3D/future, price/store, risks & tradeoffs. **Owns the fallback triggers** (if a service misbehaves, B calls it; A keeps the story).
  - **Demo mouse ownership:** A drives 0:00–2:40; B drives 2:40–5:00; A drives 5:00–6:00; B drives 6:00–7:05; A drives 7:05–8:00. Passes are scripted ("I'll take the mouse for the try-on").
- **Visual system:** Acid Grid + pixel accents — `#F5F1E6` paper, `#0B0B0B` ink, `#D8FF3E` lime, `#2E4BFF` blue, `#FF5A26` orange; chunky 2–3 px borders, offset shadows, mono labels, pixel stars/checker rules; real screenshots and real catalogue photos. Every synthetic/demo claim carries a visible tag ("DEMO DATA", "AI-GENERATED", "A/B: 0 PARTICIPANTS", "2.5D", "BLUEPRINT", "NICE-TO-HAVE").
- **Slide rule:** one idea per slide; ≤ 35 words of body text; numbers in big mono; no paragraphs; speaker notes carry the detail.
- **Q&A rule:** A answers first on product/personalisation/evidence; B answers first on design/architecture/try-on/privacy; either may add one sentence. If a number was not measured: say so and point to the limitation/roadmap — never improvise a figure.
- **Backup:** PDF export of the deck on the laptop and on a USB stick; screenshots of every critical demo step; one printed A4 runbook with accounts, URLs, handovers, fallback lines and the timer.

## 7.2 Deck at a glance (with owners and clock)

| # | Slide | Owner | On-slide content | Clock | Time |
|---|---|---|---|---|---|
| 1 | Title | **A** | SmartMall — *Personalisation you can see, try and trust* · FYP final demo · 8 Jan 2027 · names | 0:00–0:20 | 0:20 |
| 2 | The problem | **A** | 5 friction cards: generic rankings · fit/look uncertainty · opaque logic · price timing · online↔store + photo privacy | 0:20–1:05 | 0:45 |
| 3 | The product | **A** | One sentence + 4 pillars: Learn · Explain · Try · Close the loop | 1:05–1:45 | 0:40 |
| 4 | Baseline → 8 Jan | **B** | Left: live 16 Dec (107 items, 26 views, AI stack, 332+ checks) · Right: new (theme, SPS+For You+why, wheel boost, personas, [nice], [last] 3D) | 1:45–2:25 | 0:40 |
| 5 | Design direction | **B** | Acid Grid + pixel screenshot; 5 swatches; "one of 5 directions explored" | 2:25–3:00 | 0:35 |
| 6 | Personalisation, explained | **A** | SPS 100-pt bar + Chloe/Marco top-5 + "Because you chose… / 17 hidden" | 3:00–4:20 | 1:20 |
| 7 | **Live demo** | **A + B** | Cue card: 4 beats, timer, beat owners, fallback lines | 4:20–12:20 | **8:00** |
| 8 | Under the hood | **B** | Architecture diagram (browser → Node → local CLIP/Prophet/CatVTON/Ollama); no cloud; fallbacks row | 12:20–13:05 | 0:45 |
| 9 | Try-on, 3D, future mirror | **B** | Real CatVTON before/after + AI label; 2.5D turntable or blueprint; live-mirror blueprint strip | 13:05–13:40 | 0:35 |
| 10 | Price timing & store loop | **B** | Forecast chart + demo-series label; store stock; booking (if built) or locator + pickup | 13:40–14:10 | 0:30 |
| 11 | Trust and honesty | **A** | 3-column ledger: Real & live / Demo & synthetic / Not claimed | 14:10–14:55 | 0:45 |
| 12 | Evidence | **A** | NDCG 0.694 vs 0.620 · 10-question knee · wheel HK$3.92–5.36 · CLIP R@5 100% · MAPE 0.34% (demo) · 67 agent checks · ~380–400 tests · **A/B 0 participants** | 14:55–15:30 | 0:35 |
| 13 | Risks & tradeoffs | **B** | 4 cards: scope vs time · local vs cloud · explainable vs black-box · 3D vs core | 15:30–15:55 | 0:25 |
| 14 | Roadmap & close | **A** | Next: A/B 15–25 participants · real price feed · true 3D/real-time · live booking · friend graph · PDPO review; 3 takeaways; thank you | 15:55–16:20 | 0:25 |
| — | **Q&A** | **A leads, B tech** | Appendix tabs ready: SPS detail · fallbacks · tests · licences · wheel economics · future architecture · Q&A map | 16:20–20:00 | 3:40 |
| A–G | Appendix | both | See §7.8 | as needed | — |

**Total = 20:00** (presentation 16:20 + Q&A 3:40). If Q&A starts late, end the presentation at 16:20 regardless.

**Scripted handovers (say these; rehearse them):**

| When | From → To | Line |
|---|---|---|
| 1:45 (after S3) | A → B | "That's the product. [B] will show what was already live and what we added for this demo." |
| 3:00 (after S5) | B → A | "Now [A] will show how the ranking actually works — and why it can explain itself." |
| 4:20 (into demo) | A → A | "[A]: "Let me show you rather than tell you." (A drives) |
| 6:40 demo clock (after A onboarding) | A → B | A: "I'll hand over to [B] for the contrast and the fitting room." |
| 9:20 demo clock (after forecast) | B → A | B: "Back to [A] for the wardrobe and the assistant." |
| 10:20 demo clock (after chatbot) | A → B | A: "[B] will show the friend feedback and the store loop." |
| 11:25 demo clock (after store) | B → A | B: "Over to [A] for the recap." |
| 12:20 (back to slides) | A → B | A: "That was the four beats. [B] will show how it's built." |
| 14:10 (after S10) | B → A | B: "[A] will be straight with you about what is real and what isn't." |
| 15:30 (after S12) | A → B | A: "[B] will take the risks and tradeoffs." |
| 15:55 (after S13) | B → A | B: "[A] will close with where this goes next." |

## 7.3 Slide-by-slide outline and speaker notes

### 1 · Title — A (0:20)
- **On slide:** SmartMall — *Personalisation you can see, try and trust.* FYP final demonstration · 8 Jan 2027 · Speaker A & Speaker B · supervisor.
- **A:** "SmartMall doesn't just say 'recommended for you'. It shows the receipt — why each item is here; it lets you try it on privately; it says when to buy; and it closes the loop to a store. We'll show it live in about four minutes, then be straight about what's real and what isn't."

### 2 · The problem — A (0:45)
- **On slide:** ① Generic rankings — same list for everyone ② Fit & look uncertainty — returns ③ Opaque logic — "why this?" has no answer ④ Price timing — wait or buy? ⑤ Online ↔ store gap + photo privacy worries.
- **A:** "Hong Kong shoppers face dense choice in small flats, with high return friction and a mix of online and in-store behaviour. Today's personalisation mostly hides its reasons and stops at the cart. We treated those five frictions as the design brief."

### 3 · The product — A (0:40)
- **On slide:** One sentence + **Learn** (10 answers + wheel + behaviour) · **Explain** ("Because you chose Minimal + Classic and Navy") · **Try** (local CatVTON + 2.5D preview, last) · **Close the loop** (forecast + store stock/visit).
- **A:** "Four beats, one journey. Every number on screen comes from a tool, not from a language model. Our contribution is the explainable personalisation, the local privacy-first try-on and the honest way the whole thing is evaluated."

### 4 · Baseline → 8 Jan — B (0:40)
- **On slide:** **Live 16 Dec:** 107 products (57 + 50 new clothes & trousers), 26 views, CatVTON (17 garments, 10 sample people), Prophet (40 demo series), CLIP (105 indexed), 67-check agent (Aesrec, travel, survey, friend feedback), social + SSE, accounts, 332+ tests. **New for 8 Jan:** Acid Grid + pixel theme; SPS + For You + why; wheel boost; Chloe/Marco; [nice-to-have] try-on history, store booking; [last] 2.5D turntable.
- **B:** "This is not a prototype from scratch. There was already a working shop; we added the personalisation layer, the visual direction, and 50 real products so the ranking had something to rank. Everything on the left is live; the orange tags are demo or future."

### 5 · Design direction — B (0:35)
- **On slide:** Acid Grid + pixel screenshot (Shop + Why drawer); 5 swatches; "5 directions explored".
- **B:** "We explored five directions — editorial, glass, blush, gold and neo-brutalist. Acid Grid + pixel won: it's legible on a projector, feels like streetwear, makes the explanation panels feel branded, and the pixel details give it a memorable identity. It's applied through a reversible theme layer, so the demo path was never at risk."

### 6 · Personalisation, explained — A (1:20)
- **On slide:** SPS bar (Style 30 · Colour 20 · Occasion 15 · Budget 10 · Wardrobe 10 · Behaviour 15) + Chloe/Marco top-5 + quote "Because you chose… / 17 hidden".
- **A:** "A 100-point additive rule: style tags, palette, occasions, budget, wardrobe gaps, recent attention. Avoided colours are a hard filter; owned items are excluded; the same inputs always give the same order. Chloe is minimal/office/navy; Marco is street/weekend/black — watch what happens in the demo. Every reason in the drawer comes from the same breakdown that produced the score; if the numbers change, the explanation changes."

### 7 · Live demo — A + B (8:00)
- **On slide:** Cue card with the 4 beats, the clock, who owns each beat, and the three fallback lines.
- **Run:** the storyboard in §2 with the two-person split in §7.4. Open on Home; A onboarding + wheel + For You + Why; B takes over for Marco contrast, VTON (Chloe's window), 3D (if built), forecast; A wardrobe + history + chatbot; B friend feedback + live notification + store; A recap + honesty; back to S8 at 12:20.
- **A/B honesty lines (recap):** "A/B has 0 real participants — we're showing mechanism, not lift"; "price history is synthetic and labelled"; "booking is a demo record"; "try-on is AI-generated"; "3D is a 2.5D preview built last, or a blueprint".

### 8 · Under the hood — B (0:45)
- **On slide:** Architecture at a glance (browser → Node + JSON + local CLIP/Prophet/CatVTON/Ollama); row: "no cloud · no paid API · no generated imagery"; labels "SPS < 10 ms for 107 items" · "fallbacks: colour · linear · overlay · rules · 2D".
- **B:** "A small local stack: a zero-dependency Node server with a JSON store, and four local AI services. The personalisation rule lives in the Node tier so it's deterministic and testable; the AI tier is decoupled so the shop keeps working when a model is down — colour search, linear forecast, overlay try-on, rules fallback. Photos go only to localhost; nothing is uploaded."

### 9 · Try-on, 3D, future mirror — B (0:35)
- **On slide:** Real CatVTON before/after (person-01 + p001) with "AI-GENERATED · 20 steps · ~20 s · local"; 2.5D turntable frame or "BLUEPRINT"; future strip "Live mirror = webcam motion → 3D, on-device, blueprint".
- **B:** "CatVTON runs locally in about 20 seconds and is labelled as AI-generated. We attempted a 2.5D turntable last — that's a preview, not true 3D reconstruction. A real-time mirror is our future blueprint: on-device motion signal, no frames uploaded, latency target under 300 ms."

### 10 · Price timing and the store loop — B (0:30)
- **On slide:** Forecast card with buy/wait advisory + "DEMO SERIES · MAPE 0.34%" label; store stock rows; "reserve a visit (nice-to-have)" or "locator + stock + pickup"; label "demo booking".
- **B:** "Prophet models the Greater-China sale calendar — Double 11, Black Friday, Christmas, New Year, CNY, summer, Mid-Autumn. It's synthetic demo history, clearly labelled; the benchmark is a holdout, not live market accuracy. Store data is a demo dataset; the design shows how online → visit would work."

### 11 · Trust and honesty — A (0:45)
- **On slide (3 columns):** **Real & live:** 107 products with credits; SPS + explanations; local CatVTON; Prophet demo forecast; CLIP; tool-sourced agent; accounts; social; tests. **Demo / synthetic:** price history, store stock, booking record, sample people, **A/B 0 participants**. **Not claimed:** true 3D reconstruction, real-time video try-on, live merchant booking, live price feeds, production payment, legal PDPO certification.
- **A:** "The fastest way to lose trust in a demo is to overclaim. Black/blue is live; orange is demo or future; we say the A/B has zero real participants; and we don't claim legal certification or live market accuracy. That boundary is a design decision, not an apology."

### 12 · Evidence — A (0:35)
- **On slide:** 107 items (84 apparel, 34 subcategories; 50 added 16 Dec) · 105 CLIP-indexed · NDCG@5 **0.694** vs **0.620** baseline · 10 questions = knee · wheel cost **HK$3.92–5.36**, break-even +2.68 pp at HK$200 · CLIP Recall@5 **100%** (34-photo probe) · forecast MAPE **0.34%** (40 synthetic series, holdout) · agent **67 checks** · router **13/13** · ~**380–400** total checks · **not measured:** real-user lift (A/B 0 participants; 15–25 planned).
- **A:** "Mechanism evidence is strong and reproducible: the ranking changes with answers, explanations match scores, tests cover the rules. User lift is not measured yet — zero real A/B participants — and we say so. The next study is 15–25 participants."

### 13 · Risks & tradeoffs — B (0:25)
- **On slide:** 4 cards: scope vs time → cut order + gates · local vs cloud → privacy/zero cost vs latency · explainable rule vs black-box accuracy → trust/determinism vs ML lift · 3D wow vs core → built last, 2 Jan gate.
- **B:** "We protected the personalisation proof and the honesty boundary. 3D and bookings were optional; the cut order was agreed up front; and demo-state contamination was handled with seed, reset and pre-flight — the risk matrix and tradeoff table are in the report."

### 14 · Roadmap & close — A (0:25)
- **On slide:** 8 Jan (this demo) → next: A/B 15–25 participants · real price feed · true 3D/real-time digital twin · live merchant booking · friend graph · production auth/PDPO review. Three takeaways: ① Personalisation must show its receipt ② Local AI makes try-on private and demo-able ③ Honest labels are a feature. Thank you + questions.
- **A:** "If you remember three things: show the receipt, keep the photo local, and label what is real. Thank you — we're happy to take questions; [B] has the architecture and AI details, I'll take personalisation and evidence."

### Appendix slides (prepared, shown on demand)

| Slide | Content | Owner |
|---|---|---|
| A | SPS scoring detail + worked example (Chloe vs Marco) + boundary cases | A |
| B | Demo fallback map (service → fallback → line) | B |
| C | Test inventory & counts (Python / Node / SSE / Mail + new suites) | A |
| D | Data & licences: Myntra source, CatVTON CC BY-NC-SA 4.0, model licences, 50-item batch & review | B |
| E | Wheel economics & benchmarks (cost per spin, break-even, NDCG, 10-question knee) | A |
| F | Future architecture: real-time camera → 3D digital twin (on-device, no upload, blueprint) + true 3D options | B |
| G | Q&A map (the 14 questions in §7.6 with owners) | both |

## 7.4 Demo split between the two presenters (8:00, clock starts at 4:20 on the master timer)

| Demo clock | Beat | Mouse | Speaker | Notes / handover |
|---|---|---|---|---|
| 0:00–0:35 | Hook + landing | A | **A** | Point to the ticker, "For you" rail, first-visit banner. |
| 0:35–1:20 | Chloe onboarding (10 answers) | A | **A** | Answer live; mention per-account storage. |
| 1:20–2:05 | Wheel + For You reveal + Why drawer | A | **A** | "Because you chose… / 17 hidden"; open the drawer. |
| 2:05–2:40 | Login + deeper survey (short) | A | **A** | Consent + privacy toggles; keep to 30 s. |
| 2:40–3:15 | Marco contrast (side by side) | B | **B** | "I'll take over for the contrast." B drives; show B's answers + his For You. |
| 3:15–4:05 | VTON on Chloe's coat | B | **B** | AI label, ~20 s, before/after, privacy/delete. |
| 4:05–4:30 | 3D preview (if built) or blueprint | B | **B** | "Built last; go/no-go 2 Jan; 2D fallback." |
| 4:30–5:00 | Price forecast | B | **B** | Wait/buy advisory; demo-history label; benchmark. |
| 5:00–5:30 | Wardrobe + try-on history | A | **A** | "Back to [A]." History if built; style profile. |
| 5:30–6:00 | AI chatbot + follow-up | A | **A** | "有冇適合返工嘅外套？" → "第二件有咩碼？"; tool-sourced facts. |
| 6:00–6:35 | Friend feedback + live notification | B | **B** | "Over to [B]." Confirm gate; live bell; reply; owner notified. |
| 6:35–7:05 | Store stock + reserve (or locator) | B | **B** | Demo label; fallback line if booking not built. |
| 7:05–7:25 | Recap the four beats | A | **A** | "Over to [A]." Learned → explained → tried → closed loop. |
| 7:25–8:00 | Honesty line + hand back | A | **A + B** | A: A/B 0 participants, synthetic data, 2.5D/demo labels; B: one line on architecture; back to S8 at 12:20. |

**Balanced speaking:** A ≈ 4 min 35 s, B ≈ 3 min 25 s of the demo; A also owns slides 1–3, 6, 11–12, 14; B owns 4–5, 8–10, 13.

## 7.5 Short versions and cut list

- **20:00 (default):** the plan above — 16:20 presentation + 3:40 Q&A.
- **If the panel wants more Q&A (e.g., 6 min):** cut S4 to 20 s and S5 to 20 s (B), drop S10 (B), merge S13 into S14; frees ~1:40.
- **If the demo runs long:** use the 5-minute cut from §2.6 (onboarding → wheel + reveal → B contrast → VTON → chatbot follow-up → friend notification → store + close); drop wardrobe, 3D, forecast, deeper survey.
- **10-minute total (5 min slides + 5 min demo, no separate Q&A):** 1, 2, 3, 6, 7 (5-min demo), 8, 11, 14 — A/B split as above.
- **6-minute slides-only (if demo is moved to Q&A or fails):** 1, 2, 3, 6, 5 (screenshot), 8, 12, 11, 14 — with a 30-second "what you would see" narration; fallback screenshots on stand-by.
- **2-minute elevator:** problem → one sentence → SPS + receipt → VTON + privacy → honest limits → thank you.

## 7.6 Q&A preparation (with owners)

| # | Likely question | Owner | Short answer | Evidence |
|---|---|---|---|---|
| 1 | Why these weights? | A | Additive, legible, tunable; each term has a stated rationale; goal is explainability at demo scale. | §4.2, §5.7, unit tests |
| 2 | Why not collaborative filtering / an LLM ranker? | A | Cold start, explainability, reproducibility; 0 real users makes CF fitting noise; the LLM only routes intent, never scores or supplies numbers. | §4, §8 tradeoffs |
| 3 | Is NDCG 0.694 real? | A | Offline benchmark on our own eval set, not live users; 10-question knee; baselines documented. | `tools/bench_personalisation.py` |
| 4 | What does the A/B prove? | A | Framework (3 arms) is built; mechanism evidence only; **0 real participants**; 15–25 planned. | §4.5, §11 |
| 5 | Why local models instead of cloud? | B | Privacy (photo stays local), zero cost, offline demo, decoupled AI tier; latency acceptable (~20 s VTON, 8–24 ms CLIP). | §5.2, §8 |
| 6 | What if a service is down? | B | Explicit fallbacks: colour search, linear forecast, overlay try-on, rules router, 2D result; never fabricated output. | §5.3, §5.10, Appendix B |
| 7 | Is the photo data PDPO-safe? | B | Local processing, not persisted; consent flags; data view/reset/delete; caps; no sensitive inference; not legal advice. | §5.10, account page |
| 8 | Why is price history synthetic? | B | No free live HK feed; synthetic series carries real sale-calendar structure; labelled; holdout evaluated; real feed is future. | README forecast, S10 |
| 9 | Is the store booking real? | B | No — demo reservation with a code; locator/stock/pickup are the grounded parts; live merchant integration is future. | §3.13, runbook |
| 10 | Why 50 more products? | A | Personalisation needs variety; real photos from the same Myntra source; catalogue 107; 5 photos replaced, 2 colour labels corrected. | README, `tools/verify_clothes50.py` |
| 11 | Is the VTON result real? | B | Yes — local CatVTON, 20 steps, ~20 s on RTX 4070; AI-labelled; not a video; offline falls back honestly. | `tools/test_tryon_e2e.py` |
| 12 | What is actually 3D? | B | Only the 2.5D turntable preview if built; true 3D and live mirror are blueprint/future. | §5.9, S9, Appendix F |
| 13 | What did you build vs libraries? | A | CatVTON, Prophet, Marqo-FashionSigLIP, Ollama are models; contribution = product design, SPS/explainability, integration, local privacy architecture, guardrails, catalogue, evaluation. | README, report |
| 14 | What would you do with more time? | A | A/B with real participants; real price feed; true 3D/real-time; live booking; friend graph; PDPO review. | S14, roadmap |

**Answer protocol:** A leads Q1–4, 10, 13–14; B leads Q5–9, 11–12; if the other has a useful detail, they add **one sentence**; if not measured → "we didn't measure that; it's in the limitations / next study." Never invent a figure under pressure.

## 7.7 Rehearsal checklist (6 Jan — both presenters)

- [ ] Full 20-minute run twice with timer: slides → demo → closing → simulated 4-minute Q&A.
- [ ] Handovers rehearsed (the 11 lines in §7.2); mouse passes rehearsed; no talking over each other.
- [ ] Demo state seeded + backed up; fresh incognito for Chloe; Marco pre-seeded; test accounts/social clean.
- [ ] Services up and warmed; fallback screenshots open in a second tab; B knows the restart commands.
- [ ] 5-minute demo cut and all fallback lines rehearsed; A can carry the story if a service fails.
- [ ] Appendix slides ready; each presenter has opened the ones they own (A: A, C, E; B: B, D, F).
- [ ] Q&A drill: 6 hardest questions from §7.6 with owners; 30-second answers; one-sentence add-ons.
- [ ] PDF backup + USB stick + one-page runbook printed (accounts, URLs, handovers, fallback lines, timer).
- [ ] Projector/resolution tested at 1440×900 and 1920×1080; timer visible to both presenters.

## 7.8 Presentation logistics

- **Files:** deck `reports/SmartMall FYP Deck (8 Jan).pptx` (or Google Slides), PDF export, fallback screenshots folder, one-page runbook; everything also in Drive → `FYP/Presentation/` and `FYP/Demo backups/`.
- **Roles on the day:** A carries the clicker for slides 1–6 and 11–12, 14; B for 4–5 and 8–10, 13; during the demo follow the mouse table in §7.4. A watches the clock at 4:20 / 12:20 / 16:20 and signals B with a nod at each handover.
- **Late/absent question protocol:** if a question is about a number not in the deck and not measured, answer honestly and offer to follow up; do not guess. If the demo environment fails, say so immediately, switch to fallback screenshots, and continue the story; Q&A can then cover the architecture in depth.

---

# 8. Risk and Tradeoff Matrix

## 8.1 How to read this

- **Likelihood / Impact:** H = high, M = medium, L = low. **Score** = L × I with H=3, M=2, L=1 (9 = act now; 4–6 = plan + monitor; ≤ 3 = accept/monitor).
- **Owner:** Lead (the FYP author) for everything; "Dev" is the same person during build.
- **Review cadence:** this register is reviewed at every gate — **M1 23 Dec, M2 30 Dec, M3 2 Jan, M4 5 Jan, M5 6 Jan** (see §6.5). A risk that becomes an issue moves to the "contingency" column immediately.
- **Principle:** protect the **core story** (explainable personalisation + wheel + personas + honest evidence) and the **honesty boundary**; treat 3D and bookings as optional.

## 8.2 Risk register

| ID | Risk | Area | L | I | Score | Mitigation | Contingency / fallback | Trigger |
|---|---|---|---|---|---|---|---|---|
| **R1** | **Scope exceeds the ~13–15 available days** (theme + SPS + wheel + personas + niceties + 3D) | Time | H | H | **9** | Epic order P0→P1→P2; milestone gates; 3–5 d buffer; confirmed cut order; freeze 5 Jan | Cut P1 theme pages → store booking → try-on history → 3D; use 5-min demo cut; keep core intact | M1 23 Dec |
| **R4** | **Demo state contaminated** (test accounts, stale social, dirty onboarding, old notifications) | Demo | M | H | **6** | Backup/restore `data/`; `reset_demo.py`; no test runs during demo; fresh incognito A; personas seeded; pre-flight checklist | Restore backup; fall back to screenshots/recording; reset live if time allows | Pre-flight / 6 Jan |
| **R5** | **Persona isolation incomplete** — B inherits A's wardrobe/attention or both show similar lists | Product | M | H | **6** | Per-account preferences, attention, wardrobeIds; A/B diff test (≥3 of top 5 differ); seed script; compare=1 | Demonstrate via onboarding switch + pre-captured A/B; restrict claim to ranking/explanation layer; note agent uses shared demo profile | M1 23 Dec |
| **R8** | **Evidence overclaim** — A/B, forecast accuracy or 3D framed as more than it is | Ethics / Reputation | M | H | **6** | Honesty ledger slide; 0-participant statement; synthetic labels; mechanism-vs-lift wording; Q&A table | Correct immediately when asked; point to appendix; never argue with the data | Slide 11–12 review |
| **R2** | **3D turntable eats time / GPU / attention** | Tech / Time | M | M | **4** | CSS 2.5D approach; timebox 1 day prototype; go/no-go 2 Jan; no extra model; labelled preview | No-go → 2D result + blueprint slide; camera work not started; protect core | M3 2 Jan |
| **R3** | **Local AI service down or slow during the demo** | Demo / Tech | M | M | **4** | Pre-flight; warm-up; restart scripts; explicit fallbacks; fallback screenshots open | Use fallback + narration ("the service degrades gracefully; here is a real result"); never fake | Pre-flight / rehearsal |
| **R7** | **SPS edge-case bug** (avoid filter, HKD/USD budget, cold start, tie-break) | Tech | M | M | **4** | Unit tests (22+), e2e (24+), persona fixtures, deterministic tie-break, code review | Hotfix before demo; cold start stays on Popular; disable "not for me" if buggy (not core) | Unit/e2e red |
| **R9** | **Synthetic price data stale or mislabelled** (history ends 28 Oct 2026) | Data / Demo | M | M | **4** | "demo history" label everywhere; rebuild `price-history.json` ~4 Jan; restart Prophet; rerun `eval_forecast.py`; update numbers | Keep label; state data window; do not quote stale MAPE; show fallback trend if service down | I5 (~4 Jan) |
| **R10** | **Acid Grid migration breaks layouts, contrast or tests** | Tech / Time | M | M | **4** | Token layer `acid.css`; rollback = remove one `<link>`; P0 first; screenshot QA; headless UI smoke; full regression | Revert affected view to default CSS; only demo-path P0 must be perfect | A2/A3 |
| **R11** | **Wheel boost not visibly changing ranking** | Product | M | L | **2** | Boost is part of style term; `compare=1` arrows from real diff; e2e asserts ≥1 position change; reason cites boost | Increase boost weight (e.g., 15 style pts) or show explicit "boost applied" marker; verify before C3 sign-off | C2 test |
| **R12** | **CatVTON failure, slow run or poor output** | Demo / Tech | M | L | **2** | Warm-up; 20 steps (~20 s baseline); curated 17 garments; AI label; timeout message; privacy controls | Overlay fallback; show pre-captured real result and say it is pre-captured; no image → no history entry | Try-on warm-up |
| **R13** | **Privacy / PDPO gaps** (photo handling, friend feedback, minors, data rights) | Privacy / Ethics | L | H | **3** | Local-only photo processing; consent flags; data view/reset/delete; friend explicit confirm; existing minor/guardian gate; PDPO section; not legal advice | Restrict demo data; state limitations honestly; DPO review post-FYP | H1 review |
| **R14** | **LLM invents a number or breaks the reply** | AI / Trust | L | H | **3** | Tools supply all facts; LLM only classifies intent; rules fallback; 67-check agent test; rehearsed prompts | Run with `ASSISTANT_LLM=0` (rules) and say so; never hand-wave a wrong number | Agent test / pre-flight |
| **R15** | **Data/source licence concerns** (Myntra research images, CatVTON CC BY-NC-SA, model licences) | Legal / Ethics | M | M | **4** | Per-image credit; README + data slide; academic non-commercial framing; no redistribution claims; model licences listed | Appendix data/licence slide; remove any disputed image and replace (same source); state academic use | Slide/content review |
| **R16** | **Laptop / projector / network failure on the day** | Demo | M | M | **4** | Localhost-only demo; 1440×900 + 1920×1080 tested; offline; power lead; fallback screenshots; spare laptop optional | Backup machine with repo + `data/` backup; or slide-only walkthrough with screenshots + code | 6 Jan rehearsal |
| **R17** | **Store booking mistaken for a live merchant service** | Product / Ethics | M | M | **4** | "demo reservation — not a live merchant system" label in UI and notes; no real merchant claim; code + cancel are demo records | Cut booking; use locator + stock + pickup slide | F1 review |
| **R18** | **Try-on history stores too much** (images/results) | Privacy | L | M | **2** | Store garment id + timestamp + mode only; no images; delete; label "AI try-on" | Cut E; rely on saved items + style profile | E1 review |
| **R19** | **Theme/tests regress agent widget, social SSE or analytics** | Tech | M | M | **4** | Incremental commits; widget/analytics tests on `:3100`; social/SSE tests; UI smoke; P0 priority | Fix highest-priority breakage; isolate CSS; fallback screenshots for the affected beat | Full test run |
| **R20** | **Demo overruns 8 minutes or the 20-minute slot slips / loses the thread** | Demo | M | M | **4** | Two-presenter timing table; scripted handovers; timer visible to both; 5-min cut; cut optional beats; two rehearsals incl. Q&A drill | Skip 3D/history/booking beats; drop S4/S5/S10 if Q&A runs long; finish on honesty + roadmap slide | M5 6 Jan |
| **R21** | **3D/camera expectations mismatch** (panel expects real 3D or live video) | Product | M | L | **2** | Label "2.5D preview"; future blueprint; Q&A prep; scope slide | Clarify scope live; show blueprint; do not over-promise | Q&A |
| **R22** | **GPU VRAM contention** (CLIP + CatVTON + Ollama + browser) | Tech | M | M | **4** | Sequential warm-up; close other GPU apps; measured VRAM (CatVTON ~1.8 GiB at load, peak 3.57 GiB in try-on benchmark); health checks | Stop CLIP during try-on if needed; restart after; or use pre-captured try-on result | Pre-flight / rehearsal |
| **R23** | **Visual/forecast regressions after rebuild** (CLIP index / price history) | Tech | L | L | **1** | Re-run `test_visual_e2e`, `test_forecast_e2e`, `test_clip_search`; benchmark rerun; commit data with notes | Revert data files from git; keep benchmark claims to the probe set | ~4 Jan |
| **R24** | **No backup recording / screenshots** if live demo fails hard | Demo | L | M | **2** | Capture screenshots of every critical step; optional short screen recording; test playback | Deliver with screenshots + live walkthrough of the remaining parts | I1 |
| **R25** | **Laptop not powerful enough / schedule slips** (confirmed nice-to-have rule) | Time / Tech | M | M | **4** | Nice-to-have fallbacks (E, F) and 3D cut rule; light services; photo VTON + forecast + agent carry the demo | Drop E/F/3D; keep core + P0 theme; use 5-min cut | M2 30 Dec |

**Top 4 to watch:** R1 (scope/time, 9), then R4 (demo state), R5 (persona isolation), R8 (evidence overclaim) — all 6. Mitigations for R4/R5/R8 are mostly *tests and checklists*, so they are cheap to close early.

## 8.3 Tradeoff matrix

| # | Decision | Options considered | Chosen | Why | What we give up | Revisit trigger |
|---|---|---|---|---|---|---|
| T1 | **Personalisation method** | Notebook-style CF / learned ranker / LLM ranker / explainable additive rule | **SPS + existing preferenceBoost** | Explainability, determinism, cold start, testability, honest demo; 0 real users makes CF unreliable | Potential accuracy lift from learned models | 15–25 real A/B participants; larger catalogue |
| T2 | **Try-on compute** | Cloud API / local CatVTON / no try-on | **Local CatVTON** | Privacy (photo stays local), zero cost, offline; real, labelled output | ~20 s latency, single garment, no video; 12 GB GPU | Real-time/video need; more VRAM or licensed API |
| T3 | **3D scope** | True 3D reconstruction / 2.5D turntable / skip | **2.5D turntable, last** (go/no-go 2 Jan) | Honest, achievable, no new model; recognises 3D as bonus | Not a true rotatable 3D garment; drag is a preview illusion | Multi-view generation becomes feasible |
| T4 | **Real-time camera → 3D** | Build now / blueprint | **Blueprint** | 2–4+ days with model/permission/latency risk; core story more valuable | No "mirror" moment at the demo | Post-FYP prototype with on-device landmarks |
| T5 | **Build vehicle** | Rebuild / extend existing app | **Extend the existing 107-item build** | 26 views, AI stack, social, 500+ checks already live; time is 3 weeks | Visual cohesion takes active migration (theme layer) | If theme migration blocks core → P0 only |
| T6 | **UI direction** | Dark purple (Set A) / Editorial / Glass / Blush / Gold / Acid Grid | **Acid Grid + pixel accents** | Bold, legible on projector, memorable, makes explanation panels feel branded; user selected it | Re-style cost across 26 views; loud for long reading | User feedback after first themed build; keep Set A as fallback |
| T7 | **Wheel design** | Server RNG vs client RNG; fixed coupon vs style boost; separate survey page vs after onboarding | **Server-chosen coupon + style boost, after onboarding** | Fair outcome, reward + visible personalisation effect, reuses costed wheel | Complexity in onboarding flow; needs refresh evidence | If boost is not visible → raise weight or show boost badge |
| T8 | **Store booking** | Real merchant integration / demo record / skip | **Demo record (nice-to-have)** | Closes the story without partner APIs; honest label | Not a real reservation; merchant integration deferred | Partner available; or cut per rule |
| T9 | **Price data** | Real price feed / synthetic with sale calendar | **Synthetic + labels** | No free HK feed; carries real sale-calendar structure; benchmarkable | Not live; must be labelled; history must be refreshed before demo | Real feed licence/partnership |
| T10 | **Data collection** | Rich behavioural tracking / minimal | **Onboarding + capped per-account attention + wardrobe ids** | Privacy/PDPO, explainability, caps; enough for demo | Less signal than full clickstream | Consent-based richer logging in a real pilot |
| T11 | **Auth architecture** | OAuth / external auth service / custom zero-dep | **Custom scrypt + sessions (existing)** | No external dependency, local, controllable; already tested (23 checks) | No OAuth/email verification; must state limits | Production launch → OAuth/email verify + DPO review |
| T12 | **Demo setup** | Two devices / one laptop + incognito | **One laptop, two windows** | Reliable on venue Wi-Fi; real SSE still demoable; less setup risk | No true multi-device moment (can be explained) | If LAN/hotspot is stable at rehearsal → optional |
| T13 | **Catalogue size** | Keep 57 / add 50 / more | **107 (57 + 50 clothes & trousers)** | Variety for personalisation + trousers/tops breadth; real photos; verified; one source | More images to review; CLIP re-index; forecast fallback for new items | More items only if real metadata/photos available |
| T14 | **Evidence stance** | Claim user lift from A/B / report mechanism only | **Mechanism evidence + 0-participant disclosure** | Credibility; A/B has no real participants; honest labels | A weaker headline than "A/B proven lift" | 15–25 participants study |
| T15 | **Theme rollout** | Restyle everything / P0 first + token layer | **P0 first, P1 if time; `acid.css` layer** | Protect demo path; reversible; lower risk | P1 pages may look less finished if cut | Post-M2 if time allows |

## 8.4 Demo-day failure playbook

| Symptom | First check | Immediate fallback | What to say |
|---|---|---|---|
| Web page won't load | `:3000` process; restart `node server.js` | Open fallback screenshot tab | "Let me show the captured state while the local server restarts." |
| Visual search slow/offline | CLIP `:8001` health | Colour fallback (automatic) | "Search falls back to colour matching when the model tier is off — by design." |
| Forecast not loading | Prophet `:8002` health | Linear trend fallback (automatic) | "The forecaster falls back to a simple trend line; the demo history label stays." |
| Try-on slow/fails | CatVTON `:8003` health; VRAM; warm-up | Overlay fallback; saved real result | "CatVTON is local; if it's busy the page shows an overlay instead of faking a result — here's a real frame from earlier." |
| Chatbot weird reply | Ollama `:11434`; warm model | `ASSISTANT_LLM=0` rules mode | "The LLM only routes intent; the rules fallback answers and never invents numbers." |
| 3D blank | Console; `turntable.js`; reduced-motion | 2D result; blueprint slide | "The 2.5D preview is a last-priority bonus; the blueprint is on the next slide." |
| Wheel/unlock errors | Network tab; endpoint | Existing survey wheel + coupon; skip to For You | "The wheel is a reward layer; the ranking below does not depend on it." |
| Persona B shows wrong list | Logged in as B? onboarding/prefs seeded? | Log in via card; re-seed; show A/B snapshots | "Let me log Marco in from the card; the answers are on his profile." |
| Friend notification not arriving | SSE connection; refresh; notifications page | Refresh; show notification centre | "Notifications are server-sent events; if the socket dropped, the badge catches up on refresh." |
| Booking errors | Store/slot validation; demo state | Locator + stock slide | "This is a demo reservation record — the merchant system is future work." |
| Login/reset issue | Prepared accounts; password card | Use pre-seeded accounts | "Accounts and reset are tested; here's the prepared account." |
| Overrun / lost timer | Timer; which beat is optional | 5-minute cut: drop 3D, history, booking; keep A/B, VTON, friend, close | "Let me jump to the part that matters most." |
| Projector resolution off | Browser zoom 100%/90%; fullscreen | Use 1440×900 window | — |
| Dirty state on screen (test user, stale feed) | Incognito; reset script | Fresh incognito; restore backup | "Let me switch to the prepared clean session." |

## 8.5 Ethical and honesty guardrails (non-negotiables)

1. **No fabricated results** — if CatVTON/Prophet/CLIP are down, say so and show the fallback; never hand-edit an output.
2. **Label everything synthetic or demo** — price history, store stock, booking, sample people, 2.5D preview, A/B 0 participants.
3. **Explainability must match the score** — reasons are generated from the same breakdown; no hand-written per-product claims.
4. **User control** — avoid list, "not for me", reset personalisation, delete try-on history, photo delete; PDPO-style consent flags.
5. **No sensitive inference** — no body/health/identity inference; photos stay local; no uploaded face to any external service.
6. **Attribution** — Myntra research images credited per product; CatVTON CC BY-NC-SA 4.0; model licences listed; academic, non-commercial framing.
7. **No overclaiming** — mechanism evidence is separated from user lift; roadmap items are never described as live.

# 9. Copy-Paste Coding-Agent Prompts (per module)

## 9.1 How to use these prompts

> **What Section 9 is (and is not):** these are **implementation prompts for an AI coding agent** — copy-paste task briefs used to build the modules after the plan is approved. It is **not a presentation section** and has no slide; it exists so the build can be executed consistently (files, rules, tests, stop rules, branch names) by the author or any agent. The report/deck may mention it in one line as "how the build was executed" (e.g. in the report appendix), but there is nothing to present from it.

- **One module per session.** Start a fresh agent conversation for each prompt; paste **Prompt 0 (Master)** first, then the module prompt, and attach/point it at `FYP_PRODUCT_PLAN.md`, `README.md` and `DEMO_RUNBOOK.md`.
- **Order matters:** Theme foundation (A) → SPS core (B) → SPS API (C) → For You UI (D) → wheel boost (E) → personas (F) → consent (J) → nice-to-haves (G/H, optional) → 3D (I, only after 2 Jan go) → demo prep (K) → deck content (L, optional). See §9.3.
- **Branch per module**, small commits; run the tests named in the prompt plus the closest regression suites; stop and report if a task exceeds its estimate or fights the codebase.
- **v2.2 build addendum (16 Dec, evening):** prompts A–D, F (as API/storage) and H were executed in one pass. Actual outputs supersede the illustrative values written into Prompts B/F: Persona A unboosted top-5 = p073 83, p069 81, p103 80, p017 77, p106 70 (hidden 17); Persona B = p064 90, p063 90, p055 80, p060 80, p011 77 (hidden 16); wheel boost is chosen server-side from unselected styles to maximise visible movement (e.g., +Cozy lifts p093/p072 to #1/#2). Dark mode was added to Epic A on user request. Tests: `tools/test_recommendation.mjs` (80), `tools/test_recommend_e2e.py` (77), `tools/test_ui_e2e.mjs` (41). Still open: store booking (F), 3D turntable (G), wardrobe try-on-history UI, deck (L).
- **Never** let an agent add a framework, a CDN, a paid API, an npm dependency, or generated imagery. Never let it hard-code numbers or reasons into UI copy.
- When an agent reports, require: files changed, tests run + output, evidence (URL/screenshot/JSON), open risks. No "done" without a command or test.

### Prompt 0 — Master working agreement (paste with every module prompt)

```text
You are the coding agent for SmartMall, a final-year Hong Kong fashion e-commerce project (FYP).
Repo root: C:\Users\wpuil\Downloads\SmartMall (Windows, PowerShell). Work only in this repo.

READ FIRST (every session): FYP_PRODUCT_PLAN.md (v2.0, Sections 1–9), README.md, DEMO_RUNBOOK.md, package.json, and the files named in the module prompt.

STACK (do not change): zero-dependency Node ESM server (server.js); vanilla-JS hash-router SPA in public/js (views export render(root, ctx)); JSON data in data/; local Python microservices (CLIP :8001, Prophet :8002, CatVTON :8003); Ollama :11434. No React/Vite/TypeScript. No new runtime dependencies, no CDN, no paid API, no generated imagery.

NON-NEGOTIABLE RULES
1. Read the relevant files before editing. Match existing patterns (ESM imports, lib modules with pure functions, JSON stores with small in-code migrations, views + ui.js helpers, i18n EN/zh-HK).
2. Plan first: for any multi-file task, list files to touch, approach, risks; then implement. Ask if genuinely ambiguous — do not invent scope.
3. Keep all existing tests green (baseline 332 Python + 35 Node + 6 SSE + 9 Mail). Run the tests you add/modify AND the closest existing regression tests before reporting.
4. Honesty: no fabricated results or numbers. Every synthetic/demo claim must have a visible label (DEMO DATA, AI-GENERATED, 2.5D, BLUEPRINT, NICE-TO-HAVE, A/B 0 PARTICIPANTS). Reasons/scores must come from the same computed breakdown, never hard-coded per product.
5. Privacy: photos stay in the browser and go only to localhost CatVTON; no image upload/storage; no body/health/identity inference; every read/write scoped to the signed-in account (or guest bucket); never accept an account id from the request body.
6. Bilingual: user-facing copy in EN + 繁體中文 consistent with public/js/i18n.js.
7. UI direction: "Acid Grid + pixel accents" — tokens in public/css/acid.css; pixel sprite in public/assets/pixel-sprite.svg + public/js/pixel.js; 2–3px ink borders, offset hard shadows, "Arial Black" display, Consolas mono labels, palette #F5F1E6 / #0B0B0B / #D8FF3E / #2E4BFF / #FF5A26; no old dark-purple (#8B7BFF/#070A10) on P0 screens. Match design/mockups/07-acid-grid.html.
8. Small commits on the branch named in the prompt. Do not modify unrelated files. Do not touch data/clip-index.*, data/price-history.json, data/products.json unless the task explicitly says so.
9. Stop and report if: the task exceeds its timebox; a requirement conflicts with an existing test; a service is needed but down; or the change would break the demo path.
10. Final report format: (a) what changed & why, (b) files touched, (c) tests run + exact results, (d) demo evidence (URL/screenshot path), (e) open risks / follow-ups.
```

### Prompt A — Acid Grid + pixel design system and P0 screens

```text
Branch: feat/acid-theme. Timebox: 1.5–2 days. This is the visual foundation for the 8 Jan demo.

GOAL
Implement the chosen "Acid Grid + pixel accents" direction as a reversible theme layer and restyle the P0 screens. Reference mockup: design/mockups/07-acid-grid.html (use its tokens, borders, shadows, ticker, badges, drawer and pixel accents). Do NOT change product behaviour or API contracts.

DELIVERABLES
1. public/css/acid.css — new theme loaded AFTER public/css/styles.css in public/index.html. Tokens: --ink #0B0B0B, --paper #F5F1E6, --lime #D8FF3E, --blue #2E4BFF, --orange #FF5A26, --white #FFFFFF, --muted #5E594E; 2–3px ink borders; 3–8px hard offset shadows; 0–4px corners (999px pills only); Arial Black display; Consolas mono labels; focus ring 3px solid var(--blue); ticker pause on hover / prefers-reduced-motion; responsive at 1440 and 1024.
2. public/assets/pixel-sprite.svg + public/js/pixel.js — pixel star/plus, 10px checker rule, pixel arrow; helpers to inject sprite once; no external images/fonts.
3. public/css/styles.css — extract hard-coded colours into CSS variables where needed for the override; keep all class names stable; no layout regressions.
4. public/js/ui.js — shared components: ticker, matchBadge, reasonChip, scoreBars, demoTag (DEMO / AI-GENERATED / 2.5D / BLUEPRINT / NICE-TO-HAVE), pixelLabel, pageHeader; use them in the views below.
5. Restyle P0 routes (keep markup/behaviour, replace visuals): home, shop, product, welcome, survey, tryon, closet, stores, assistant, agent, cart, order + the shared header/nav in app.js and the chat widget (public/css/widget.css must stay consistent and usable).
6. Add tools/test_acid_ui_e2e.py — headless smoke: key routes load; acid.css tokens present; no #8B7BFF/#070A10 on P0; pixel sprite in DOM; matchBadge/why drawer hooks exist; focus styles; no console errors. (Use existing headless/CDP helpers if present; otherwise check served HTML/CSS + a minimal DOM check.)
7. Screenshots: save 1440×900 captures of Home, Shop (with Why drawer), Product, Try-on, Wheel, Stores to reports/screenshots/acid/ (or .cache/shots/acid/ if reports is gitignored) and report paths.

DO NOT
- Change SPS/API/wheel/agent logic in this task; do not remove existing classes used by tests; do not restyle P1 pages yet (login/account, wishlist, feed, messages, notifications, support, forecast, visual, priceagent, memory, aesthetic, dashboard, share) — a follow-up task after the P0 set is signed off.
- Add runtime fonts or CDN assets.

ACCEPTANCE
- `acid.css` loaded once after styles.css; removing that <link> restores the old theme (rollback).
- All existing suites you touch stay green; test_acid_ui_e2e.py passes.
- 1440×900 screenshots show Acid Grid + pixel accents on all P0 screens; no old purple on P0.
- Report includes file list, test output, screenshot paths, and any page where the override leaks.
```

### Prompt B — SPS core module (pure, no I/O)

```text
Branch: feat/sps. Timebox: 1 day. Depends on: nothing. Read FYP_PRODUCT_PLAN.md §4, §5.7 and the existing lib/agent/aesrec.js colour families, lib/userState.js, lib/survey.js, lib/store.js.

GOAL
Create lib/recommend.js — a pure, deterministic, explainable 100-point SmartMall Personalisation Score (SPS). No file I/O, no HTTP, no dates read from the clock except an injected "now".

CONTRACT (exported functions)
- colourFamily(colourName) -> 'black'|'white'|'grey'|'blue'|'green'|'olive'|'beige'|'brown'|'red'|'pink'|'purple'|'yellow'|'orange'|'teal'|'neutral'|'other' (plus likedFamilies/avoid handling).
- buildProfile({ onboarding, preferences, profile, now }) -> { styles, colours, avoidColours, occasions, budgetHKD, wardrobeIds, wheelBoost, notForMe, hasAnswers, attention }.
- scoreProduct(product, profile) -> { total, parts: [{ key, label:{en,zh}, points, max, detail:{en,zh} }], excluded: null|'avoid'|'owned' }.
  Rules: style 30 × matched tags / product tags; colour exact 20 / family 12 / neutral 8; occasion 15 via groups (Work={Work,Office,Business,Interview,Formal}; Weekend={Weekend,Casual}; Dinner={Dinner,Date,Party}; Outdoor={Outdoor,Hiking,Travel,Vacation,Ski}; Gym={Gym}); budget 10 in range / 5 within ±15% of range (product USD × 7.8 → HKD); wardrobe 10 gap / 5 one owned / 0 two+; behaviour 15 × min(1, points/6) where view=1, search=2, save=3 over last 14 days; wheelBoost style counts as a liked style and adds a reason; avoid colour families exclude; owned items excluded.
- rankProducts(products, profile, { limit, scope, compare, defaultIds }) -> { items:[{...product, match, breakdown, reasons, excludedBy}], hidden:{count, ids, colours}, before:[ids], after:[ids], coldStart, profile }.
  Sort by total desc, rating desc, id asc. Diversity guard: at most 2 per subcategory in the top 5. `before` = defaultIds if given, else rating-weighted popularity; `after` = ranked ids. Cold start when no answers/attention/wheelBoost → Popular + coldStart:true.
- reasonsFor(product, scored, profile) -> array of bilingual reason strings generated from `parts` (style, colour, occasion, budget, wardrobe, behaviour, wheel boost, avoid note, cold-start note).
- FEEDBACK: a product in profile.notForMe removes subcategory? No — penalise that product's subcategory by 15 points (floor 0) on subsequent rankings.
- COLD START / RESET / deterministic tie-break verified.

TESTS
Create tools/test_recommendation.mjs (Node, no server, no new deps): ≥22 checks. Include the worked fixtures:
- Persona A (Minimal/Smart Casual/Classic; Navy Blue, Beige, White, Grey; avoid Pink/Coral/Red; Work/Weekend/Dinner; budget HKD 300–1500; wardrobe p005,p010,p014,p008,p074; attention views p069×2, p073, p009, save p069): p073 = 83, p069 = 81, p103 = 80, p017 = 77, p106 = 70 (top 5; hidden 17) — actual 107-catalogue values, see §4.3.
- Persona B (Street/Sporty/Casual; Black/Navy Blue/Grey/Olive; avoid Beige/Cream/Pink; Weekend/Outdoor/Gym; budget HKD 150–800; wardrobe p056,p057,p014,p039,p059; attention p063×2, p064×2, p039, save p064): p064 = 90, p063 = 90, p055 = 80, p060 = 80, p011 = 77 (top 5; hidden 16).
- Boundary tests (budget ±15%, exact vs family vs neutral colour, zeros, 2 owned, tie-break, diversity guard, wheel boost, not-for-me penalty, cold start, determinism across two runs, sum(parts) === total for every product in data/products.json).
Also verify the SPS runs on all 107 products in < 10 ms (measured 4.5 ms per ranking on the demo machine).

DO NOT
- Touch server.js, UI, or data files in this task. Do not import existing lib modules that do I/O; copy only pure colour/occasion logic you need.
- Do not use randomness or wall-clock time directly (inject `now`).

REPORT: exports, rule mapping table, test command + output, timing, and any ambiguity you resolved.
```

### Prompt C — Personalisation API, attention log, feedback and reset

```text
Branch: feat/sps-api (on top of feat/sps). Timebox: 0.5–1 day. Read lib/userState.js, lib/recommend.js, server.js (route patterns, session handling), lib/store.js, tools/test_userstate_e2e.py.

GOAL
Persist per-account preferences/attention and expose the recommendation API. Keep every existing endpoint working.

1. EXTEND lib/userState.js (additive, backwards-compatible; keep existing exports and behaviour)
   - Per account: preferences { wardrobeIds, wheelBoost, feedback:{notForMe}, budgetMode }, attention[] (last 200; view/search/save; 14-day window used by SPS), tryonHistory[] (last 5; garmentId, mode, at), consent { personalisation, photo, friendSharing, at }.
   - Migration: old accounts without these fields get safe defaults; old top-level shape still migrates to { accounts: { guest: … } }; existing tests on onboarding/history must still pass.
   - Helpers: recordAttention(account, event), getAttention(account, now), savePreferences/patchPreferences, recordTryon, getTryonHistory, clearTryonHistory, getConsent/setConsent, resetPersonalisation(account, {all}).
2. NEW endpoints in server.js (JSON, existing session cookie; guest bucket allowed where noted; validate everything; never trust an account id from the body):
   - POST /api/attention { kind:'view'|'search'|'save', productId?, query? } → { ok, count } (allow-list kinds; product must exist; query ≤ 120 chars).
   - GET /api/recommendations?scope=home|shop|all&limit=&compare=1 → { ok, scope, items:[{...product, match, breakdown, reasons}], hidden:{count, ids, colours}, before:[ids], after:[ids], profile:{styles, colours, avoidColours, occasions, budget, wheelBoost, hasAnswers, wardrobeIds?}, coldStart, generatedAt }.
   - POST /api/recommendations/feedback { productId, action:'not_for_me' } → { ok }.
   - POST /api/recommendations/reset { all?: boolean } → { ok } (clears preferences/feedback/attention/wheelBoost; keeps onboarding unless all:true).
   - GET /api/me/data → personalisation payload; POST /api/me/reset { scope:'personalisation'|'all' }; GET/PUT /api/consent.
3. CLIENT HOOKS: in public/js/views/product.js fire POST /api/attention {kind:'view', productId} when a product page opens (fire-and-forget, ignore failures); in public/js/wishlist.js (or wherever wishlist toggles) fire {kind:'save'}; in search submits fire {kind:'search', query}. Do not block rendering on these calls.
4. TESTS: tools/test_recommend_e2e.py (≥22 checks, run against :3000): guest vs account isolation; attention cap/window; recommendations shape; compare before/after; hide avoided colours; breakdown sums to match; reasons present & bilingual; feedback moves the item; reset → coldStart; invalid kind/product → 400; unauthenticated /api/me/data → 401; existing onboarding/history/assistant endpoints unchanged.
5. Run: new e2e + tools/test_userstate_e2e.py + tools/test_site_regression.py + node tools/test_onboarding_rank.mjs. Report exact results + a sample JSON payload (truncated) for Persona A and B.

DO NOT: change ranking rules (that is lib/recommend.js), alter existing route response shapes, or store images/body data.
```

### Prompt D — Home "For You" + Shop "For You" + "Why this?" drawer (Acid Grid)

```text
Branch: feat/for-you-ui. Timebox: 1–1.5 days. Read §4, §5.3, §5.8, design/mockups/07-acid-grid.html, public/js/views/home.js, public/js/views/shop.js, public/js/ui.js, public/js/api.js, public/css/styles.css + acid.css.

GOAL
Make the personalisation visible and explainable in the UI, consuming /api/recommendations (never compute scores in the browser).

HOME (public/js/views/home.js)
- For You rail: top 5 items from GET /api/recommendations?scope=home (fall back to existing featured list if the call fails, labelled "Popular").
- Each card: match badge (“83 match”), 1–2 reason chips, price, wishlist heart.
- Profile card: styles, palette swatches, avoid chips (+ "N items hidden"), occasions, budget, wheel boost if present, "Edit style profile" link.
- Why band: "Because you chose…" summary + "What we hid" (count/colours/ids note) + "Before → after" (default vs For You) + short weights line; link to the full drawer.
- Keep the existing first-visit onboarding banner; hide it when hasOnboarded or after finishing.
- Keep the existing feature cards/search; integrate the "50 new clothes & trousers" strip if trivial (static link ok).

SHOP (public/js/views/shop.js)
- Add "For you" as the default sort (keep "Price ↑/↓", "Rating", "Popular/Default order" options). Local price/rating sorts must still work; the "For you"/"Popular" orders come from the API (or sort locally only when no API).
- Match badges + reason chips on cards; a "Why this?" affordance on each card; selected card state.
- Why drawer (right drawer, 430px on desktop; full-width sheet under 900px): header “WHY THIS? ✕” + “SPS = 83/100”; product row; six breakdown bars from the API `breakdown` (bars width = points/max); the API `reasons` text; hidden-avoid note; BEFORE → AFTER block (default vs For You); buttons: Not for me (POST feedback → refresh), ♡ Save, Edit answers (→ #/welcome or profile), Reset personalisation (confirm → POST reset → refresh); deterministic footnote.
- Before/after toggle in the toolbar: "Default order ↔ For you" using compare=1; hidden count note.
- Cold start: show Popular list + a CTA card "Answer 10 questions to personalise this list" (links #/welcome); never show fake personalised reasons.
- Keep existing search/filter/category behaviour and URL hash expectations; ensure no console errors.

I18N: EN + 繁體中文 strings via i18n.js (or the existing pattern); labels for DEMO/synthetic where relevant.

TESTS / EVIDENCE
- tools/test_recommend_e2e.py (or a new test_for_you_ui_e2e.py) verifies: Home & Shop render match badges; drawer opens with breakdown; hidden note shows; Not for me changes order; reset shows cold-start; compare toggle works. Use existing headless/CDP helper if available; otherwise API-level checks + a screenshot checklist.
- Screenshots 1440×900: Home For You + why band; Shop default; Shop + drawer open; cold start. Save & report paths.
- Run: new UI test, tools/test_storefront_e2e.py, tools/test_userstate_e2e.py, node tools/test_onboarding_rank.mjs.

DO NOT: recompute scores client-side; hard-code per-product reasons; remove existing sort/filter features; break the chat widget or nav.
```

### Prompt E — Onboarding → wheel unlock + style boost

```text
Branch: feat/wheel-boost. Timebox: 1–1.5 days. Read §3.5, §5.3 B, lib/survey.js, lib/userState.js, public/js/views/welcome.js, public/js/views/survey.js, tools/test_survey_e2e.py.

GOAL
After the 10 answers, the shopper spins the style wheel: server-chosen coupon + style boost → refreshed picks with visible rank changes. Keep the existing #/survey wheel flow working.

1. SERVER (lib/survey.js + server.js): add unlock({ onboarding, account }) reusing the existing session/spin/coupon logic; POST /api/wheel/unlock → { ok, coupon:{code, amount}, boost:{style, label}, sessionId }. The outcome is chosen server-side (never by the client); store preferences.wheelBoost = { style, label, at } and the coupon in the existing coupon store. Boost styles must come from the existing wheel segments/STYLES vocabulary (Minimal, Smart Casual, Classic, Street, Sporty, Bold, Cozy, Elegant).
2. WHEEL IN SPS: lib/recommend.js — wheelBoost style is added to the user's style list and adds a reason line ("Because the wheel added Sporty" / 「因為輪盤加咗 Sporty」). Keep the sun of points at 100 (style term only).
3. UI (welcome.js + a finish-and-unlock step; reuse survey wheel markup/styles in Acid Grid): after the last onboarding question → "Finish & spin" → spin → reveal card with coupon + boost + "Just refreshed for you" list (3 rows with ↑/NEW/— arrows computed from GET /api/recommendations?compare=1) + “See my updated picks →” (home). Skip/close works; coupon code copyable; "cost/odds" note from the existing benchmark (HK$3.92–5.36 per spin; break-even +2.68 pp at HK$200 margin).
4. COUPON: ensure the issued coupon persists and applies in cart as today.
5. TESTS: tools/test_wheel_boost_e2e.py — unlock returns server-chosen coupon + valid boost; boost stored; compare shows at least one position change OR a new top-5 entry; reason cites the boost; coupon applies at cart; existing reserve; skip path; existing tools/test_survey_e2e.py and node follow-up tests stay green.
6. Screenshots: finish-and-unlock step + reveal card (before/after list). Report paths.

DO NOT: change the existing survey question bank or its scoring; pick the prize in the browser; break `#/survey` used by tests/screenshots; remove the honest cost/odds note.
```

### Prompt F — Two personas: seeder, answers view, reset

```text
Branch: feat/personas. Timebox: 0.5–1 day. Read §2, §4.3, §5.5, lib/auth.js, lib/userState.js, server.js, DEMO_RUNBOOK.md.

GOAL
Two repeatable demo personas + an evaluator-visible answers summary.

1. tools/seed_personas.mjs (Node ESM, idempotent; run with server on :3000): create or update two accounts via the existing API/auth helpers:
   - chloe@smartmall.demo / DemoPersona1234 — name "Chloe"; onboarding: styles [Minimal, Smart Casual, Classic], colours [Navy Blue, Beige, White, Grey], avoidColours [Pink, Coral, Red], occasions [Work, Weekend, Dinner], budget {min:300,max:1500}, categories [Apparel, Footwear]; preferences.wardrobeIds [p005,p010,p014,p008,p074]; attention: view p069×2, p073, p009; save p069; searches "trench coat", "work shirt"; wheelBoost {style:"Classic"}.
   - marco@smartmall.demo / DemoPersona1234 — name "Marco"; onboarding: styles [Street, Sporty, Casual], colours [Black, Navy Blue, Grey, Olive], avoidColours [Beige, Cream, Pink], occasions [Weekend, Outdoor, Gym], budget {min:150,max:800}, categories [Apparel]; preferences.wardrobeIds [p056,p057,p014,p039,p059]; attention: view p063×2, p064×2, p039; save p064; searches "hoodie", "track pants"; no wheelBoost.
   Print each persona's top 5 from GET /api/recommendations?scope=home (id, name_zh, match) and assert the two top-5s differ in ≥3 positions (exit non-zero otherwise).
2. tools/reset_demo.py (or .mjs): options --backup (copy data/ demo files to .cache/demo_backup/), --restore, --fresh-a (clear Chloe's onboarding/preferences/attention/wheelBoost so she can do the live onboarding in the demo; Marco stays seeded), --personas (re-seed both), --social (clear test accounts/social/notifications while keeping personas). Never delete product/user files outside the demo scope; print what changed.
3. Answers view: on #/account (or a compact "Your style profile" panel linked from the Why drawer) show the persona's styles, palette, avoid list, occasions, budget, wheel boost, wardrobe count, and a "What changes this?" note; for a fresh account show the cold-start prompt linking to #/welcome.
4. Update DEMO_RUNBOOK.md accounts section with the two personas + password + how to reset; update the §2 script references if names/emails differ.
5. TESTS: tools/test_persona_seed_e2e.py — both can log in; answers stored; top-5 differs; seeder idempotent (running twice leaves 2 accounts, not 4); --fresh-a makes Chloe cold-start; --personas restores; test account cleanup works.

DO NOT: store real personal data; use real emails; change the SPS rules; commit the demo accounts' password hashes outside data/users.json (gitignored).
```

### Prompt G — Try-on history (nice-to-have; only if comfortable)

```text
Branch: feat/tryon-history. Timebox: 0.5 day MAX. Read §3.10, §5.3 D, §5.5, lib/userState.js, public/js/views/tryon.js, public/js/views/closet.js.

GOAL (nice-to-have): the wardrobe remembers the last 5 looks tried (garment id + timestamp + mode), with no images stored.
1. userState.tryonHistory (last 5; garmentId, mode 'photo'|'album', at); getters/recorders/clear.
2. API: POST /api/tryon/history { garmentId, mode } (validate garment id against data/tryon-garments.json; only when the try-on succeeded); GET /api/tryon/history → { items:[{garmentId, name, name_zh, image, at, mode}] } (last 5); DELETE /api/tryon/history.
3. CLIENT: after a successful result in tryon.js, POST history; closet.js "Looks you tried" section (last 5, "AI try-on" label, garment image only, time, remove + clear); if the API is unavailable or empty, hide the section gracefully.
4. TESTS: tools/test_tryon_history_e2e.py (CRUD, max 5, invalid garment → 400, privacy: response/state contains no image data/URLs from the VTON result, clear works).
5. Screenshot of the wardrobe section. Report paths.
STOP RULE: if this is not done in 0.5 day or the try-on flow becomes fragile, revert the branch and use the fallback (saved items + style profile).
```

### Prompt H — Store visit booking (nice-to-have; only if comfortable)

```text
Branch: feat/booking. Timebox: 1 day MAX. Read §3.13, §5.3 E, §5.5, lib/stores.js, public/js/views/stores.js, public/js/views/product.js, lib/orders.js (patterns), notification helpers in server.js/lib/social.js.

GOAL (nice-to-have): a clearly-labelled demo "reserve a visit" for a product in stock.
1. lib/bookings.js — JSON-backed data/bookings.json { bookings:[…] } with small migration; validate storeId, productId, stock at that store (existing helper), date (today+1 … +14 days), slot from allowed set (e.g., 11:00–20:00 hourly); code SMV-XXXX (unique); status reserved/cancelled; listByAccount; cancel(code, account).
2. API: POST /api/bookings (auth required) → { ok, booking }; GET /api/bookings → { ok, bookings }; DELETE /api/bookings/:code → { ok } (owner only). Send an in-app notification ("Your visit is reserved — demo") via the existing notification/SSE helper. Add demo label in every response.
3. UI (Acid Grid): "Reserve a visit" entry on stores page (and PDP store card): pick store with stock → date/time → confirm → booking card with code + "Demo reservation — not a live merchant system" + cancel; "My bookings" list on stores page. Add an orange NICE-TO-HAVE tag.
4. TESTS: tools/test_booking_e2e.py (create/list/cancel, validation, per-account isolation, stock check, code format, demo label).
5. Screenshot. Report paths.
STOP RULE: if this exceeds 1 day or the UI gets fiddly, revert and use the fallback (locator + stock + pickup + a static "reserve" slide). Do not connect to any real merchant system.
```

### Prompt I — 3D turntable preview (stretch; ONLY after the 2 Jan go/no-go)

```text
Branch: feat/turntable. Timebox: 1 day prototype + 0.5–1 day integration; GO/NO-GO on 2 Jan. Read §5.9, §3.7, public/js/views/tryon.js, public/js/closetPhoto.js.

GOAL (stretch): a 2.5D turntable preview of the current try-on result — no new model, no new GPU load, no new dependency.
APPROACH (forced unless it fails): CSS 3D. public/js/turntable.js renders: container with perspective; layered depth elements (soft halo/ellipse, blurred silhouette copy, the result image card, rim highlight); pointer drag rotates rotateY ±35° with easing; preset buttons Front / 3/4 / Side snap; optional slow auto-rotate (off under prefers-reduced-motion; pauses on hover); angle indicator. Destroy cleanly on route change/retry.
- Entry only when a try-on result exists; if init fails or JS disabled → plain 2D result remains.
- Label: "3D preview (2.5D) — AI-generated look, not a 3D garment reconstruction" (EN + zh-HK).
- Performance: CSS transforms only; no canvas/large loops; aim ≥30 fps on the laptop; check CPU/GPU stays flat.
- README/DEMO_RUNBOOK: mark as STRETCH, go/no-go 2 Jan, fallback = 2D + blueprint slide.
TESTS / EVIDENCE
- tools/test_turntable_e2e.py or a documented manual checklist (loads on result, drag updates transform, presets switch, reduced-motion, fallback, no console errors, no network calls). Screenshot at two angles.
STOP RULES
- If not demo-ready after 2 hours of polish on 3 Jan → stop, keep 2D, report NO-GO, and add the blueprint slide instead. Do not start camera work.
OPTIONAL only if the CSS version is done and easy: a local copy of Three.js (no CDN) for a mannequin card; otherwise skip.
```

### Prompt J — PDPO consent centre, "My data", reset

```text
Branch: feat/consent. Timebox: 0.5 day. Read §5.5, §5.10, lib/userState.js, public/js/views/account.js, public/js/views/welcome.js.

GOAL
Give the shopper visibility and control, in plain language, without claiming legal certification.
1. CONSENT: per-account consent { personalisation, photo, friendSharing, at }. Capture at onboarding/finish-and-unlock with a clear notice + toggle (EN + 繁體中文): what is stored, why, how to reset; default state must be explicit (the demo can pre-select “use my answers” with a visible notice). If personalisation consent is off → SPS returns cold start/Popular and the UI offers to turn it on; guest unaffected.
2. API: GET/PUT /api/consent (allow-listed booleans); GET /api/me/data (personalisation summary: answers, preferences, attention count, try-on history count, bookings, consent; no secrets/hashes); POST /api/me/reset { scope }.
3. UI (#/account): "Privacy & my data" card — consent toggles; what is stored; Delete try-on history; Reset personalisation; Reset all; link to the privacy note; demo reminder "not legal advice / FYP demo". Keep existing account settings/logout/private toggle intact.
4. TESTS: tools/test_consent_e2e.py — consent persists per account; turning personalisation off → cold start; reset clears; data endpoint returns only own data; guest vs account; no password/hash leakage.
5. Screenshot. Update README privacy section + DEMO_RUNBOOK Q&A.
DO NOT: add third-party analytics, claim PDPO certification, or infer sensitive data.
```

### Prompt K — Demo readiness: pre-flight, reset/backup, full tests, docs, deck numbers

```text
Branch: chore/demo-prep (after features; run 3–5 Jan, plus ~4 Jan forecast refresh). Timebox: 1.5 days.

GOAL
Make the 8 Jan demo repeatable and the evidence accurate.

1. tools/demo_preflight.py — one command: web :3000 healthy; catalogue 107; CLIP online & indexed 105; Prophet online (40 products); CatVTON online; Ollama reachable; Personas present (Marco seeded; Chloe fresh or seeded per mode); onboarding state; test accounts/social/notifications clean; fallback screenshots present; forecast data date; print PASS/FAIL summary to .cache/preflight.txt.
2. tools/reset_demo.py — backup/restore data/ demo files; re-seed personas; fresh-A option; clear social/test accounts; keep products/index/price history unless asked.
3. Forecast refresh (~4 Jan): run tools/build_price_history.py → restart Prophet (:8002) → run tools/eval_forecast.py → update README/plan numbers if they changed; keep synthetic labels; rerun tools/test_forecast_e2e.py.
4. Full test run: every Python/Node/SSE/Mail suite (including the new ones); fix only real regressions; update counts in README, plan, DEMO_RUNBOOK, report_faq.json, weekly-report generator if needed; run tools/verify_clothes50.py and node tools/test_router_llm.mjs with the mock server.
5. Demo kit: refreshed screenshots (Home, Shop+drawer, Wheel, PDP, Try-on, 3D if present, Wardrobe, Stores, Friend/notification, Agent) to the screenshots folder; fallback one-pager; print-ready account card; update DEMO_RUNBOOK for Acid Grid, personas, new numbers, fallbacks and 5/8-minute cuts.
6. Deck numbers table (reports/fyp_numbers.md or .cache): tests counts, catalogue 107/CLIP 105, NDCG, MAPE (refreshed), CLIP Recall, wheel economics, VTON timing, agent checks, A/B 0 participants, known limits — only numbers you actually ran.
7. Final branch: commit, push, update Drive (plan docx/md, runbook, numbers, screenshots).

REPORT: preflight output, test matrix (suite → pass/fail/count), numbers table, screenshots list, any known red tests with reason and mitigation.
DO NOT: add features, change ranking rules, hide failing tests, or edit benchmark numbers except from a fresh run.
```

### Prompt L — Optional: deck content sync (docs only)

```text
Branch: docs/deck. Timebox: 0.5 day. Read §7 and the numbers table produced by Prompt K.
Create reports/fyp_deck_outline.md: the 14 main slides + 7 appendix slides from §7, rewritten with the ACTUAL numbers from the latest test/benchmark runs (cite the run/date). Each slide: title, on-slide text (≤35 words), visual description/screenshot path, speaker notes, timing. Add the Q&A table and the 6 Jan rehearsal checklist. Do not invent facts; mark anything not yet measured as "to measure".
```

## 9.2 Prompt sequence, branches and gates

| Step | Prompt | Branch | When | Gate / cut |
|---|---|---|---|---|
| 0 | Master | — | every session | — |
| 1 | A — Theme foundation + P0 | `feat/acid-theme` | Week 1 | P0 only; P1 pages follow if time |
| 2 | B — SPS core | `feat/sps` | Week 1 | Unit tests must pass before UI |
| 3 | C — SPS API | `feat/sps-api` | Week 1 | E2E green |
| 4 | D — For You + Why UI | `feat/for-you-ui` | Week 1 | M1 evidence: A/B + drawer |
| 5 | E — Wheel boost | `feat/wheel-boost` | Week 1 | Rank change verified |
| 6 | F — Personas | `feat/personas` | Week 1 (M1 23 Dec) | Top-5 differ ≥ 3 |
| 7 | J — Consent centre | `feat/consent` | Week 2 | P1 |
| 8 | G — Try-on history (optional) | `feat/tryon-history` | Week 2 | Cut if > 0.5 day / fragile |
| 9 | H — Booking (optional) | `feat/booking` | Week 2 | Cut if > 1 day / fiddly |
| 10 | A3 — P1 theme pages | `feat/acid-theme-p1` | Week 2 | Cut if behind |
| 11 | I — 3D turntable | `feat/turntable` | 2–3 Jan only after **go** | No-go → blueprint |
| 12 | K — Demo prep | `chore/demo-prep` | 30 Dec–5 Jan | M2/M4/M5 |
| 13 | L — Deck content (optional) | `docs/deck` | 4–5 Jan | docs only |

## 9.3 Standard verification commands

```powershell
# services first (one-time per session)
start-with-ai.bat            # web + CLIP + Prophet + CatVTON
# separate terminal: Ollama must be running (:11434); second web for widget tests:
$env:PORT="3100"; node server.js

# new suites
node tools\test_recommendation.mjs
.venv\Scripts\python.exe tools\test_recommend_e2e.py
.venv\Scripts\python.exe tools\test_wheel_boost_e2e.py
.venv\Scripts\python.exe tools\test_persona_seed_e2e.py
.venv\Scripts\python.exe tools\test_acid_ui_e2e.py

# regressions (run at M1, M2, M4, M5)
.venv\Scripts\python.exe tools\test_site_regression.py
.venv\Scripts\python.exe tools\test_storefront_e2e.py
.venv\Scripts\python.exe tools\test_userstate_e2e.py
.venv\Scripts\python.exe tools\test_agent_e2e.py
.venv\Scripts\python.exe tools\test_tryon_e2e.py
.venv\Scripts\python.exe tools\test_forecast_e2e.py
.venv\Scripts\python.exe tools\test_stores_e2e.py
.venv\Scripts\python.exe tools\test_auth_e2e.py
.venv\Scripts\python.exe tools\test_survey_e2e.py
.venv\Scripts\python.exe tools\test_social_e2e.py
.venv\Scripts\python.exe tools\test_visual_e2e.py
.venv\Scripts\python.exe tools\test_experiment_e2e.py
.venv\Scripts\python.exe tools\test_aesthetic_e2e.py
.venv\Scripts\python.exe tools\test_widget_e2e.py http://127.0.0.1:3100
.venv\Scripts\python.exe tools\test_analytics_e2e.py http://127.0.0.1:3100
.venv\Scripts\python.exe tools\verify_clothes50.py

node tools\test_api_client.mjs
node tools\test_engagement.mjs
node tools\test_followup.mjs
node tools\test_onboarding_rank.mjs
node tools\test_sse.mjs
node tools\test_mail.mjs
# with tools/mock_llm_server.py --port 11435
node tools\test_router_llm.mjs 11435

# demo operations
.venv\Scripts\python.exe tools\clean_test_accounts.py
node tools\seed_personas.mjs
.venv\Scripts\python.exe tools\demo_preflight.py
```

## 9.4 Working agreement with the agent (summary card)

1. **Plan → implement → test → report.** No silent scope.
2. **One branch, one module, small commits.**
3. **No new dependencies, no CDN, no cloud, no generated imagery.**
4. **No fabricated numbers:** scores/reasons derive from the same computation; demo/synthetic labels always visible.
5. **Privacy:** local photos only; per-account data; no sensitive inference; reset/delete works.
6. **Bilingual** EN + 繁體中文; **Acid Grid + pixel** visual language.
7. **Protect the demo path:** core (For You + why + wheel + personas) first, nice-to-haves second, 3D last; cut before you break.
8. **Evidence over assertion:** a test command or a screenshot for every claim.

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

**Set B — five colour + layout directions (16 Dec) · selected: 07 Acid Grid + pixel accents:**

| # | Direction | Palette | Screen / layout | File |
|---|---|---|---|---|
| 06 | **Ivory Editorial** | `#F5EFE4 · #1C1915 · #B84E27 · #6F8264 · #B08A4A` | Home — warm magazine: serif display, ranked editorial list, pull-quote why band, “50 new clothes” strip | `06-ivory-editorial.html` |
| 07 | **Acid Grid + pixel accents** ✅ selected | `#D8FF3E · #0B0B0B · #F5F1E6 · #2E4BFF · #FF5A26` | Shop + Why drawer — neo-brutalist: hard borders, offset shadows, ticker, chunky score bars | `07-acid-grid.html` |
| 08 | **Deep Lagoon** | `#041B24 · #45E8C9 · #A7F6E6 · #F5ECDB · #2E788F` | Product page — dark glass bento: floating pill nav, glass tiles, signal rings, forecast sparkline | `08-deep-lagoon.html` |
| 09 | **Blush Atelier** | `#FBF1EC · #C96F80 · #D9B97E · #3D2236 · #FFF9F5` | Wheel + reveal — soft centred lookbook: arch image pair, rose/champagne wheel, rounded cards | `09-blush-atelier.html` |
| 10 | **Midnight Gold** | `#0A0908 · #D4B06A · #F3ECE0 · #5B1E2B · #13110E` | Try-on studio — cinematic split: full-bleed image stage, serif editorial controls, gold hairlines | `10-midnight-gold.html` |

Set B uses the newly added catalogue items (p101 washed blue jacket, p106 white jeans, p095 green sweater, p076 beige top) and notes 107 items / 50 new. Gallery: `design/mockups/index-b.html`; screenshots on Drive → `FYP/UI Concepts/Set B - 5 colour directions/`.

Design language: Set A keeps the existing SmartMall dark palette (`#070A10` background, `#8B7BFF` brand, `#FF8A66` accent), product photography on light surfaces, pill chips, 16–18 px radii. Set B explores five alternatives (light editorial, neo-brutalist, dark glass, soft rose, midnight gold). All mockups use real catalogue images and the real CatVTON output from the 15 Dec test; figures are illustrative.

---

# Appendix C — confirmed decisions (16 Dec)

- Baseline: existing SmartMall build (107 items since 16 Dec). Demo date 8 Jan; build freeze 5 Jan; rehearsal 6 Jan.
- **MVP scope confirmed (16 Dec):** items 1–3 are core; **try-on history** and **store booking** are nice-to-have — drop if time is short, implementation is fiddly, or the laptop is not powerful enough, using the alternatives in Appendix A; **3D turntable built last**; real-time camera → 3D stays a future blueprint.
- **UI direction selected (16 Dec):** **07 Acid Grid + pixel accents** (neo-brutalist grid; pixel stars, checker rules, chunky ticker) — **built**, with a **dark-mode option added on user request** (header toggle; light default; persisted). Set A and the other Set B directions remain on file as alternatives; rollout via reversible `acid.css`, P0 screens first.
- **Sections 5–9 delivered (16 Dec):** technical architecture, MVP backlog & roadmap, presentation deck outline, risk & tradeoff matrix, and copy-paste coding-agent prompts (this document).
- **Presentation format (confirmed 16 Dec):** **two presenters, ~20 minutes total including Q&A** — ≈16:20 presentation (opening slides 4:20 + 8:00 live demo + closing slides 3:40) + ≈3:40 Q&A, hard stop 20:00. Speaker A = product/personalisation/evidence; Speaker B = experience/engineering/AI; demo split and handovers in §7.2/§7.4; Q&A owners in §7.6.
- 3D: build the turntable **at the very end**; go/no-go 2 Jan. Camera-driven rotation only if the turntable is easy; otherwise blueprint.
- **Build status (16 Dec evening, v2.2):** built = Acid Grid + dark mode, SPS core, recommendation API, For You/Why UI, onboarding wheel + boost, personas, try-on history (API/storage), consent + data controls, guest→account migration. Not built = 3D (2 Jan gate), store booking, wardrobe try-on-history UI, final deck. New tests: SPS unit 80 · API 77 · browser 41; existing Python/Node suites re-run green.
- Personas: Chloe (A) and Marco (B), seeded for the demo — **built 16 Dec** (`tools/seed_personas.mjs`; `tools/reset_demo.py --fresh-a` for the live onboarding).
- Wheel: real coupon + style boost after onboarding.
- Demo setup: one laptop, two browser windows.
- Language: English plan/slides; UI copy remains bilingual (HK English + Traditional Chinese).
- Delivery: reply + Google Drive Word document (plus this file in the repo).
- Catalogue: expanded 16 Dec from 57 to 107 items (+50 clothes & trousers, p075–p124; Apparel 84 across 12 subcategories; 34 subcategories total). Added to the sizeable set: Top, Tshirt, Sweatshirt, Jeans, Shorts, Leggings, Track Pants. The CLIP visual index was rebuilt (105 photos indexed).
