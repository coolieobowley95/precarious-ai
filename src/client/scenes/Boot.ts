import { Scene } from 'phaser';

export class Boot extends Scene {
  constructor() {
    super('Boot');
  }

  create() {
    // Nothing to preload yet — the game draws its own shapes and solid
    // backgrounds instead of using image assets. Go straight to Preloader.
    this.scene.start('Preloader');
  }
}
