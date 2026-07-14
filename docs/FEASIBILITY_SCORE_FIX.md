# Feasibility Score Fix & Codebase Changes

**Place Canvas (playful-environment-app) · July 2026**
**Companion to: Model Adapter Contract Spec v0.1**

This document explains (1) why the feasibility score wasn't working, (2) every change made and exactly where, and (3) what you must check in Airtable and your deployment environment for scores to appear.

---

## Part 1 — Why the feasibility score "wouldn't work"

Three separate defects compounded. Any one of them alone could produce the failure you saw; together they made the feature unreliable in exactly the conditions of a real workshop.

### Root cause 1 — A crash when any Airtable score column was blank
**Where:** `pages/index.js` (score panel, ~line 1460; CSV export, ~line 997)

The server legitimately returns `null` for an average when a numeric column (Cost, Ease, Effectiveness) is blank or non-numeric for the matched records — or when the column *name* in Airtable doesn't exactly match what the code looks for. The frontend then called `.toFixed(1)` on that `null`, which throws a TypeError inside React's render and takes down the page (or the panel) — so instead of a score you got nothing, or a broken screen. One partially-filled Airtable row was enough to trigger it.

### Root cause 2 — The score was never wired to run after image generation
**Where:** `pages/index.js` (the `useEffect` at ~line 591)

Scoring only ran when the *text prompt* changed (Step 6). Nothing triggered it after the final image was generated — the moment you intended it for. And because the AI image itself often differs from the prompt (things added, things dropped), a prompt-time score was scoring the wrong artefact anyway. Additionally, the whole effect — and the panel that displays the result — is gated on `NEXT_PUBLIC_ENABLE_GEMINI_IMAGE` being exactly the string `true` in the deployment environment; if that flag was unset in your Vercel env, the score never ran and never rendered at all.

### Root cause 3 — Exact-word matching meant "no matching interventions" most of the time
**Where:** `pages/api/score-interventions.js`

The matcher required an Airtable keyword token to *exactly* equal a word in the AI-generated prompt. So "bioswale" in Airtable failed against "bioswales" in the prompt; "plant" failed against "planting"; and since GPT rewrites the prompt with different vocabulary each run, matches were luck. Two aggravators: the location filter silently discarded records tagged "Kisumu" when a participant typed "Manyatta B"; and only the first 100 Airtable records were ever fetched.

---

## Part 2 — What changed, file by file

### New files

| File | Purpose |
|---|---|
| `lib/withAuth.js` | Session-check wrapper for API routes. Closes the hole where anyone with the URL could call your endpoints and spend your OpenAI/Gemini credits or read your Airtable. |
| `lib/adapters/geminiAdapter.js` | **Adapter extraction.** All Gemini-specific code now lives here, behind the internal contract `generateImage(request) → {ok, imageBase64, mimeType, modelId}`. Swapping image models = writing one sibling file + changing one import. No other file knows Gemini exists. |
| `lib/adapters/analyzeGeneration.js` | **Bill of interventions v1.** After each generation, an independent vision model reports in strict JSON what is actually visible: interventions (with lowercase singular keywords for matching), unrequested additions, and a vegetation-plausibility note. Fails open — analysis problems never block the image. |
| `docs/FEASIBILITY_SCORE_FIX.md` | This document. |

### Changed files

**`pages/api/generate-visual-concept.js`** — rewritten as a thin route: auth check → adapter call → post-generation analysis → response. Response now includes `billOfInterventions` and a `provenance` block (model ID, analysis model, timestamp — feeds your AI Integrity decision-provenance practice). Body-size limit raised to 8 MB for inpainting payloads. Backward compatible: `imageBase64`/`mimeType` unchanged.

**`pages/api/score-interventions.js`** — fixes for root cause 3:
- Light stemming on both sides (bioswales→bioswale, planting→plant), so plural/participle drift no longer kills matches.
- Accepts an optional `keywords` array (supplied from the bill of interventions) alongside free-text `prompt` — structured terms match far more reliably than prose.
- Airtable pagination (up to 500 records instead of 100).
- Location fallback: location-matched records are preferred, but if the location filter would eliminate *all* keyword matches, keyword-only matches are returned with `locationRelaxed: true` (and the UI says so) instead of returning nothing.
- Each matched item now reports `matchedKeywords`, so you can see *why* something matched.
- Default keyword field names now also include `Keyword` (singular).
- Auth wrapper applied.

