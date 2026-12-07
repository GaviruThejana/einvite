import { useEffect, useState } from 'react';

export function useCountdown(dateTime: string) {
  const [remaining, setRemaining] = useState(() => {
    const timestamp = new Date(dateTime).getTime();
    return Number.isFinite(timestamp) ? Math.max(0, timestamp - Date.now()) : 0;
  });
  useEffect(() => {
    const update = () => {
      const timestamp = new Date(dateTime).getTime();
      setRemaining(Number.isFinite(timestamp) ? Math.max(0, timestamp - Date.now()) : 0);
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [dateTime]);
  const day = 86_400_000;
  return `${Math.floor(remaining / day)}d ${Math.floor(remaining % day / 3_600_000)}h ${Math.floor(remaining % 3_600_000 / 60_000)}m ${Math.floor(remaining % 60_000 / 1000)}s`;
}
