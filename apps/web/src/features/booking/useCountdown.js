import { useEffect, useState } from 'react';

function calcRemainingSeconds(expiresAt) {
  if (!expiresAt) return 0;
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  return Math.max(0, Math.ceil(diffMs / 1000));
}

/**
 * Countdown hook returning remaining seconds until expiresAt, stopping at 0.
 * @param {string | Date | null | undefined} expiresAt
 * @returns {number}
 */
export function useCountdown(expiresAt) {
  const [remaining, setRemaining] = useState(() => calcRemainingSeconds(expiresAt));

  useEffect(() => {
    setRemaining(calcRemainingSeconds(expiresAt));
    if (!expiresAt) return undefined;

    const timer = setInterval(() => {
      const next = calcRemainingSeconds(expiresAt);
      setRemaining(next);
      if (next <= 0) {
        clearInterval(timer);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [expiresAt]);

  return remaining;
}
