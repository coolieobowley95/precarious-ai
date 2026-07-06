import { Scene } from 'phaser';
import * as Phaser from 'phaser';
import type {
  PieceSpec,
  PuzzleConfig,
  PuzzleResponse,
  ScoreSubmitRequest,
  ScoreSubmitResponse,
} from '../../shared/api';
import { theme } from '../theme';

type PlacedPiece = {
  body: MatterJS.BodyType;
  visual: Phaser.GameObjects.Shape;
  shadow: Phaser.GameObjects.Ellipse;
};

const TOPPLE_ANGLE_DEG = 55;
const SETTLE_FRAMES = 24; // ~0.4s at 60fps of near-zero motion counts as "settled"
const SETTLE_SPEED_THRESHOLD = 0.05;

/**
 * Vertices for an isoceles triangle: apex centered at top, flat base at bottom.
 * Used for BOTH the visual and the Matter body so the drawn shape and the
 * actual collision hitbox are identical — using Matter's regular-polygon
 * helper here would silently create a different (equilateral) shape that
 * ignores `h` entirely and drifts from what the player sees.
 */
function triangleVertices(w: number, h: number): { x: number; y: number }[] {
  return [
    { x: 0, y: h },
    { x: w, y: h },
    { x: w / 2, y: 0 },
  ];
}

/**
 * Phaser's Polygon shape anchors on the bounding-box center by default, but
 * Matter's fromVertices anchors a body on the vertex centroid — for an
 * asymmetric shape like our triangle those two points aren't the same. This
 * returns the origin fraction that makes the visual's anchor match the
 * physics body's anchor, so they stay pixel-aligned every frame.
 */
function triangleOriginY(h: number): number {
  const centroidY = (h + h + 0) / 3; // average of the three vertex y's above
  return centroidY / h;
}

export class Game extends Scene {
  // World geometry (fixed, independent of screen size — camera handles fit)
  private readonly worldW = 1024;
  private readonly worldH = 768;
  private readonly platformY = 620;
  private readonly platformW = 220;
  private readonly platformCenterX = 512;
  private readonly floorCollapseY = 760;
  private readonly spawnY = 120;

  private puzzle: PuzzleConfig | null = null;
  private placed: PlacedPiece[] = [];
  private pieceIndex = 0;
  private movesUsed = 0;
  private bestHeightThisRun = 0;
  private targetFlashed = false;

  private activeVisual: Phaser.GameObjects.Shape | null = null;
  private activeSpec: PieceSpec | null = null;
  private isDragging = false;
  private isDropped = false;
  private settleCounter = 0;
  private ended = false;

  private heightText!: Phaser.GameObjects.Text;
  private targetLine!: Phaser.GameObjects.Graphics;
  private movesText!: Phaser.GameObjects.Text;
  private bankButton!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;
  private creditText!: Phaser.GameObjects.Text;

  constructor() {
    super('Game');
  }

  init(): void {
    this.placed = [];
    this.pieceIndex = 0;
    this.movesUsed = 0;
    this.bestHeightThisRun = 0;
    this.targetFlashed = false;
    this.activeVisual = null;
    this.activeSpec = null;
    this.isDragging = false;
    this.isDropped = false;
    this.settleCounter = 0;
    this.ended = false;
  }

  create(): void {
    this.drawSky();
    this.matter.world.setBounds(0, 0, this.worldW, this.worldH + 200);

    // Invisible side walls so pieces can't be dragged/dropped off-world
    this.matter.add.rectangle(-10, this.worldH / 2, 20, this.worldH * 2, { isStatic: true });
    this.matter.add.rectangle(this.worldW + 10, this.worldH / 2, 20, this.worldH * 2, {
      isStatic: true,
    });

    this.statusText = this.add
      .text(this.worldW / 2, 40, 'Loading today\u2019s puzzle\u2026', {
        fontFamily: theme.font.body,
        fontSize: 22,
        color: theme.hex.text,
      })
      .setOrigin(0.5)
      .setDepth(10);

    this.creditText = this.add
      .text(this.worldW / 2, 66, '', {
        fontFamily: theme.font.body,
        fontSize: 14,
        color: theme.hex.textDim,
      })
      .setOrigin(0.5)
      .setDepth(10);

    this.heightText = this.add
      .text(20, 20, '', { fontFamily: theme.font.display, fontSize: 20, color: theme.hex.accent })
      .setDepth(10);

    this.movesText = this.add
      .text(20, 48, '', { fontFamily: theme.font.body, fontSize: 16, color: theme.hex.textDim })
      .setDepth(10);

    this.bankButton = this.add
      .text(this.worldW - 20, 20, 'Bank Score \u2705', {
        fontFamily: theme.font.display,
        fontSize: 18,
        color: theme.hex.good,
        backgroundColor: theme.hex.panel,
        padding: { x: 12, y: 8 },
      })
      .setOrigin(1, 0)
      .setDepth(10)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.finishRun(false))
      .setVisible(false);

