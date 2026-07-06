# Precarious

A daily physics stacking puzzle for Reddit, built with [Devvit](https://developers.reddit.com/) + [Phaser](https://phaser.io/) for Reddit's **Games with a Hook** hackathon.

Everyone on a given post gets the exact same seeded set of pieces each day (Wordle-style). Drag pieces into place, drop them with real Matter.js physics, and try to stack past the target line without toppling. Miss a day and your streak resets — come back tomorrow for a fresh stack.

## Stack

- **Devvit Web** — Reddit's developer platform, using the `src/client` / `src/server` / `src/shared` split
- **Phaser 4** with the **Matter** physics engine for the actual stacking/toppling gameplay
- **Hono** for the backend API routes
- **Redis** (via `@devvit/web/server`) for streaks, personal bests, and the daily leaderboard
- **TypeScript** everywhere

## Getting started

> Requires Node 22+.

```bash
npm install
npm run login      # authenticate the Devvit CLI with your Reddit account
npm run dev         # devvit playtest — spins up a live subreddit to test in
```

`npm run dev` builds the client/server and gives you a URL where you can actually play the post as a real user would. Every code change triggers a rebuild.

## Project layout

```
src/
  client/
    game.ts              # Phaser game config (Matter physics, fixed FIT scale)
    theme.ts              # shared color palette / fonts used by every scene
    scenes/
      Boot.ts             # (no assets to preload currently)
      Preloader.ts        # (pass-through — add sprite loading here later)
      MainMenu.ts         # streak / best height, drawn logo mark, nav to Play / Design / Vote
      Game.ts             # the core stacking puzzle — drag, drop, physics, scoring, shadows, shake
      GameOver.ts         # result screen, streak readout, nudge into the UGC loop
      Submit.ts           # puzzle editor — design pieces/obstacles/target, submit to the community pool
      Community.ts         # browse + vote on community submissions
    splash.html/.ts       # the card shown in the Reddit feed before launch
    game.html             # the expanded webview that hosts the Phaser canvas
  server/
    core/
      puzzle.ts           # seeded RNG + deterministic daily puzzle generator + submission sanitizer
      community.ts         # submission storage, voting, lazy promotion to featured daily puzzle
      post.ts             # creates the Reddit post
    routes/
      api.ts              # /api/init, /api/puzzle, /api/score, /api/leaderboard, /api/community/*
      menu.ts              # subreddit moderator menu item to create a post
      triggers.ts           # auto-creates a post on app install
  shared/
    api.ts                # types shared between client and server
```

## How the daily puzzle works

`src/server/core/puzzle.ts` hashes `date + postId` into a seed and runs a small deterministic PRNG (mulberry32) to generate that day's pieces, obstacles, and target height. Same date + same post = same puzzle for every player, every time — that's what makes daily comparisons ("how did you get 3 pieces on that overhang?!") meaningful, and what the community-play judging on the demo post will actually be evaluating.

Redis tracks, per user per post: personal best height, last-played date, current streak, and a daily sorted-set leaderboard (`zAdd`/`zRange`).

## How the community puzzle layer works

Players can open **Design a Puzzle** from the main menu (or the results screen) to lay out their own pieces, obstacles, and target height, then submit it via `/api/community/submit`. Other players browse and upvote submissions on the **Vote on Puzzles** screen (`/api/community/list`, `/api/community/vote` — one vote per user per submission, enforced with `hSetNX`).

Each time `/api/puzzle` is called, `getDailyPuzzle()` in `src/server/core/community.ts`:
1. Checks whether a community puzzle has already been promoted/featured for today — if so, serves that (cached, so it stays identical for everyone all day).
2. Otherwise looks at the top-voted eligible submission (≥3 votes, not previously featured). If one qualifies, promotes it into today's featured slot.
3. Otherwise falls back to the procedural daily generator.

This is a lazy, request-time promotion (no scheduler dependency) — the first person to open the post each day triggers the check.

## What's implemented vs. what's next

**Working now:**
- Drag-and-drop physics piece placement with Matter.js, wobble/topple detection, contact shadows, screen shake on collapse, target-reached flash
- Daily seeded puzzle (same for everyone on the post), target height goal, live height/move tracking, "bank score" early-exit
- Streak + personal best persistence, daily leaderboard endpoint
- Full community puzzle layer: design → submit → vote → automatic promotion into a future daily puzzle
- Themed visual pass: consistent palette/typography, gradient backgrounds, drawn logo mark — no external art dependencies

**Natural next steps:**
- A "yesterday's top stacks" ghost replay reel on the menu screen, and push-style anticipation copy ("new stack in Xh")
- Mobile-specific input testing on a real device — the drag mechanic is pointer-based and should work on touch, but hasn't been verified on-device yet
- Optional: swap the flat-colored shape pieces for real sprite art via `Preloader.ts` if you want a more illustrated look than the current flat-color/shadow style
- Optional: a lightweight visual preview (mini-canvas render) of each community submission in the voting list, instead of the current text summary

## Submission checklist (for the hackathon)

- [ ] App listing link from `developer.reddit.com`
- [ ] A live demo post on a subreddit you moderate, playable with no explanation needed
- [ ] Mobile pass
- [ ] Visual identity pass (avoid default/placeholder look)
- [ ] [Optional] Devvit satisfaction survey for the feedback prize

Deadline: **Jul 15, 2026, 6:00pm PDT**.
