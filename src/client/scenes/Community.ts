import * as Phaser from 'phaser';
import { Scene, GameObjects } from 'phaser';
import type { CommunityListResponse, CommunityPuzzleSummary, VoteResponse } from '../../shared/api';
import { theme } from '../theme';

const PAGE_SIZE = 6;

export class Community extends Scene {
  private puzzles: CommunityPuzzleSummary[] = [];
  private page = 0;
  private rowContainer!: GameObjects.Container;
  private statusText!: GameObjects.Text;
  private pageText!: GameObjects.Text;
  private votedIds = new Set<string>();

  constructor() {
    super('Community');
  }

  init(): void {
    this.puzzles = [];
    this.page = 0;
    this.votedIds = new Set();
  }

  create(): void {
    const { width } = this.scale;
    this.cameras.main.setBackgroundColor(theme.colors.bg);

    this.add
      .text(width / 2, 40, 'Community Puzzles', {
        fontFamily: theme.font.display,
        fontSize: 32,
        color: theme.hex.accent,
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, 76, 'Vote up your favorites \u2014 the top-voted design gets featured as a future daily puzzle.', {
        fontFamily: theme.font.body,
        fontSize: 15,
        color: theme.hex.textDim,
        align: 'center',
      })
      .setOrigin(0.5);

    this.statusText = this.add
      .text(width / 2, 130, 'Loading submissions\u2026', { fontFamily: theme.font.body, fontSize: 16, color: theme.hex.textDim })
      .setOrigin(0.5);

    this.rowContainer = this.add.container(0, 0);

    this.pageText = this.add
      .text(width / 2, 700, '', { fontFamily: theme.font.body, fontSize: 14, color: theme.hex.textDim })
      .setOrigin(0.5);

    this.makeButton(width / 2 - 200, 700, '\u25c0 Prev', () => this.changePage(-1));
    this.makeButton(width / 2 + 200, 700, 'Next \u25b6', () => this.changePage(1));
    this.makeButton(width / 2, 740, 'Back to Menu', () => this.scene.start('MainMenu'));

    void this.loadList();
  }

  private makeButton(x: number, y: number, label: string, onClick: () => void): GameObjects.Text {
    return this.add
      .text(x, y, label, {
        fontFamily: theme.font.display,
        fontSize: 15,
        color: theme.hex.text,
        backgroundColor: theme.hex.panel,
        padding: { x: 12, y: 6 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', onClick);
  }

  private async loadList(): Promise<void> {
    try {
      const response = await fetch('/api/community/list');
      if (!response.ok) throw new Error(`API error: ${response.status}`);
      const data = (await response.json()) as CommunityListResponse;
      this.puzzles = data.puzzles;

      this.statusText.setText(
        this.puzzles.length === 0
          ? 'No submissions yet \u2014 be the first! Design one from the main menu.'
          : ''
      );
      this.renderPage();
    } catch (error) {
      console.error('Failed to load community list:', error);
      this.statusText.setText('Could not load submissions. Please try again.');
    }
  }

  private changePage(delta: number): void {
    const maxPage = Math.max(0, Math.ceil(this.puzzles.length / PAGE_SIZE) - 1);
    this.page = Phaser.Math.Clamp(this.page + delta, 0, maxPage);
    this.renderPage();
  }

  private renderPage(): void {
    this.rowContainer.removeAll(true);

    const start = this.page * PAGE_SIZE;
    const pageItems = this.puzzles.slice(start, start + PAGE_SIZE);
    const maxPage = Math.max(0, Math.ceil(this.puzzles.length / PAGE_SIZE) - 1);
    this.pageText.setText(this.puzzles.length > 0 ? `Page ${this.page + 1} / ${maxPage + 1}` : '');

    pageItems.forEach((puzzle, i) => {
      const y = 180 + i * 78;
      this.rowContainer.add(this.buildRow(puzzle, y, start + i));
    });
  }

  private buildRow(puzzle: CommunityPuzzleSummary, y: number, rank: number): GameObjects.Container {
    const { width } = this.scale;
    const container = this.add.container(0, y);

    const bg = this.add.rectangle(width / 2, 0, width - 80, 64, theme.colors.panel).setOrigin(0.5);
    container.add(bg);

    const featuredTag = puzzle.featured ? ' \u2b50 Featured' : '';
    const summary = this.add
      .text(
        70,
        0,
        `#${rank + 1}  u/${puzzle.author}  \u2014  ${puzzle.pieceCount} pieces, target ${puzzle.targetHeight}px${featuredTag}`,
        { fontFamily: theme.font.body, fontSize: 15, color: theme.hex.text }
      )
      .setOrigin(0, 0.5);
    container.add(summary);

    const votesText = this.add
      .text(width - 220, 0, `${puzzle.votes} votes`, {
        fontFamily: theme.font.display,
        fontSize: 15,
        color: theme.hex.accent,
      })
      .setOrigin(0, 0.5);
    container.add(votesText);

    const alreadyVoted = this.votedIds.has(puzzle.id);
    const voteButton = this.add
      .text(width - 110, 0, alreadyVoted ? 'Voted' : 'Vote \u25b2', {
        fontFamily: theme.font.display,
        fontSize: 15,
        color: theme.hex.text,
        backgroundColor: alreadyVoted ? theme.hex.textDim : theme.hex.good,
        padding: { x: 12, y: 6 },
      })
      .setOrigin(0, 0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => void this.castVote(puzzle, votesText, voteButton));
    container.add(voteButton);

    return container;
  }

  private async castVote(
    puzzle: CommunityPuzzleSummary,
    votesText: GameObjects.Text,
    voteButton: GameObjects.Text
  ): Promise<void> {
    if (this.votedIds.has(puzzle.id)) return;

    voteButton.disableInteractive();
    try {
      const response = await fetch('/api/community/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: puzzle.id }),
      });
      if (!response.ok) throw new Error(`API error: ${response.status}`);
      const data = (await response.json()) as VoteResponse;

      this.votedIds.add(puzzle.id);
      votesText.setText(`${data.votes} votes`);
      voteButton.setText(data.alreadyVoted ? 'Voted' : 'Voted \u2713');
      voteButton.setStyle({ backgroundColor: theme.hex.textDim });
    } catch (error) {
      console.error('Failed to cast vote:', error);
      voteButton.setInteractive({ useHandCursor: true });
    }
  }
}
