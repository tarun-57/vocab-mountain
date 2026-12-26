# Vocab Mountain

A flashcard app for 1,110 GRE words in 37 groups of 30, for phone and desktop. Installable and works offline.

## How it teaches

- **Learn a camp:** words arrive six at a time. Each needs three correct recalls at growing gaps.
- **Camp test:** 26 of 30 clears it and opens the next. Known words can be tested out of.
- **Reviews:** [FSRS](https://github.com/open-spaced-repetition/ts-fsrs) schedules each word for when recall drops to about 90%, capped so it comes back before the exam.
- **Endless practice:** likely-forgotten words first, and every word gets a turn before the exam.
- **Fresh sentences:** tests use four extra sentences per word in rotation, never the one on the study card.
- **GRE questions:** Sentence Equivalence in the exam's format, picking the two of six words that fit.
- **Options:** wrong answers are close in meaning, plus words you have mixed up before.
- **Notes:** add your own to any word; they show with its answer and together on the Notes page.

## Commands

```sh
npm install
npm run dev
npm test
npm run build
npm run simulate -- 14 10   # simulated learner: 14 days of learning, 10 until the exam
```

`scripts/e2e.mjs` plays the built app in Chrome. `npm run deploy` tests, builds and publishes to GitHub Pages.

## Sync between devices

The app asks for an account first. Sign in with the same one in every browser. Progress and notes live in a Supabase project, where row-level security keeps each account to its own row. The key in `src/config.ts` is the public one.

To run your own copy: create a Supabase project, run `supabase/schema.sql`, apply `supabase/config.toml`, and change `src/config.ts`. `scripts/e2e-sync.mjs` tests it.

## Code map

- `src/engine/`: scheduling, sessions, planning and merging. No UI code.
- `src/screens/`: the app's screens.
- `src/data/words.json`: the words, built by `scripts/build-words.mjs`.

## Credits

Word groups follow [GregMat's](https://www.gregmat.com) vocabulary list. This is an unofficial personal study tool. Meanings are rewritten. Some sentences and hooks are adapted from [en-vocab-mnemonics](https://huggingface.co/datasets/chiffonng/en-vocab-mnemonics) (Apache-2.0), [WordNet](https://wordnet.princeton.edu) [Tatoeba](https://tatoeba.org) (CC BY 2.0) and [Wiktionary](https://en.wiktionary.org) (CC BY-SA 4.0); [this deck](https://github.com/asadsultanawan/gregmat_vocab_mountain_37_groups) was used as a reference.
