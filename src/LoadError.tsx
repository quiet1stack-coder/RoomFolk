import { useEffect, useRef } from "react";

// Says what could not be loaded and offers another try. It also tries again
// by itself as soon as the connection comes back.
export default function LoadError({
  text,
  onRetry,
}: {
  text: string;
  onRetry: () => void;
}) {
  const latest = useRef(onRetry);

  useEffect(() => {
    latest.current = onRetry;
  });

  useEffect(() => {
    const retry = () => latest.current();

    window.addEventListener("online", retry);

    return () => window.removeEventListener("online", retry);
  }, []);

  return (
    <div className="rf-load-error" role="alert">
      <p>{text}</p>

      <button type="button" className="rf-secondary-button" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}
