import { Hono } from 'hono';
import { context, redis, reddit } from '@devvit/web/server';
import type {
  CommunityListResponse,
  InitResponse,
  LeaderboardResponse,
  PuzzleResponse,
  ScoreSubmitRequest,
  ScoreSubmitResponse,
  SubmitPuzzleRequest,
  SubmitPuzzleResponse,
  VoteRequest,
  VoteResponse,
} from '../../shared/api';
import { todayKey } from '../core/puzzle';
import { getDailyPuzzle, listSubmissions, submitPuzzle, voteSubmission } from '../core/community';

type ErrorResponse = {
  status: 'error';
  message: string;
};

export const api = new Hono();

function keys(postId: string, username: string) {
  const date = todayKey();
  return {
    date,
    bestHeightKey: `precarious:${postId}:best:${username}`,
    lastPlayedKey: `precarious:${postId}:lastplayed:${username}`,
    streakKey: `precarious:${postId}:streak:${username}`,
    leaderboardKey: `precarious:${postId}:leaderboard:${date}`,
  };
}

/** Yesterday's date in the same YYYY-MM-DD format used everywhere else. */
function yesterdayKey(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

api.get('/init', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>({ status: 'error', message: 'postId missing from context' }, 400);
  }

  try {
    const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
    const { date, bestHeightKey, lastPlayedKey, streakKey } = keys(postId, username);

    const [bestHeightRaw, lastPlayed, streakRaw] = await Promise.all([
      redis.get(bestHeightKey),
      redis.get(lastPlayedKey),
      redis.get(streakKey),
    ]);

    return c.json<InitResponse>({
      type: 'init',
      postId,
      username,
      date,
      streak: streakRaw ? parseInt(streakRaw) : 0,
      bestHeight: bestHeightRaw ? parseInt(bestHeightRaw) : 0,
      playedToday: lastPlayed === date,
    });
  } catch (error) {
    console.error(`API Init Error for post ${postId}:`, error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Initialization failed' }, 400);
  }
});

api.get('/puzzle', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>({ status: 'error', message: 'postId missing from context' }, 400);
  }

  try {
    const date = todayKey();
    const puzzle = await getDailyPuzzle(postId, date);
    return c.json<PuzzleResponse>({ type: 'puzzle', puzzle });
  } catch (error) {
    console.error(`API Puzzle Error for post ${postId}:`, error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Failed to load puzzle' }, 400);
  }
});

api.post('/score', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>({ status: 'error', message: 'postId missing from context' }, 400);
  }

  const body = (await c.req.json()) as ScoreSubmitRequest;
  const height = Math.max(0, Math.round(body.height));

  try {
    const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
    const { date, bestHeightKey, lastPlayedKey, streakKey, leaderboardKey } = keys(postId, username);

    const [bestHeightRaw, lastPlayed, streakRaw] = await Promise.all([
      redis.get(bestHeightKey),
      redis.get(lastPlayedKey),
      redis.get(streakKey),
    ]);

    const previousBest = bestHeightRaw ? parseInt(bestHeightRaw) : 0;
    const isNewBest = height > previousBest;

    // Streak logic: only advances the first time a player submits on a given
    // day. Playing again the same day doesn't double-count; missing a day
    // resets the streak back to 1.
    let streak = streakRaw ? parseInt(streakRaw) : 0;
    if (lastPlayed !== date) {
      streak = lastPlayed === yesterdayKey(date) ? streak + 1 : 1;
    }

    await Promise.all([
      isNewBest ? redis.set(bestHeightKey, String(height)) : Promise.resolve(),
      redis.set(lastPlayedKey, date),
      redis.set(streakKey, String(streak)),
      redis.zAdd(leaderboardKey, { member: username, score: height }),
    ]);

    return c.json<ScoreSubmitResponse>({
      type: 'score',
      height: Math.max(height, previousBest),
      isNewBest,
      streak,
    });
  } catch (error) {
    console.error(`API Score Error for post ${postId}:`, error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Score submission failed' }, 400);
  }
});

api.get('/leaderboard', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>({ status: 'error', message: 'postId missing from context' }, 400);
  }

  const date = todayKey();
  const { leaderboardKey } = keys(postId, 'unused');

  try {
    const raw = await redis.zRange(leaderboardKey, 0, 9, { by: 'rank', reverse: true });
    const entries = (raw ?? []).map((entry) => ({
      username: entry.member,
      height: entry.score,
    }));

    return c.json<LeaderboardResponse>({ type: 'leaderboard', date, entries });
  } catch (error) {
    console.error(`API Leaderboard Error for post ${postId}:`, error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Leaderboard fetch failed' }, 400);
  }
});

api.post('/community/submit', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>({ status: 'error', message: 'postId missing from context' }, 400);
  }

  const body = (await c.req.json()) as SubmitPuzzleRequest;

  try {
    const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
    const id = await submitPuzzle(postId, username, body.pieces, body.obstacles, body.targetHeight);

    if (!id) {
      return c.json<ErrorResponse>({ status: 'error', message: 'Submission had no usable pieces' }, 400);
    }

    return c.json<SubmitPuzzleResponse>({ type: 'submit', id });
  } catch (error) {
    console.error(`API Community Submit Error for post ${postId}:`, error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Submission failed' }, 400);
  }
});

api.get('/community/list', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>({ status: 'error', message: 'postId missing from context' }, 400);
  }

  try {
    const puzzles = await listSubmissions(postId);
    return c.json<CommunityListResponse>({ type: 'community', puzzles });
  } catch (error) {
    console.error(`API Community List Error for post ${postId}:`, error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Failed to load submissions' }, 400);
  }
});

api.post('/community/vote', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>({ status: 'error', message: 'postId missing from context' }, 400);
  }

  const body = (await c.req.json()) as VoteRequest;

  try {
    const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
    const result = await voteSubmission(postId, body.id, username);

    if (!result) {
      return c.json<ErrorResponse>({ status: 'error', message: 'Submission not found' }, 400);
    }

    return c.json<VoteResponse>({ type: 'vote', id: body.id, votes: result.votes, alreadyVoted: result.alreadyVoted });
  } catch (error) {
    console.error(`API Community Vote Error for post ${postId}:`, error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Vote failed' }, 400);
  }
});
