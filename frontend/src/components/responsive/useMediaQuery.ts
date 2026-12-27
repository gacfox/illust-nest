import { useEffect, useState } from "react";

export const MOBILE_QUERY = "(max-width: 767px), (pointer: coarse) and (max-width: 1024px)";

export function useMediaQuery(query = MOBILE_QUERY): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);

  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);

  return matches;
}
