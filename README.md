# Australian citizenship practice test

A static web app for sitting practice Australian citizenship tests that score the way the real test does. After each test, a "Review & learn" flow tutors you on every question you got wrong.

## Run it

```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # static site in dist/ (host anywhere; uses hash routing)
```

## Deploy

Every push to `main` runs the tests, validates the question bank, builds, and publishes `dist/` to GitHub Pages via `.github/workflows/deploy.yml`. Live site: https://matt-gribben.github.io/aussie-citizentest/

## Checks

```bash
npm test                     # Vitest: engine, storage, pages, validator, real-bank sanity
npx tsc -b                   # type-check
npm run validate:questions   # validates every question against the booklet text
```

## How it matches the real test

The full spec, with sources, is in `docs/research/test-format.md`.

- **The test:** 20 multiple-choice questions with 3 options each, and 45 minutes to answer them. An Assisted mode gives 90 minutes.
  - **Question mix:** 5 questions from each testable part of *Our Common Bond*. They come in part order, shuffled within each part, and the options are shuffled too.
- **Pass rule:** **all 5 Australian values questions correct** AND **at least 15/20 (75%) overall**. Unanswered questions count as wrong.
- **Test screen:** copies the official Home Affairs practice app.
  - A sidebar lists the questions and their status.
  - You can mark a question with "Review later".
  - Submit is locked until all 20 are answered.
  - A warning appears at 10 minutes left. At 00:00 a timeout modal appears and the test submits itself after 30 seconds.
- **Results:** PASS/FAIL, values n/5, overall n/20, a score for each part, and the official rule text.

## What this site adds

- **Review & learn:**
  - For every wrong or unanswered question, it shows why the correct answer is right and why *your* answer is wrong.
  - It shows the exact booklet passage, highlighted, plus a key fact to remember.
  - It then asks a "check yourself" question on the same topic.
- **Study by part:** untimed practice with instant feedback.
- **Practise my mistakes:** a question leaves this list once you get it right twice in a row.
- **History:** past attempts and your weakest topics.
- **Accessibility:** high contrast, larger text and text-to-speech.

## Question bank

The questions are in `src/data/questions/*.json`.

- **Source text:** every question is generated from the booklet text in `docs/research/booklet/`. Each one carries a `sourceQuote`, which the validator checks is a verbatim substring of the booklet section it cites.
- **Official set:** the 20 official Home Affairs practice questions are included as `off.json`.
- **Review:** every part was fact-checked against the booklet by a separate reviewer. The review files are in `docs/review/`.

## Layout

```
src/engine/    pure exam logic: draw, grade, timer, session reducer, stats, review picking
src/storage/   versioned localStorage
src/data/      bank loader, booklet parser/excerpts, question JSON
src/pages/     exam, results, review & learn, study, mistakes, history, home
src/components shared UI (layout, modal, options, feedback, booklet excerpt, listen)
scripts/       question-bank validator
docs/          research, plan, reviews
```