    this.targetLine = this.add.graphics().setDepth(5);

    void this.loadPuzzle();

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => this.onPointerMove(pointer));
    this.input.on('pointerup', () => this.onPointerUp());
  }

  /** Soft vertical gradient sky instead of a flat fill — reads as designed, not default. */
  private drawSky(): void {
    const g = this.add.graphics().setDepth(-10);
    g.fillGradientStyle(theme.colors.bg, theme.colors.bg, theme.colors.bgLight, theme.colors.bgLight, 1);
    g.fillRect(0, 0, this.worldW, this.worldH + 200);
  }

  private async loadPuzzle(): Promise<void> {
    try {
      const response = await fetch('/api/puzzle');
      if (!response.ok) throw new Error(`API error: ${response.status}`);
      const data = (await response.json()) as PuzzleResponse;
      this.puzzle = data.puzzle;
      this.statusText.setText(`Reach the line \u2014 ${this.puzzle.pieces.length} pieces to place`);
      this.creditText.setText(
        this.puzzle.source === 'community' && this.puzzle.author
          ? `Community puzzle by u/${this.puzzle.author}`
          : ''
      );
      this.buildPlatform();
      this.drawTargetLine();
      this.updateHud();
      this.spawnNextPiece();
    } catch (error) {
      console.error('Failed to load puzzle:', error);
      this.statusText.setText('Could not load today\u2019s puzzle. Please try again.');
    }
  }

  private buildPlatform(): void {
    if (!this.puzzle) return;

    // The platform itself
    this.add.rectangle(this.platformCenterX, this.platformY, this.platformW, 24, theme.colors.platform);
    this.matter.add.rectangle(this.platformCenterX, this.platformY, this.platformW, 24, {
      isStatic: true,
      friction: 0.8,
    });

    // Ground beneath, purely visual, so the world doesn't look like it floats
    this.add.rectangle(this.platformCenterX, this.platformY + 90, this.worldW, 140, theme.colors.ground);

    // Daily obstacles
    for (const obstacle of this.puzzle.obstacles) {
      const x = this.platformCenterX + obstacle.x;
      const topY = this.platformY - 12 - obstacle.h / 2;
      this.add.rectangle(x, topY, obstacle.w, obstacle.h, theme.colors.obstacle);
      this.matter.add.rectangle(x, topY, obstacle.w, obstacle.h, { isStatic: true });
    }
  }

  private drawTargetLine(): void {
    if (!this.puzzle) return;
    const y = this.platformY - 12 - this.puzzle.targetHeight;
    this.targetLine.clear();
    this.targetLine.lineStyle(2, theme.colors.accent, 0.9);
    for (let x = 0; x < this.worldW; x += 24) {
      this.targetLine.lineBetween(x, y, x + 12, y);
    }
    this.add
      .text(12, y - 18, `Target: ${this.puzzle.targetHeight}`, {
        fontFamily: theme.font.body,
        fontSize: 14,
        color: theme.hex.accent,
      })
      .setDepth(5);
  }

  private spawnNextPiece(): void {
    if (!this.puzzle) return;
    if (this.pieceIndex >= this.puzzle.pieces.length) {
      this.finishRun(false);
      return;
    }

    const spec = this.puzzle.pieces[this.pieceIndex]!;
    this.activeSpec = spec;
    this.activeVisual = this.createVisual(spec, this.platformCenterX, this.spawnY);
    this.isDropped = false;
    this.isDragging = false;
    this.settleCounter = 0;

    this.statusText.setText(
      `Piece ${this.pieceIndex + 1} of ${this.puzzle.pieces.length} \u2014 drag left/right, release to drop`
    );
  }

  private createVisual(spec: PieceSpec, x: number, y: number): Phaser.GameObjects.Shape {
    if (spec.shape === 'circle') {
      return this.add.circle(x, y, spec.w / 2, spec.color).setStrokeStyle(2, 0x000000, 0.3);
    }
    if (spec.shape === 'triangle') {
      const verts = triangleVertices(spec.w, spec.h);
      return this.add
        .polygon(x, y, verts, spec.color)
        .setOrigin(0.5, triangleOriginY(spec.h))
        .setStrokeStyle(2, 0x000000, 0.3);
    }
    return this.add.rectangle(x, y, spec.w, spec.h, spec.color).setStrokeStyle(2, 0x000000, 0.3);
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.activeVisual || this.isDropped) return;
    if (!pointer.isDown) return;
    this.isDragging = true;
    const clampedX = Phaser.Math.Clamp(pointer.worldX, 24, this.worldW - 24);
    this.activeVisual.setPosition(clampedX, this.spawnY);
  }

  private onPointerUp(): void {
    if (!this.activeVisual || !this.activeSpec || this.isDropped) return;
    if (!this.isDragging) return; // require an intentional drag, not a stray tap
    this.dropActivePiece();
  }

  private dropActivePiece(): void {
    if (!this.activeVisual || !this.activeSpec) return;
    this.isDropped = true;

    const spec = this.activeSpec;
    const x = this.activeVisual.x;
    const y = this.activeVisual.y;

    let body: MatterJS.BodyType;
    if (spec.shape === 'circle') {
      body = this.matter.add.circle(x, y, spec.w / 2, { restitution: 0.05, friction: 0.6 });
    } else if (spec.shape === 'triangle') {
      const verts = triangleVertices(spec.w, spec.h);
      body = this.matter.add.fromVertices(x, y, [verts], { restitution: 0.05, friction: 0.6 });
    } else {
      body = this.matter.add.rectangle(x, y, spec.w, spec.h, { restitution: 0.05, friction: 0.6 });
    }

    const shadow = this.add
      .ellipse(x, this.platformY + 4, spec.w, Math.max(6, spec.w * 0.22), 0x000000, 0.35)
      .setDepth(-1);

    this.placed.push({ body, visual: this.activeVisual, shadow });
    this.movesUsed += 1;
    this.pieceIndex += 1;
    this.activeVisual = null;
    this.activeSpec = null;
    this.settleCounter = 0;
    this.updateHud();

    if (this.placed.length === 1) {
      this.bankButton.setVisible(true);
    }
  }

  override update(): void {
    // Keep every placed piece's visual (and its contact shadow) in sync with its physics body
    for (const piece of this.placed) {
      piece.visual.setPosition(piece.body.position.x, piece.body.position.y);
      piece.visual.setRotation(piece.body.angle);

      // Shadow stays pinned to the ground line horizontally under the piece, and
      // fades/shrinks slightly the higher the piece is — a cheap depth cue.
      const heightAboveGround = Phaser.Math.Clamp(this.platformY - piece.body.position.y, 0, 400);
      const scale = Phaser.Math.Clamp(1 - heightAboveGround / 500, 0.55, 1);
      piece.shadow.setPosition(piece.body.position.x, this.platformY + 4);
      piece.shadow.setScale(scale);
      piece.shadow.setAlpha(0.35 * scale);
    }

    if (this.ended || this.placed.length === 0 || !this.isDropped) return;

    const allSettled = this.placed.every((p) => {
      const speed = Phaser.Math.Distance.Between(0, 0, p.body.velocity.x, p.body.velocity.y);
      return speed < SETTLE_SPEED_THRESHOLD && Math.abs(p.body.angularVelocity) < SETTLE_SPEED_THRESHOLD;
    });

    if (!allSettled) {
      this.settleCounter = 0;
      return;
    }

    this.settleCounter += 1;
    if (this.settleCounter < SETTLE_FRAMES) return;

    // Everything has come to rest — check the stack's fate
    const collapsed = this.placed.some((p) => {
      const angleDeg = Phaser.Math.RadToDeg(p.body.angle);
      return p.body.position.y > this.floorCollapseY || Math.abs(angleDeg) > TOPPLE_ANGLE_DEG;
    });

    if (collapsed) {
      this.cameras.main.shake(280, 0.012);
      this.finishRun(true);
      return;
    }

    this.updateHud();
    this.spawnNextPiece();
  }

  private currentHeight(): number {
    if (this.placed.length === 0) return 0;
    const topY = Math.min(...this.placed.map((p) => p.body.bounds.min.y));
    const height = Math.round(this.platformY - 12 - topY);
    return Math.max(0, height);
  }

  private updateHud(): void {
    const height = this.currentHeight();
    this.bestHeightThisRun = Math.max(this.bestHeightThisRun, height);
    this.heightText.setText(`Height: ${height}px`);
    this.movesText.setText(`Pieces placed: ${this.movesUsed}`);

    if (!this.targetFlashed && this.puzzle && height >= this.puzzle.targetHeight) {
      this.targetFlashed = true;
      this.cameras.main.flash(220, 255, 209, 102, false);
      this.tweens.add({
        targets: this.targetLine,
        alpha: { from: 1, to: 0.25 },
        duration: 180,
        yoyo: true,
        repeat: 2,
      });
    }
  }

  private finishRun(collapsed: boolean): void {
    if (this.ended) return;
    this.ended = true;
    this.bankButton.setVisible(false);

    const height = this.bestHeightThisRun;
    const reachedTarget = this.puzzle ? height >= this.puzzle.targetHeight : false;

    void this.submitScore({ height, movesUsed: this.movesUsed, reachedTarget, collapsed }).finally(
      () => {
        this.scene.start('GameOver', { height, reachedTarget, collapsed });
      }
    );
  }

  private async submitScore(payload: ScoreSubmitRequest): Promise<ScoreSubmitResponse | null> {
    try {
      const response = await fetch('/api/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error(`API error: ${response.status}`);
      return (await response.json()) as ScoreSubmitResponse;
    } catch (error) {
      console.error('Failed to submit score:', error);
      return null;
    }
  }
}
