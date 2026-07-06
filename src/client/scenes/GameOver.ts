import { Scene, GameObjects } from 'phaser';
import type { InitResponse } from '../../shared/api';
import { theme } from '../theme';

type GameOverData = {
  height: number;
  reachedTarget: boolean;
  collapsed: boolean;
};

export class GameOver extends Scene {
  private result: GameOverData = { height: 0, reachedTarget: false, collapsed: false };

  constructor() {
    super('GameOver');
  }

  init(data: GameOverData): void {
    this.result = data;
  }

  create(): void {
    const { width, height } = this.scale;
    this.drawBackground(width, height);

    const headline = this.result.collapsed
      ? 'It toppled!'
      : this.result.reachedTarget
        ? 'Target reached!'
        : 'Out of pieces';

    this.add
      .text(width / 2, height * 0.22, headline, {
        fontFamily: theme.font.display,
        fontSize: 44,
        color: this.result.reachedTarget ? theme.hex.good : theme.hex.accent,
        stroke: '#000000',
        strokeThickness: 6,
        align: 'center',
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, height * 0.33, `You reached ${this.result.height}px`, {
        fontFamily: theme.font.body,
        fontSize: 26,
        color: theme.hex.text,
        align: 'center',
      })
      .setOrigin(0.5);

    const streakText = this.add
      .text(width / 2, height * 0.42, '', {
        fontFamily: theme.font.body,
        fontSize: 18,
        color: theme.hex.textDim,
        align: 'center',
      })
      .setOrigin(0.5);

    void this.loadStreak(streakText);

    this.add
      .text(width / 2, height * 0.5, 'Come back tomorrow for a brand new stack.', {
        fontFamily: theme.font.body,
        fontSize: 16,
        color: theme.hex.textDim,
        align: 'center',
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, height * 0.58, 'Feeling creative? Design your own puzzle for others to try.', {
        fontFamily: theme.font.body,
        fontSize: 15,
        color: theme.hex.textDim,
        align: 'center',
        wordWrap: { width: width * 0.7 },
      })
      .setOrigin(0.5);

    this.makeButton(width / 2, height * 0.68, 'Back to Menu', theme.hex.panel, 22, () =>
      this.scene.start('MainMenu')
    );

    this.makeButton(width / 2 - 130, height * 0.78, 'Design a Puzzle', theme.hex.good, 15, () =>
      this.scene.start('Submit')
    );
    this.makeButton(width / 2 + 130, height * 0.78, 'Vote on Puzzles', theme.hex.panel, 15, () =>
      this.scene.start('Community')
    );
  }

  private drawBackground(width: number, height: number): void {
    const g = this.add.graphics();
    g.fillGradientStyle(theme.colors.bg, theme.colors.bg, theme.colors.bgLight, theme.colors.bgLight, 1);
    g.fillRect(0, 0, width, height);
  }

  private makeButton(
    x: number,
    y: number,
    label: string,
    color: string,
    fontSize: number,
    onClick: () => void
  ): GameObjects.Text {
    return this.add
      .text(x, y, label, {
        fontFamily: theme.font.display,
        fontSize,
        color: theme.hex.text,
        backgroundColor: color,
        padding: { x: 18, y: 10 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', onClick);
  }

  private async loadStreak(target: GameObjects.Text): Promise<void> {
    try {
      const response = await fetch('/api/init');
      if (!response.ok) throw new Error(`API error: ${response.status}`);
      const data = (await response.json()) as InitResponse;
      target.setText(`Streak: ${data.streak} day${data.streak === 1 ? '' : 's'} \u00b7 Best: ${data.bestHeight}px`);
    } catch (error) {
      console.error('Failed to load streak info:', error);
    }
  }
}
