export type PieceShape = 'rect' | 'circle' | 'triangle';

export type PieceSpec = {
  shape: PieceShape;
  /** width in px for rect/triangle, diameter for circle */
  w: number;
  /** height in px for rect/triangle, unused for circle */
  h: number;
  color: number;
};

export type ObstacleSpec = {
  x: number; // offset from platform center, in px
  w: number;
  h: number;
};

export type PuzzleConfig = {
  date: string; // YYYY-MM-DD, used as the seed key
  pieces: PieceSpec[];
  obstacles: ObstacleSpec[];
  targetHeight: number; // px above the platform surface
  source: 'daily' | 'community';
  author?: string; // set when source === 'community'
};

export type InitResponse = {
  type: 'init';
  postId: string;
  username: string;
  date: string;
  streak: number;
  bestHeight: number;
  playedToday: boolean;
};

export type PuzzleResponse = {
  type: 'puzzle';
  puzzle: PuzzleConfig;
};

export type ScoreSubmitRequest = {
  height: number;
  movesUsed: number;
  reachedTarget: boolean;
  collapsed: boolean;
};

export type ScoreSubmitResponse = {
  type: 'score';
  height: number;
  isNewBest: boolean;
  streak: number;
};

export type LeaderboardEntry = {
  username: string;
  height: number;
};

export type LeaderboardResponse = {
  type: 'leaderboard';
  date: string;
  entries: LeaderboardEntry[];
};

export type SubmitPuzzleRequest = {
  pieces: PieceSpec[];
  obstacles: ObstacleSpec[];
  targetHeight: number;
};

export type SubmitPuzzleResponse = {
  type: 'submit';
  id: string;
};

export type CommunityPuzzleSummary = {
  id: string;
  author: string;
  pieceCount: number;
  targetHeight: number;
  votes: number;
  featured: boolean;
};

export type CommunityListResponse = {
  type: 'community';
  puzzles: CommunityPuzzleSummary[];
};

export type VoteRequest = {
  id: string;
};

export type VoteResponse = {
  type: 'vote';
  id: string;
  votes: number;
  alreadyVoted: boolean;
};

