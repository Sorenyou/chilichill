'use client';

import { useEffect, useRef } from 'react';

const SPRITE_FRAMES = [
  [
    '......OO........',
    '.....OYYO.......',
    '....OYYRYO..O...',
    '...ORRRRRROOO...',
    '..ORRRYYRRRRRO..',
    '..KKKKKKKKKKKK..',
    '.KCCCCCCCCCCCCK.',
    '.KCCCKKCCKKCCCK.',
    '.KCCCKKCCKKCCCK.',
    '.KCCCCCCCCCCCCK.',
    '.KCCCCBBBBCCCCK.',
    '..KKKKKKKKKKKK..',
    '...KKWWWWWWKK...',
    '..KWWKKWWKKWWK..',
    '..KK.KWWWWK.KK..',
    '.....KK..KK.....',
    '....KBBKKBBK....',
    '....KKKKKKKK....',
  ],
  [
    '.......OO.......',
    '......OYYO......',
    '....OOYRYO......',
    '...ORRRRRROO....',
    '..ORRYYRRRRRRO..',
    '..KKKKKKKKKKKK..',
    '.KCCCCCCCCCCCCK.',
    '.KCCCKKCCKKCCCK.',
    '.KCCCKKCCKKCCCK.',
    '.KCCCCCCCCCCCCK.',
    '.KCCCCBBBBCCCCK.',
    '..KKKKKKKKKKKK..',
    '...KKWWWWWWKK...',
    '..KWWKKWWKKWWK..',
    '..KK.KWWWWK.KK..',
    '.....KK..KK.....',
    '....KBBKKBBK....',
    '....KKKKKKKK....',
  ],
];

const PAL: Record<string, string> = {
  K: '#1B1E2B',
  O: '#E6483A',
  R: '#FF7A2F',
  Y: '#F5C842',
  C: '#FDE8C8',
  B: '#C77A4A',
  W: '#FFFFFF',
};

function drawFrame(canvas: HTMLCanvasElement, frame: number) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const grid = SPRITE_FRAMES[frame % SPRITE_FRAMES.length];
  for (let y = 0; y < grid.length; y++) {
    const row = grid[y];
    for (let x = 0; x < row.length; x++) {
      const col = PAL[row[x]];
      if (col) {
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
}

interface MascotSpriteProps {
  size?: number;
  className?: string;
  animate?: boolean;
}

export function MascotSprite({ size = 32, className = '', animate = true }: MascotSpriteProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let frame = 0;
    drawFrame(canvas, frame);
    if (!animate) return;

    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mq?.matches) return;

    const timer = window.setInterval(() => {
      frame = 1 - frame;
      drawFrame(canvas, frame);
    }, 480);
    return () => window.clearInterval(timer);
  }, [animate]);

  return (
    <canvas
      ref={ref}
      width={16}
      height={18}
      className={`mascot-sprite ${className}`.trim()}
      style={{ width: size, height: Math.round((size * 18) / 16) }}
      aria-hidden="true"
    />
  );
}
