// Inventory: hook for today's date in Pakistan that updates at midnight.
import { useEffect, useState } from 'react';

const DAY_MS = 24 * 60 * 60 * 1000;
// Pakistan keeps UTC+05:00 all year, the same fixed offset the server counts its days by (backend inventory/days.py).
const OFFSET_MS = 5 * 60 * 60 * 1000;

// Today's date in Pakistan as YYYY-MM-DD.
function pakistanToday(): string {
  return new Date(Date.now() + OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Today's date in Pakistan ("YYYY-MM-DD"), the day the API counts reports and filters by, whatever the phone's own
 * time zone. It changes at Pakistan midnight, so a screen left open overnight asks for the new day instead of keeping
 * yesterday as its "to" (B5 verification). The timer is re-armed for each new day; if the phone sleeps through midnight
 * it fires when the app runs again, and that new render reads the date afresh.
 */
export function usePakistanDay(): string {
  const [day, setDay] = useState(pakistanToday);
  useEffect(() => {
    const local = Date.now() + OFFSET_MS;
    const nextMidnight = (Math.floor(local / DAY_MS) + 1) * DAY_MS;
    const timer = setTimeout(() => setDay(pakistanToday()), nextMidnight - local);
    return () => clearTimeout(timer);
  }, [day]);
  // A render after midnight that came before the timer (a focus, a refresh) already has the new day.
  const current = pakistanToday();
  return current === day ? day : current;
}
