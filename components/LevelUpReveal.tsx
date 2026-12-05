'use client';

import { useEffect, useState, type ComponentProps } from 'react';
import { CosmeticLevelUp } from './CosmeticLevelUp';
import { PROGRESS_EVENT } from '../lib/progressEvents';

/** One reveal mount. The queue math lives in lib/levelUpReveal.ts. Wear stays on the sheet. */
export function LevelUpReveal() {
  const [quiet, setQuiet] = useState('');
  useEffect(() => {
    const onProgress = () => setQuiet('');
    window.addEventListener(PROGRESS_EVENT, onProgress);
    window.addEventListener('focus', onProgress);
    return () => {
      window.removeEventListener(PROGRESS_EVENT, onProgress);
      window.removeEventListener('focus', onProgress);
    };
  }, []);
  return quiet ? <p role="status">{quiet}</p> : null;
}

export function LevelUpSheet(props: ComponentProps<typeof CosmeticLevelUp>) {
  return <CosmeticLevelUp {...props} />;
}