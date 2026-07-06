import type { ObstacleSpec, PieceSpec, PieceShape, PuzzleConfig } from '../../shared/api';

/**
 * Small, fast, deterministic string hash -> 32-bit seed.
 * Same input string always produces the same seed.
 */
function hashStringToSeed(input: string): number {
  let h = 1779033703 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    h = Math.imul(h ^ input.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return h >>> 0;
}

/**
 * mulberry32 — tiny deterministic PRNG. Given the same seed it always
 * produces the same sequence, which is what lets every player on the
 * same post see the exact same daily puzzle.
 */
function mulberry32(seed: number) {
  let a = seed;
  return function random(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SHAPES: PieceShape[] = ['rect', 'rect', 'rect', 'circle', 'triangle'];
const COLORS = [0xff6b6b, 0xffd166, 0x06d6a0, 0x4cc9f0, 0xc77dff, 0xf4a261];

/** Returns today's date as YYYY-MM-DD in UTC, used as the daily seed key. */
export function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Builds the full daily puzzle deterministically from a date + postId.
 * Every player who opens this post on this date gets identical pieces,
 * obstacles, and target height — same idea as a Wordle-style shared puzzle.
 */
export function generatePuzzle(date: string, postId: string): PuzzleConfig {
  const rand = mulberry32(hashStringToSeed(`${date}:${postId}`));

  const pieceCount = 7;
  const pieces: PieceSpec[] = [];
  for (let i = 0; i < pieceCount; i++) {
    const shape = SHAPES[Math.floor(rand() * SHAPES.length)]!;
    const color = COLORS[Math.floor(rand() * COLORS.length)]!;

    if (shape === 'circle') {
      const d = 36 + Math.floor(rand() * 34); // 36-70
      pieces.push({ shape, w: d, h: d, color });
    } else if (shape === 'triangle') {
      const w = 50 + Math.floor(rand() * 50); // 50-100
      const h = 40 + Math.floor(rand() * 40); // 40-80
      pieces.push({ shape, w, h, color });
    } else {
      const w = 60 + Math.floor(rand() * 90); // 60-150
      const h = 24 + Math.floor(rand() * 36); // 24-60
      pieces.push({ shape, w, h, color });
    }
  }

  // 0-2 static obstacles on the platform to force players around them
  const obstacleCount = Math.floor(rand() * 3);
  const obstacles: ObstacleSpec[] = [];
  for (let i = 0; i < obstacleCount; i++) {
    obstacles.push({
      x: Math.round((rand() - 0.5) * 160),
      w: 20 + Math.floor(rand() * 20),
      h: 40 + Math.floor(rand() * 60),
    });
  }

  const targetHeight = 260 + Math.floor(rand() * 120); // 260-380 px

  return { date, pieces, obstacles, targetHeight, source: 'daily' };
}

/**
 * Wraps a community-submitted layout in the same PuzzleConfig shape the
 * client already knows how to render, so Game.ts doesn't need to know
 * whether today's puzzle came from the generator or from a player.
 */
export function puzzleFromSubmission(
  date: string,
  author: string,
  pieces: PieceSpec[],
  obstacles: ObstacleSpec[],
  targetHeight: number
): PuzzleConfig {
  return { date, pieces, obstacles, targetHeight, source: 'community', author };
}

const MAX_PIECES = 10;
const MAX_OBSTACLES = 3;
const MIN_TARGET = 100;
const MAX_TARGET = 500;

function clamp(value: number, min: number, max: number): number {
  if (typeof value !== 'number' || Number.isNaN(value)) return min;
  return Math.min(Math.max(value, min), max);
}

/**
 * Clamps a community submission into safe bounds so a malformed or
 * malicious request can't create an unplayable (or exploit-y) puzzle.
 * Returns null if nothing usable is left after clamping.
 */
export function sanitizeSubmission(
  pieces: PieceSpec[],
  obstacles: ObstacleSpec[],
  targetHeight: number
): { pieces: PieceSpec[]; obstacles: ObstacleSpec[]; targetHeight: number } | null {
  const validShapes: PieceShape[] = ['rect', 'circle', 'triangle'];

  const cleanPieces: PieceSpec[] = (Array.isArray(pieces) ? pieces : [])
    .filter((p) => p && validShapes.includes(p.shape))
    .slice(0, MAX_PIECES)
    .map((p) => ({
      shape: p.shape,
      w: Math.round(clamp(p.w, 20, 160)),
      h: Math.round(clamp(p.h, 20, 100)),
      color: typeof p.color === 'number' ? p.color : 0x4cc9f0,
    }));

  if (cleanPieces.length === 0) return null;

  const cleanObstacles: ObstacleSpec[] = (Array.isArray(obstacles) ? obstacles : [])
    .slice(0, MAX_OBSTACLES)
    .map((o) => ({
      x: Math.round(clamp(o.x, -160, 160)),
      w: Math.round(clamp(o.w, 10, 60)),
      h: Math.round(clamp(o.h, 20, 140)),
    }));

  const cleanTarget = Math.round(clamp(targetHeight, MIN_TARGET, MAX_TARGET));

  return { pieces: cleanPieces, obstacles: cleanObstacles, targetHeight: cleanTarget };
}
