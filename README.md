# Vocab Mountain

A flashcard app for 1,110 GRE words in 37 groups of 30, for phone and desktop. Installable and works offline.

## How it teaches

- **Learn a camp:** words arrive six at a time. Each needs three correct recalls at growing gaps.
- **Camp test:** 26 of 30 clears it and opens the next. Known words can be tested out of.
- **Reviews:** [FSRS](https://github.com/open-spaced-repetition/ts-fsrs) schedules each word for when recall drops to about 90%, capped so it comes back before the exam.
- **Endless practice:** likely-forgotten words first, and every word gets a turn before the exam.
- **Notes:** add your own to any word; they show with its answer and together on the Notes page.

## Commands

```sh
npm install
npm run dev
npm test
npm run build
npm run simulate -- 14 10   # simulated learner: 14 days of learning, 10 until the exam
```

`scripts/e2e.mjs` plays the built app in Chrome. Pushing to `main` tests and deploys to GitHub Pages.

## Sync between devices

1. Create a free [Supabase](https://supabase.com) project and run `supabase/schema.sql` in its SQL editor.
2. Under Authentication, turn off "Confirm email".
3. Put the project URL and publishable key in `src/config.ts`, then push.
4. In the app, open Settings and create an account. Sign in with it on your other devices.
5. Turn off new sign-ups in Supabase, so only you can use it.

## Code map

- `src/engine/`: scheduling, sessions, planning and merging. No UI code.
- `src/screens/`: the app's screens.
- `src/data/words.json`: the words, built by `scripts/build-words.mjs`.

## Credits

Word groups follow [GregMat's](https://www.gregmat.com) vocabulary list. This is an unofficial personal study tool. Meanings are rewritten. Some sentences and hooks are adapted from [en-vocab-mnemonics](https://huggingface.co/datasets/chiffonng/en-vocab-mnemonics) (Apache-2.0), [WordNet](https://wordnet.princeton.edu) and [Tatoeba](https://tatoeba.org) (CC BY 2.0); [this deck](https://github.com/asadsultanawan/gregmat_vocab_mountain_37_groups) was used as a reference.
