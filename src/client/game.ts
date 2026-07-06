import { Boot } from './scenes/Boot';
import { Community } from './scenes/Community';
import { GameOver } from './scenes/GameOver';
import { Game as MainGame } from './scenes/Game';
import { MainMenu } from './scenes/MainMenu';
import * as Phaser from 'phaser';
import { AUTO, Game } from 'phaser';
import { Preloader } from './scenes/Preloader';
import { Submit } from './scenes/Submit';

//  Find out more information about the Game Config at:
//  https://docs.phaser.io/api-documentation/typedef/types-core#gameconfig
const config: Phaser.Types.Core.GameConfig = {
  type: AUTO,
  parent: 'game-container',
  backgroundColor: '#1a1b26',
  scale: {
    // FIT keeps the internal world at a fixed 1024x768 logical resolution and
    // letterboxes/scales the canvas to fit the device — critical here because
    // Game.ts positions the platform, walls, and spawn point in fixed world
    // coordinates. (RESIZE mode would change the world size per device,
    // which would silently break physics placement and make the puzzle
    // non-identical across screen sizes.)
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 1024,
    height: 768,
  },
  physics: {
    default: 'matter',
    matter: {
      gravity: { x: 0, y: 1.1 },
      debug: false,
    },
  },
  scene: [Boot, Preloader, MainMenu, MainGame, GameOver, Submit, Community],
};

const StartGame = (parent: string) => {
  return new Game({ ...config, parent });
};

document.addEventListener('DOMContentLoaded', () => {
  StartGame('game-container');
});
