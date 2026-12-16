# SmartMall — UI concept mockups

Static HTML design proposals for the 8 Jan demo. **These are concept mockups, not production code** — no app logic, no API calls. Product photos come from the local catalogue (`assets/` copies) and the try-on result is the real CatVTON output generated on 15 Dec.

| # | Screen | File | Plan section it illustrates |
|---|---|---|---|
| 01 | Home — personalisation at first sight | `01-home.html` | §1.5 For You; §4.2–4.4 explanation panel |
| 02 | Shop — “Why this?” drawer | `02-shop-why.html` | §3.4 recommendation + explainability |
| 03 | Finish & unlock — wheel + refreshed picks | `03-wheel-reveal.html` | §3.1 onboarding → §3.5 wheel → refresh |
| 04 | Product page — decision page | `04-pdp.html` | §3.6 try-on entry, §3.9 forecast, §3.13 store |
| 05 | Try-on studio | `05-tryon-studio.html` | §3.6 VTON, §3.7 3D turntable, §3.8 future live mirror |

**Open:** double-click any `.html` (needs the `assets/` folder beside it). Screenshots live in `shots/` (also uploaded to Google Drive → `FYP/UI Concepts/`).

**Snapshot note:** the figures in the mockups (match scores, hidden-item counts, rank arrows, “57 items”) are illustrative from the 57-item snapshot on 16 Dec, before the 50-item clothes/trousers expansion to 107; the real SPS implementation will regenerate them.

**Design tokens:** background `#070A10`, surface `#10131B`, line `#252B38`, brand `#8B7BFF`, accent `#FF8A66`, text `#F3F5F9`, radius 16–18 px, system font stack. Product photography sits on light (`#EEF0F4`) surfaces, matching the current site.

**Labels that must make it into the build:** avoided colours hidden note; “scores are deterministic”; “demo history — not live market”; “AI-generated”; “stretch goal” for 3D; “blueprint” for the live mirror.

> `assets/` and `shots/` are gitignored: they are duplicated catalogue photos and large PNGs, kept locally and in Drive.
