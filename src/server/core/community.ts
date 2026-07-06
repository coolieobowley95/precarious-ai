import { redis } from '@devvit/web/server';
import type { CommunityPuzzleSummary, ObstacleSpec, PieceSpec, PuzzleConfig } from '../../shared/api';
import { generatePuzzle, puzzleFromSubmission, sanitizeSubmission } from './puzzle';

const MIN_VOTES_TO_FEATURE = 3;
const LIST_LIMIT = 20;

function submissionKey(postId: string, id: string) {
  return `precarious:${postId}:submission:${id}`;
}
function submissionsIndexKey(postId: string) {
  return `precarious:${postId}:submissions`;
}
function votedKey(postId: string, id: string) {
  return `precarious:${postId}:voted:${id}`;
}
function featuredKey(postId: string, date: string) {
  return `precarious:${postId}:featured:${date}`;
}
function featuredUsedKey(postId: string) {
  return `precarious:${postId}:featured-used`;
}

function randomId(): string {
  // crypto.randomUUID is available globally in Node 22+
  return crypto.randomUUID().slice(0, 8);
}

function parsePieceCount(pieces: string | undefined): number {
  try {
    return (JSON.parse(pieces ?? '[]') as PieceSpec[]).length;
  } catch {
    return 0;
  }
}

export async function submitPuzzle(
  postId: string,
  author: string,
  pieces: PieceSpec[],
  obstacles: ObstacleSpec[],
  targetHeight: number
): Promise<string | null> {
  const clean = sanitizeSubmission(pieces, obstacles, targetHeight);
  if (!clean) return null;

  const id = randomId();
  await Promise.all([
    redis.hSet(submissionKey(postId, id), {
      author,
      pieces: JSON.stringify(clean.pieces),
      obstacles: JSON.stringify(clean.obstacles),
      targetHeight: String(clean.targetHeight),
      createdAt: String(Date.now()),
    }),
    redis.zAdd(submissionsIndexKey(postId), { member: id, score: 0 }),
  ]);

  return id;
}

export async function listSubmissions(postId: string): Promise<CommunityPuzzleSummary[]> {
  const ranked = await redis.zRange(submissionsIndexKey(postId), 0, LIST_LIMIT - 1, {
    by: 'rank',
    reverse: true,
  });

  const summaries: CommunityPuzzleSummary[] = [];
  for (const entry of ranked ?? []) {
    const data = await redis.hGetAll(submissionKey(postId, entry.member));
    if (!data || !data.author) continue;

    const featuredFlag = await redis.hGet(featuredUsedKey(postId), entry.member);
    const pieceCount = parsePieceCount(data.pieces);

    summaries.push({
      id: entry.member,
      author: data.author,
      pieceCount,
      targetHeight: data.targetHeight ? parseInt(data.targetHeight) : 0,
      votes: entry.score,
      featured: featuredFlag === '1',
    });
  }

  return summaries;
}

export async function voteSubmission(
  postId: string,
  id: string,
  username: string
): Promise<{ votes: number; alreadyVoted: boolean } | null> {
  const exists = await redis.hGetAll(submissionKey(postId, id));
  if (!exists || !exists.author) return null;

  const isNewVote = await redis.hSetNX(votedKey(postId, id), username, '1');

  if (isNewVote === 1) {
    const votes = await redis.zIncrBy(submissionsIndexKey(postId), id, 1);
    return { votes, alreadyVoted: false };
  }

  const votes = (await redis.zScore(submissionsIndexKey(postId), id)) ?? 0;
  return { votes, alreadyVoted: true };
}

/**
 * Returns today's puzzle: a previously-promoted community puzzle if one
 * exists for this date, otherwise tries to promote the current top-voted
 * eligible submission, otherwise falls back to the procedural generator.
 */
export async function getDailyPuzzle(postId: string, date: string): Promise<PuzzleConfig> {
  const existingFeatured = await redis.get(featuredKey(postId, date));
  if (existingFeatured) {
    try {
      return JSON.parse(existingFeatured) as PuzzleConfig;
    } catch {
      // fall through to regenerate if the stored JSON is somehow corrupt
    }
  }

  const candidates = await redis.zRange(submissionsIndexKey(postId), 0, 4, {
    by: 'rank',
    reverse: true,
  });

  for (const candidate of candidates ?? []) {
    if (candidate.score < MIN_VOTES_TO_FEATURE) break; // sorted descending, so we can stop early

    const alreadyUsed = await redis.hGet(featuredUsedKey(postId), candidate.member);
    if (alreadyUsed === '1') continue;

    const data = await redis.hGetAll(submissionKey(postId, candidate.member));
    if (!data || !data.author) continue;

    try {
      const pieces = JSON.parse(data.pieces ?? '[]') as PieceSpec[];
      const obstacles = JSON.parse(data.obstacles ?? '[]') as ObstacleSpec[];
      const targetHeight = data.targetHeight ? parseInt(data.targetHeight) : 300;

      const puzzle = puzzleFromSubmission(date, data.author, pieces, obstacles, targetHeight);

      await Promise.all([
        redis.set(featuredKey(postId, date), JSON.stringify(puzzle)),
        redis.hSet(featuredUsedKey(postId), { [candidate.member]: '1' }),
      ]);

      return puzzle;
    } catch (error) {
      console.error(`Failed to promote submission ${candidate.member}:`, error);
      continue;
    }
  }

  return generatePuzzle(date, postId);
}
