import { Scene, GameObjects } from 'phaser';
import * as Phaser from 'phaser';
import type { InitResponse } from '../../shared/api';
import { theme } from '../theme';

export class MainMenu extends Scene {
  private statsText: GameObjects.Text | null = null;

  constructor() {
    super('MainMenu');
  }

  init(): void {
    this.statsText = null;
  }

  create(): void {
    const { width, height } = this.scale;
    this.drawBackground(width, height);
    this.drawLogoMark(width / 2, height * 0.16);

    this.add
      .text(width / 2, height * 0.28, 'PRECARIOUS', {
        fontFamily: theme.font.display,
        fontSize: 56,
        color: theme.hex.accent,
        stroke: '#000000',
        strokeThickness: 8,
        align: 'center',
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, height * 0.36, 'Stack today\u2019s pieces as high as you dare.', {
        fontFamily: theme.font.body,
        fontSize: 20,
        color: theme.hex.textDim,
        align: 'center',
      })
      .setOrigin(0.5);

    this.statsText = this.add
      .text(width / 2, height * 0.45, 'Loading\u2026', {
        fontFamily: theme.font.body,
        fontSize: 17,
        color: theme.hex.textDim,
        align: 'center',
        wordWrap: { width: width * 0.8 },
      })
      .setOrigin(0.5);

    this.makePrimaryButton(width / 2, height * 0.58, 'Play', () => this.scene.start('Game'));

    this.makeSecondaryButton(width / 2 - 130, height * 0.7, 'Design a Puzzle', () =>
      this.scene.start('Submit')
    );
    this.makeSecondaryButton(width / 2 + 130, height * 0.7, 'Vote on Puzzles', () =>
      this.scene.start('Community')
    );

    void this.loadStats();
  }

  /** Soft vertical gradient — reads as a designed background rather than a flat default color. */
  private drawBackground(width: number, height: number): void {
    const g = this.add.graphics();
    g.fillGradientStyle(theme.colors.bg, theme.colors.bg, theme.colors.bgLight, theme.colors.bgLight, 1);
    g.fillRect(0, 0, width, height);
  }

  /** A small leaning stack-of-blocks mark, drawn with primitives so no external art is needed. */
  private drawLogoMark(x: number, y: number): void {
    const g = this.add.graphics();
    g.fillStyle(theme.colors.good, 1);
    g.fillRect(x - 30, y + 14, 60, 16);
    g.fillStyle(theme.colors.accent, 1);
    g.fillRect(x - 20, y - 4, 46, 16);
    g.fillStyle(theme.colors.bad, 1);
    g.save();
    g.translateCanvas(x + 10, y - 24);
    g.rotateCanvas(Phaser.Math.DegToRad(-8));
    g.fillRect(-16, -8, 34, 14);
    g.restore();
  }

  private makePrimaryButton(x: number, y: number, label: string, onClick: () => void): void {
    const button = this.add
      .text(x, y, label, {
        fontFamily: theme.font.display,
        fontSize: 32,
        color: theme.hex.text,
        backgroundColor: theme.hex.good,
        padding: { x: 36, y: 14 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => button.setScale(1.04))
      .on('pointerout', () => button.setScale(1))
      .on('pointerdown', onClick);
  }

  private makeSecondaryButton(x: number, y: number, label: string, onClick: () => void): void {
    const button = this.add
      .text(x, y, label, {
        fontFamily: theme.font.display,
        fontSize: 16,
        color: theme.hex.text,
        backgroundColor: theme.hex.panel,
        padding: { x: 16, y: 10 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => button.setScale(1.03))
      .on('pointerout', () => button.setScale(1))
      .on('pointerdown', onClick);
  }

  private async loadStats(): Promise<void> {
    try {
      const response = await fetch('/api/init');
      if (!response.ok) throw new Error(`API error: ${response.status}`);
      const data = (await response.json()) as InitResponse;

      const streakPart = data.streak > 0 ? `\u{1F525} ${data.streak} day streak` : 'Start your streak today';
      const bestPart = data.bestHeight > 0 ? `Personal best: ${data.bestHeight}px` : 'No attempts yet';
      const playedPart = data.playedToday
        ? ' \u2014 you\u2019ve already played today, come back tomorrow for a new stack'
        : '';

      this.statsText?.setText(`${streakPart} \u00b7 ${bestPart}${playedPart}`);
    } catch (error) {
      console.error('Failed to load stats:', error);
      this.statsText?.setText('');
    }
  }
}
