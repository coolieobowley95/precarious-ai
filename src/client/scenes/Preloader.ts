import { Scene } from 'phaser';

export class Preloader extends Scene {
  constructor() {
    super('Preloader');
  }

  create() {
    // No external assets required for the current build — every piece,
    // platform, and UI element is drawn with Phaser shape primitives.
    // If you add sprite art later, load it in preload() here.
    this.scene.start('MainMenu');
  }
}
