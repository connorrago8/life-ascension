'use client';

import { useEffect, useRef, useState } from 'react';

const IDLE = [0, 1, 2, 3, 4, 3, 2, 1] as const;

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** One clock for every sprite layer. Idle ping-pongs; level-up plays once. */
export function useSpriteFrame(state: 'idle' | 'levelup', onLevelUpEnd?: () => void): number {
  const [frame, setFrame] = useState(0);
  const onEnd = useRef(onLevelUpEnd);
  onEnd.current = onLevelUpEnd;

  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    const stop = () => { cancelled = true; window.clearTimeout(timer); };
    if (state === 'levelup') {
      if (reducedMotion()) {
        setFrame(10);
        timer = window.setTimeout(() => {
          if (cancelled) return;
          setFrame(0);
          onEnd.current?.();
        }, 600);
        return stop;
      }
      const frames = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
      let index = 0;
      const step = () => {
        if (cancelled) return;
        if (document.hidden) {
          timer = window.setTimeout(step, 110);
          return;
        }
        if (index >= frames.length) {
          setFrame(0);
          onEnd.current?.();
          return;
        }
        setFrame(frames[index]);
        index += 1;
        timer = window.setTimeout(step, 110);
      };
      step();
      return stop;
    }
    if (reducedMotion()) {
      setFrame(0);
      return stop;
    }
    let loop = 0;
    let tick = 0;
    const step = () => {
      if (cancelled) return;
      if (!document.hidden) {
        const blink = loop % 3 === 2 && tick === 0;
        setFrame(blink ? 5 : IDLE[tick]);
        tick += 1;
        if (tick >= IDLE.length) {
          tick = 0;
          loop += 1;
        }
      }
      timer = window.setTimeout(step, 140);
    };
    step();
    return stop;
  }, [state]);

  return frame;
}
