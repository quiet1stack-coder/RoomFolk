import { useEffect, useRef } from "react";

// Runs the action once, when the element is on screen or about to be.
export function useWhenVisible<T extends Element>(action: () => void) {
  const element = useRef<T>(null);
  const latest = useRef(action);

  useEffect(() => {
    latest.current = action;
  });

  useEffect(() => {
    if (!element.current) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          latest.current();
        }
      },
      { rootMargin: "600px" }
    );

    observer.observe(element.current);

    return () => observer.disconnect();
  }, []);

  return element;
}
