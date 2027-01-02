import { useEffect, useRef, useState } from "react";

// True from just before the element scrolls into view until it is many
// screens away, so a long feed doesn't keep every photo in memory.
export function useNearScreen<T extends Element>() {
  const element = useRef<T>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    if (!element.current) return;

    const arriving = new IntersectionObserver(
      (entries) => {
        if (entries.at(-1)?.isIntersecting) setNear(true);
      },
      { rootMargin: "600px" }
    );

    const leaving = new IntersectionObserver(
      (entries) => {
        const last = entries.at(-1);

        // No width means the whole page is hidden behind a creator's page.
        // Its photos stay, ready for when you come back.
        if (last && !last.isIntersecting && last.boundingClientRect.width > 0) {
          setNear(false);
        }
      },
      { rootMargin: "4000px" }
    );

    arriving.observe(element.current);
    leaving.observe(element.current);

    return () => {
      arriving.disconnect();
      leaving.disconnect();
    };
  }, []);

  return [element, near] as const;
}
