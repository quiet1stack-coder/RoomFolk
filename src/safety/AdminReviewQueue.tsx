import { useEffect, useState } from "react";

import { explain } from "../lib/errors";
import { supabase } from "../lib/supabase";
import { useRoomPhoto } from "../lib/useRoomPhoto";
import LoadError from "../LoadError";
import AdminCommentReports from "./AdminCommentReports";
import { reportReasons } from "./reportReasons";
import SuspendButton from "./SuspendButton";
import SuspendedAccounts from "./SuspendedAccounts";
import "./safety.css";

type Report = {
  id: string;
  room_id: string | null;
  room_title: string;
  photo_path: string | null;
  reason: string;
  details: string | null;
  status: "open" | "dismissed" | "room_hidden";
  created_at: string;
  resolved_at: string | null;
  room_is_public: boolean | null;
  room_hidden: boolean | null;
  reported_username: string | null;
  reporter_username: string | null;
  // What the owner changed after the report was sent.
  current_title: string | null;
  photo_replaced: boolean;
  extra_photo_paths: string[];
};

type Decision = "dismiss" | "hide_room" | "restore_room";

function ReportPhoto({ path, title }: { path: string; title: string }) {
  const { url, failed, retry } = useRoomPhoto(path);

  if (url) return <img src={url} alt={title} />;

  return failed ? (
    <LoadError text="Photograph unavailable" onRetry={retry} />
  ) : (
    <span>Loading...</span>
  );
}

function roomState(report: Report) {
  if (!report.room_id) return "Deleted";
  if (report.room_hidden) return "Hidden by an admin";
  return report.room_is_public ? "Published" : "Not published";
}

export default function AdminReviewQueue() {
  const [showResolved, setShowResolved] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [suspendCount, setSuspendCount] = useState(0);
  const [reports, setReports] = useState<Report[] | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let active = true;

    void supabase
      .rpc("admin_list_reports", { show_resolved: showResolved })
      .then(({ data, error: failure }) => {
        if (!active) return;

        if (failure) {
          setLoadError(explain("Reports could not be loaded.", failure));
        } else {
          setLoadError("");
          setReports(data as Report[]);
        }
      });

    return () => {
      active = false;
    };
  }, [showResolved, refreshKey]);

  function show(resolved: boolean) {
    if (resolved === showResolved) return;
    setReports(null);
    setError("");
    setLoadError("");
    setShowResolved(resolved);
  }

  async function decide(report: Report, decision: Decision) {
    setSavingId(report.id);
    setError("");

    const { error: reviewError } = await supabase.rpc("admin_review_report", {
      report_id: report.id,
      decision,
    });

    setSavingId(null);

    if (reviewError) {
      setError(explain("Your decision could not be saved.", reviewError));
      return;
    }

    setRefreshKey((current) => current + 1);
  }

  const onSuspended = () => setSuspendCount((current) => current + 1);

  return (
    <section>
      <h2>Review Reports</h2>

      <div className="rf-dialog-buttons">
        <button
          type="button"
          className={showResolved ? "rf-secondary-button" : "rf-primary-button"}
          aria-pressed={!showResolved}
          onClick={() => show(false)}
        >
          Open
        </button>

        <button
          type="button"
          className={showResolved ? "rf-primary-button" : "rf-secondary-button"}
          aria-pressed={showResolved}
          onClick={() => show(true)}
        >
          Resolved
        </button>
      </div>

      {error && (
        <p role="alert" className="rf-error">
          {error}
        </p>
      )}

      <h2 style={{ marginTop: "24px", textAlign: "left" }}>Rooms</h2>

      {loadError && (
        <LoadError
          text={loadError}
          onRetry={() => setRefreshKey((current) => current + 1)}
        />
      )}

      {!reports && !loadError && <p>Loading reports...</p>}

      {reports?.length === 0 && (
        <p style={{ textAlign: "left" }}>
          {showResolved
            ? "No resolved room reports yet."
            : "No open room reports."}
        </p>
      )}

      {reports?.map((report) => (
        <article key={report.id} className="rf-report">
          <div className="rf-report-photo">
            {!report.photo_path && "No photograph"}

            {[report.photo_path, ...report.extra_photo_paths].map(
              (path) =>
                path && (
                  <ReportPhoto key={path} path={path} title={report.room_title} />
                )
            )}
          </div>

          <div>
            <h3 style={{ margin: 0 }}>{report.room_title}</h3>

            <p>
              <strong>Reason:</strong>{" "}
              {reportReasons[report.reason] ?? report.reason}
            </p>

            {report.details && (
              <p>
                <strong>Details:</strong> {report.details}
              </p>
            )}

            <p>
              <strong>Room by:</strong>{" "}
              {report.reported_username ?? "Deleted account or no profile"}
            </p>

            <p>
              <strong>Reported by:</strong>{" "}
              {report.reporter_username ?? "Deleted account or no profile"},{" "}
              {new Date(report.created_at).toLocaleString()}
            </p>

            <p>
              <strong>Room is now:</strong> {roomState(report)}
            </p>

            {report.current_title &&
              report.current_title !== report.room_title && (
                <p>
                  <strong>Title is now:</strong> {report.current_title}
                </p>
              )}

            {report.photo_replaced && (
              <p>
                <strong>Photos:</strong> changed since this report. The photos
                as they were reported are shown here.
              </p>
            )}

            {report.status !== "open" && (
              <p>
                <strong>Decision:</strong>{" "}
                {report.status === "room_hidden"
                  ? "Room hidden"
                  : "Report dismissed"}
              </p>
            )}

            <div className="rf-dialog-buttons">
              {report.room_id && !report.room_hidden && (
                <button
                  type="button"
                  className="rf-danger-button"
                  onClick={() => void decide(report, "hide_room")}
                  disabled={savingId === report.id}
                >
                  Hide room
                </button>
              )}

              {report.room_hidden && (
                <button
                  type="button"
                  className="rf-secondary-button"
                  onClick={() => void decide(report, "restore_room")}
                  disabled={savingId === report.id}
                >
                  Show room again
                </button>
              )}

              {report.status === "open" && (
                <button
                  type="button"
                  className="rf-secondary-button"
                  onClick={() => void decide(report, "dismiss")}
                  disabled={savingId === report.id}
                >
                  Dismiss report
                </button>
              )}

              <SuspendButton
                reportId={report.id}
                username={report.reported_username}
                onSuspended={onSuspended}
              />
            </div>
          </div>
        </article>
      ))}

      <AdminCommentReports
        key={String(showResolved)}
        showResolved={showResolved}
        onSuspended={onSuspended}
      />

      <SuspendedAccounts key={suspendCount} />
    </section>
  );
}
