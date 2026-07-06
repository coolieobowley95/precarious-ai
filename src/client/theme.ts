/**
 * Central place for colors/fonts so every scene looks like one game
 * instead of a pile of ad-hoc hex codes. Palette is a warm/cool duotone —
 * amber accents on a deep indigo-slate background — chosen to look
 * distinct from default Phaser gray-box demos.
 */
export const theme = {
  colors: {
    bg: 0x181a2b,
    bgLight: 0x22243d,
    panel: 0x262a49,
    platform: 0x8892b0,
    ground: 0x11121f,
    accent: 0xffd166, // amber — target line, headline highlights
    good: 0x06d6a0, // teal-green — success, bank button
    bad: 0xff6b6b, // coral — collapse / warning
    text: 0xffffff,
    textDim: 0x9aa0c0,
    obstacle: 0x4a4e69,
  },
  hex: {
    bg: '#181a2b',
    bgLight: '#22243d',
    panel: '#262a49',
    accent: '#ffd166',
    good: '#06d6a0',
    bad: '#ff6b6b',
    text: '#ffffff',
    textDim: '#9aa0c0',
  },
  font: {
    display: 'Arial Black',
    body: 'Arial',
  },
  pieceColors: [0xff6b6b, 0xffd166, 0x06d6a0, 0x4cc9f0, 0xc77dff, 0xf4a261],
};
