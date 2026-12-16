# SmartMall — UI concept mockups

Static HTML design proposals for the 8 Jan demo. **These are concept mockups, not production code** — no app logic, no API calls. Product photos come from the local catalogue (`assets/` copies) and the try-on result is the real CatVTON output generated on 15 Dec.

## Set A — original dark palette (5 screens)

| # | Screen | File | Plan section it illustrates |
|---|---|---|---|
| 01 | Home — personalisation at first sight | `01-home.html` | §1.5 For You; §4.2–4.4 explanation panel |
| 02 | Shop — “Why this?” drawer | `02-shop-why.html` | §3.4 recommendation + explainability |
| 03 | Finish & unlock — wheel + refreshed picks | `03-wheel-reveal.html` | §3.1 onboarding → §3.5 wheel → refresh |
| 04 | Product page — decision page | `04-pdp.html` | §3.6 try-on entry, §3.9 forecast, §3.13 store |
| 05 | Try-on studio | `05-tryon-studio.html` | §3.6 VTON, §3.7 3D turntable, §3.8 future live mirror |

## Set B — five colour + layout directions (5 screens)

| # | Direction | Palette | Screen / layout | File |
|---|---|---|---|---|
| 06 | **Ivory Editorial** | `#F5EFE4 · #1C1915 · #B84E27 · #6F8264 · #B08A4A` | Home — warm magazine: serif display, ranked editorial list, pull-quote why band, “50 new clothes” strip | `06-ivory-editorial.html` |
| 07 | **Acid Grid + pixel accents** ✅ selected | `#D8FF3E · #0B0B0B · #F5F1E6 · #2E4BFF · #FF5A26` | Shop + Why drawer — neo-brutalist: hard borders, offset shadows, ticker, chunky score bars | `07-acid-grid.html` |
| 08 | **Deep Lagoon** | `#041B24 · #45E8C9 · #A7F6E6 · #F5ECDB · #2E788F` | Product page — dark glass bento: floating pill nav, glass tiles, signal rings, forecast sparkline | `08-deep-lagoon.html` |
| 09 | **Blush Atelier** | `#FBF1EC · #C96F80 · #D9B97E · #3D2236 · #FFF9F5` | Wheel + reveal — soft centred lookbook: arch image pair, rose/champagne wheel, rounded cards | `09-blush-atelier.html` |
| 10 | **Midnight Gold** | `#0A0908 · #D4B06A · #F3ECE0 · #5B1E2B · #13110E` | Try-on studio — cinematic split: full-bleed image stage, serif editorial controls, gold hairlines | `10-midnight-gold.html` |

**Selected direction (16 Dec): 07 Acid Grid + pixel accents** — neo-brutalist grid with pixel stars, pixel checker rules and a chunky ticker; the rest of Set B is kept as alternatives.

Set B also uses the newly added catalogue items (e.g., p101 washed blue jacket, p106 white jeans, p095 green sweater, p076 beige top) and notes “50 new clothes & trousers / 107 items”.

**Open:** double-click any `.html` (needs the `assets/` folder beside it); galleries: `index.html` (Set A), `index-b.html` (Set B). Screenshots live in `shots/` (also uploaded to Google Drive → `FYP/UI Concepts/`).

**Snapshot note:** the figures in the mockups (match scores, hidden-item counts, rank arrows, “57 items” in Set A) are illustrative from the 57-item snapshot on 16 Dec, before the 50-item clothes/trousers expansion to 107; Set B uses 107 items / 19 hidden but still illustrative. The real SPS implementation will regenerate every number.

**Design tokens (Set A / current site):** background `#070A10`, surface `#10131B`, line `#252B38`, brand `#8B7BFF`, accent `#FF8A66`, text `#F3F5F9`, radius 16–18 px, system font stack. Product photography sits on light (`#EEF0F4`) surfaces, matching the current site.

**Labels that must make it into the build:** avoided colours hidden note; “scores are deterministic”; “demo history — not live market”; “AI-generated”; “stretch goal” for 3D; “blueprint” for the live mirror; “nice-to-have” for store booking.

> `assets/` and `shots/` are gitignored: they are duplicated catalogue photos and large PNGs, kept locally and in Drive.
