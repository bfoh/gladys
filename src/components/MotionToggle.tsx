'use client';

import { useMotion } from '@/lib/motion';

export function MotionToggle({ className = '' }: { className?: string }) {
  const { ready, enabled, setEnabled } = useMotion();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={ready ? enabled : false}
      className={`motion-toggle ${className}`}
      onClick={() => setEnabled(!enabled)}
    >
      <span className="motion-toggle__track" aria-hidden="true">
        <span className="motion-toggle__thumb" />
      </span>
      <span>Motion</span>
      <span className="motion-toggle__state" aria-hidden="true">
        {ready && enabled ? 'On' : 'Off'}
      </span>
    </button>
  );
}