**`pages/api/describe-image.js`, `pages/api/generate-play-prompt.js`, `pages/api/reverse-geocode.js`** — auth wrapper applied (3-line change each).

**`pages/api/login.js`** — rate limiting: max 10 failed attempts per IP per 15 minutes. Note: in-memory, so on serverless hosting it's per-instance and resets on deploy — a speed bump appropriate to shared workshop credentials, not a fortress. Longer term, consider per-facilitator credentials.

**`pages/api/hello.js`** — deleted (unused create-next-app boilerplate).

**`pages/index.js`** — the frontend fixes:
1. `fmtScore()` helper (~line 335): renders `–` instead of crashing when an average is null. Used in the score panel, the post-image panel, and the CSV export. *(Root cause 1.)*
2. Scoring extracted into `runInterventionScore({promptText, keywords})` (~line 595). The old prompt-time effect still calls it (early feedback preserved), **and it now also runs after successful image generation**, fed with the bill-of-interventions keywords. *(Root causes 2 & 3.)*
3. New `interventionBill` state + a panel under the generated image showing: what the image contains, anything added without being asked, the vegetation note, the feasibility averages, and the framing line "a conversation starter, not a verdict" (bilingual EN/FR). Bill also included in the session CSV.
4. `createMaskPreview()` (~line 300): inpainting masks are now downscaled as crisp PNG before upload — full-resolution masks from modern phone photos were exceeding the API body limit and causing silent generation failures.
5. Removed the `console.log` of the env flag.

---

## Part 3 — Your checklist (things only you can verify)

The code fixes remove the crashes and the brittle matching, but two configuration items in *your* environment were plausibly part of the original failure and need checking:

**Airtable (5 minutes):**
- [ ] Column names: the scorer looks for **Cost** (or "Average cost"), **Ease**, **Effectiveness** — exact spelling, any capitalisation of the listed variants. If your columns are named differently (e.g. "Ease of installation"), either rename them or set `AIRTABLE_KEYWORD_FIELDS`-style overrides (`Cost`/`Ease`/`Effectiveness` names are in `NUMERIC_FIELDS` in `score-interventions.js`).
- [ ] Keyword field: must be one of **Keywords / Keyword / Tags / Focus** (or set `AIRTABLE_KEYWORD_FIELDS` in env).
- [ ] Keywords should be single words or short comma-separated terms, singular where possible ("bioswale, swale, drainage") — the stemmer handles plurals but not synonyms.
- [ ] Every row should have all three numeric columns filled 1–5. Blanks no longer crash anything, but they show as "–".

**Deployment environment (Vercel → Settings → Environment Variables):**
- [ ] `NEXT_PUBLIC_ENABLE_GEMINI_IMAGE=true` — without this, generation *and the score panel* are disabled entirely. Strong candidate for why "nothing happened".
- [ ] `SESSION_SECRET` set (32+ characters) — auth now actually gates the API, so this must be present.
- [ ] `OPENAI_API_KEY` present — now also used for the bill-of-interventions analysis.
- [ ] `GEMINI_IMAGE_MODEL` — currently defaults to `gemini-2.0-flash-exp`, an experimental model Google will retire. Set this to a current stable image-capable model when you next deploy, and test with a couple of golden-set photos (see the Adapter Contract Spec §9 for the swap procedure).

**Quick end-to-end test after deploying:**
1. Log in, upload a photo with GPS, complete Steps 1–6, generate the prompt → an early score or "No matching interventions found" should appear (no crash either way).
2. Generate the image → the "What the image contains" panel should appear beneath it with the bill and the feasibility line.
3. Download the session CSV → check the "Bill of interventions" and "Score summary" rows.
4. Log out, then try calling `/api/score-interventions` directly (e.g. from the browser console) → should get 401.

---

## Part 4 — Where this goes next

This is deliberately v1. The bill of interventions gives you the structured joint the Adapter Contract Spec describes; the natural next steps, in order: move the hardcoded Kisumu/Antananarivo hints and species lists out of `pages/index.js` into Airtable as context profiles; extend the Airtable with confidence grade, source, year, and maintenance fields per the feasibility data model ERD; and add the GBIF/iNaturalist native-species check against the photo's GPS. None of these require touching the adapter again.
