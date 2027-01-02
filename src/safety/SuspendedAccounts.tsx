import { useEffect, useState } from "react";

import { explain } from "../lib/errors";
import { supabase } from "../lib/supabase";
import LoadError from "../LoadError";
import "./safety.css";

type Suspension = {
  id: string;
  username: string | null;
  reason: string;
  suspended_at: string;
};

export default function SuspendedAccounts() {
  const [refreshKey, setRefreshKey] = useState(0);
  const [suspensions, setSuspensions] = useState<Suspension[] | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let active = true;

    void supabase
      .rpc("admin_list_suspensions")
      .then(({ data, error: failure }) => {
        if (!active) return;

        if (failure) {
          setLoadError(
            explain("Suspended accounts could not be loaded.", failure)
          );
        } else {
          setLoadError("");
          setSuspensions(data as Suspension[]);
        }
      });

    return () => {
      active = false;
    };
  }, [refreshKey]);

  async function lift(id: string) {
    setSavingId(id);
    setError("");

    const { error: liftError } = await supabase.rpc("admin_lift_suspension", {
      suspension_id: id,
    });

    setSavingId(null);

    if (liftError) {
      setError(explain("The suspension could not be lifted.", liftError));
      return;
    }

    setRefreshKey((current) => current + 1);
  }

  return (
    <section style={{ marginTop: "36px", textAlign: "left" }}>
      <h2>Suspended accounts</h2>

      {error && (
        <p role="alert" className="rf-error">
          {error}
        </p>
      )}

      {loadError && (
        <LoadError
          text={loadError}
          onRetry={() => setRefreshKey((current) => current + 1)}
        />
      )}

      {!suspensions && !loadError && <p>Loading suspended accounts...</p>}

      {suspensions?.length === 0 && <p>No suspended accounts.</p>}

      {suspensions && suspensions.length > 0 && (
        <ul className="rf-block-list">
          {suspensions.map((item) => (
            <li key={item.id}>
              <div style={{ flex: "1 1 200px", overflowWrap: "anywhere" }}>
                <strong>{item.username ?? "Account without a profile"}</strong>,
                since {new Date(item.suspended_at).toLocaleDateString()}
                <p>{item.reason}</p>
              </div>

              <button
                type="button"
                className="rf-secondary-button"
                onClick={() => void lift(item.id)}
                disabled={savingId === item.id}
                aria-label={`Lift suspension of ${
                  item.username ?? "account without a profile"
                }`}
              >
                Lift suspension
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
