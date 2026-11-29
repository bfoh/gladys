'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { MOTION_STORAGE_KEY } from './boot';

/**
 * Motion preference.
 * - Server render and first client render: motion off (posters, static layout).
 * - After mount: follows the stored choice, else the system setting.
 * - The toggle stores an explicit choice; storage failures are ignored.
 * "Off" disables autoplay, pinning, scrub, parallax and the 3D scene.
 */
type MotionContextValue = {
  /** False until the preference has been read on the client. */
  ready: boolean;
  enabled: boolean;
  setEnabled: (next: boolean) => void;
};

const MotionContext = createContext<MotionContextValue>({ ready: false, enabled: false, setEnabled: () => {} });


function readStored(): 'on' | 'off' | null {
  try {
    const v = window.localStorage.getItem(MOTION_STORAGE_KEY);
    return v === 'on' || v === 'off' ? v : null;
  } catch {
    return null;
  }
}

export function MotionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [enabled, setEnabledState] = useState(false);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => {
      const stored = readStored();
      setEnabledState(stored ? stored === 'on' : !query.matches);
      setReady(true);
    };
    apply();
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, []);

  useEffect(() => {
    if (ready) document.documentElement.dataset.motion = enabled ? 'on' : 'off';
  }, [ready, enabled]);

  const setEnabled = useCallback((next: boolean) => {
    try {
      window.localStorage.setItem(MOTION_STORAGE_KEY, next ? 'on' : 'off');
    } catch {
      /* private mode or blocked storage: the choice lasts for this visit */
    }
    setEnabledState(next);
  }, []);

  const value = useMemo(() => ({ ready, enabled, setEnabled }), [ready, enabled, setEnabled]);
  return <MotionContext.Provider value={value}>{children}</MotionContext.Provider>;
}

export function useMotion(): MotionContextValue {
  return useContext(MotionContext);
}

/** Desktop-class layout with a precise pointer: where pinning and WebGL run. */
export const DESKTOP_MOTION_QUERY = '(min-width: 1024px) and (min-height: 600px) and (pointer: fine)';
