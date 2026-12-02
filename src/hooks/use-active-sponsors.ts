import { useEffect, useState } from "react";
import { activeSponsors, nextSponsorChange } from "@/lib/sponsors";

export function useActiveSponsors() {
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const next = nextSponsorChange(now);
    if (next === undefined) return;
    // Browser timeouts are limited to about 24.8 days; campaigns can be longer.
    const timer = window.setTimeout(
      () => setNow(Date.now()),
      Math.min(next - now, 2_147_483_647),
    );
    return () => window.clearTimeout(timer);
  }, [now]);

  useEffect(() => {
    const refresh = () => setNow(Date.now());
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  return activeSponsors(now);
}
