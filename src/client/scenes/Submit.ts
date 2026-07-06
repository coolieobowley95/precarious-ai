import * as Phaser from 'phaser';
import { Scene, GameObjects } from 'phaser';
import type { ObstacleSpec, PieceSpec, PieceShape, SubmitPuzzleResponse } from '../../shared/api';
import { theme } from '../theme';

const MAX_PIECES = 10;
const MAX_OBSTACLES = 3;
const MIN_TARGET = 100;
const MAX_TARGET = 500;
const TARGET_STEP = 20;

export class Submit extends Scene {
  private pieces: PieceSpec[] = [];
  private obstacles: ObstacleSpec[] = [];
  private targetHeight = 300;

  private pieceIcons: GameObjects.GameObject[] = [];
  private obstacleIcons: GameObjects.GameObject[] = [];
  private pieceCountText!: GameObjects.Text;
  private obstacleCountText!: GameObjects.Text;
  private targetText!: GameObjects.Text;
  private statusText!: GameObjects.Text;
  private submitButton!: GameObjects.Text;

  constructor() {
    super('Submit');
  }

  init(): void {
    this.pieces = [];
    this.obstacles = [];
    this.targetHeight = 300;
    this.pieceIcons = [];
    this.obstacleIcons = [];
  }

  create(): void {
    const { width } = this.scale;
    this.cameras.main.setBackgroundColor(theme.colors.bg);

    this.add
      .text(width / 2, 40, 'Design a Puzzle', {
        fontFamily: theme.font.display,
        fontSize: 32,
        color: theme.hex.accent,
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, 76, 'Add pieces and obstacles, set a target, then share it with the community.', {
        fontFamily: theme.font.body,
        fontSize: 15,
        color: theme.hex.textDim,
        align: 'center',
      })
      .setOrigin(0.5);

    // Piece palette
    this.add.text(60, 130, 'Add a piece:', this.labelStyle()).setOrigin(0, 0.5);
    this.makeButton(230, 130, '+ Rect', theme.hex.good, () => this.addPiece('rect'));
    this.makeButton(340, 130, '+ Circle', theme.hex.good, () => this.addPiece('circle'));
    this.makeButton(470, 130, '+ Triangle', theme.hex.good, () => this.addPiece('triangle'));

    this.pieceCountText = this.add.text(60, 170, '', this.labelStyle());

    // Obstacle control
    this.add.text(60, 230, 'Add an obstacle:', this.labelStyle()).setOrigin(0, 0.5);
    this.makeButton(260, 230, '+ Obstacle', theme.hex.bad, () => this.addObstacle());
    this.obstacleCountText = this.add.text(60, 270, '', this.labelStyle());

    // Target height control
    this.add.text(60, 330, 'Target height:', this.labelStyle()).setOrigin(0, 0.5);
    this.makeButton(240, 330, '-', theme.hex.panel, () => this.adjustTarget(-TARGET_STEP));
    this.targetText = this.add
      .text(300, 330, '', { fontFamily: theme.font.display, fontSize: 20, color: theme.hex.accent })
      .setOrigin(0.5);
    this.makeButton(360, 330, '+', theme.hex.panel, () => this.adjustTarget(TARGET_STEP));

    // Preview rows
    this.add.text(60, 400, 'Pieces:', this.labelStyle());
    this.add.text(60, 480, 'Obstacles:', this.labelStyle());

    this.statusText = this.add
      .text(width / 2, 600, '', { fontFamily: theme.font.body, fontSize: 16, color: theme.hex.good, align: 'center' })
      .setOrigin(0.5);

    this.submitButton = this.makeButton(width / 2 - 90, 660, 'Submit Puzzle', theme.hex.good, () =>
      void this.submit()
    );
    this.makeButton(width / 2 + 90, 660, 'Back', theme.hex.panel, () => this.scene.start('MainMenu'));

    this.refreshCounts();
  }

  private labelStyle() {
    return { fontFamily: theme.font.body, fontSize: 16, color: theme.hex.text };
  }

  private makeButton(x: number, y: number, label: string, color: string, onClick: () => void): GameObjects.Text {
    return this.add
      .text(x, y, label, {
        fontFamily: theme.font.display,
        fontSize: 16,
        color: theme.hex.text,
        backgroundColor: color,
        padding: { x: 14, y: 8 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', onClick);
  }

  private addPiece(shape: PieceShape): void {
    if (this.pieces.length >= MAX_PIECES) {
      this.flashStatus('Max 10 pieces for a playable puzzle.', theme.hex.bad);
      return;
    }
    const color = theme.pieceColors[this.pieces.length % theme.pieceColors.length]!;
    if (shape === 'circle') {
      this.pieces.push({ shape, w: 48, h: 48, color });
    } else if (shape === 'triangle') {
      this.pieces.push({ shape, w: 70, h: 60, color });
    } else {
      this.pieces.push({ shape, w: 90, h: 40, color });
    }
    this.refreshPieceRow();
  }

  private addObstacle(): void {
    if (this.obstacles.length >= MAX_OBSTACLES) {
      this.flashStatus('Max 3 obstacles.', theme.hex.bad);
      return;
    }
    const x = Phaser.Math.Between(-140, 140);
    this.obstacles.push({ x, w: 24, h: 70 });
    this.refreshObstacleRow();
  }

  private adjustTarget(delta: number): void {
    this.targetHeight = Phaser.Math.Clamp(this.targetHeight + delta, MIN_TARGET, MAX_TARGET);
    this.refreshCounts();
  }

  private refreshPieceRow(): void {
    for (const icon of this.pieceIcons) icon.destroy();
    this.pieceIcons = [];

    this.pieces.forEach((piece, i) => {
      const x = 80 + i * 46;
      const y = 430;
      let shape: GameObjects.Shape;
      if (piece.shape === 'circle') {
        shape = this.add.circle(x, y, 16, piece.color);
      } else if (piece.shape === 'triangle') {
        shape = this.add.triangle(x, y - 14, 0, 28, 28, 28, 14, 0, piece.color);
      } else {
        shape = this.add.rectangle(x, y, 32, 22, piece.color);
      }
      shape
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => {
          this.pieces.splice(i, 1);
          this.refreshPieceRow();
        });
      this.pieceIcons.push(shape);
    });

    this.refreshCounts();
  }

  private refreshObstacleRow(): void {
    for (const icon of this.obstacleIcons) icon.destroy();
    this.obstacleIcons = [];

    this.obstacles.forEach((obstacle, i) => {
      const x = 80 + i * 46;
      const y = 510;
      const shape = this.add
        .rectangle(x, y, Math.max(16, obstacle.w), Math.max(24, obstacle.h * 0.6), theme.colors.obstacle)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => {
          this.obstacles.splice(i, 1);
          this.refreshObstacleRow();
        });
      this.obstacleIcons.push(shape);
    });

    this.refreshCounts();
  }

  private refreshCounts(): void {
    this.pieceCountText.setText(`${this.pieces.length} / ${MAX_PIECES} pieces (tap an icon to remove)`);
    this.obstacleCountText.setText(`${this.obstacles.length} / ${MAX_OBSTACLES} obstacles (tap an icon to remove)`);
    this.targetText.setText(`${this.targetHeight}px`);
  }

  private flashStatus(message: string, color: string): void {
    this.statusText.setColor(color);
    this.statusText.setText(message);
  }

  private async submit(): Promise<void> {
    if (this.pieces.length === 0) {
      this.flashStatus('Add at least one piece before submitting.', theme.hex.bad);
      return;
    }

    this.submitButton.disableInteractive();
    this.flashStatus('Submitting\u2026', theme.hex.textDim);

    try {
      const response = await fetch('/api/community/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pieces: this.pieces,
          obstacles: this.obstacles,
          targetHeight: this.targetHeight,
        }),
      });
      if (!response.ok) throw new Error(`API error: ${response.status}`);
      (await response.json()) as SubmitPuzzleResponse;

      this.flashStatus('Submitted! Other players can vote on it now.', theme.hex.good);
      this.time.delayedCall(1400, () => this.scene.start('MainMenu'));
    } catch (error) {
      console.error('Failed to submit puzzle:', error);
      this.flashStatus('Something went wrong. Try again.', theme.hex.bad);
      this.submitButton.setInteractive({ useHandCursor: true });
    }
  }
}
