import { useEffect, useState } from "react";

import { explain } from "../lib/errors";
import { supabase } from "../lib/supabase";
import LoadError from "../LoadError";
import { reportReasons } from "./reportReasons";
import SuspendButton from "./SuspendButton";
import "./safety.css";

type CommentReport = {
  id: string;
  comment_id: string | null;
  comment_body: string;
  earlier_versions: string[];
  current_body: string | null;
  room_title: string;
  reason: string;
  details: string | null;
  status: "open" | "dismissed" | "comment_deleted";
  created_at: string;
  reported_username: string | null;
  reporter_username: string | null;
};

export default function AdminCommentReports({
  showResolved,
  onSuspended,
}: {
  showResolved: boolean;
  onSuspended: () => void;
}) {
  const [refreshKey, setRefreshKey] = useState(0);
  const [reports, setReports] = useState<CommentReport[] | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let active = true;

    void supabase
      .rpc("admin_list_comment_reports", { show_resolved: showResolved })
      .then(({ data, error: failure }) => {
        if (!active) return;

        if (failure) {
          setLoadError(
            explain("Comment reports could not be loaded.", failure)
          );
        } else {
          setLoadError("");
          setReports(data as CommentReport[]);
        }
      });

    return () => {
      active = false;
    };
  }, [showResolved, refreshKey]);

  async function decide(
    report: CommentReport,
    decision: "dismiss" | "delete_comment"
  ) {
    if (
      decision === "delete_comment" &&
      !window.confirm("Delete this comment? This cannot be undone.")
    ) {
      return;
    }

    setSavingId(report.id);
    setError("");

    const { error: reviewError } = await supabase.rpc(
      "admin_review_comment_report",
      { report_id: report.id, decision }
    );

    setSavingId(null);

    if (reviewError) {
      setError(explain("Your decision could not be saved.", reviewError));
      return;
    }

    setRefreshKey((current) => current + 1);
  }

  return (
    <section style={{ marginTop: "36px", textAlign: "left" }}>
      <h2>Comments</h2>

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

      {!reports && !loadError && <p>Loading comment reports...</p>}

      {reports?.length === 0 && (
        <p>
          {showResolved
            ? "No resolved comment reports yet."
            : "No open comment reports."}
        </p>
      )}

      {reports?.map((report) => (
        <article
          key={report.id}
          className="rf-report"
          style={{ gridTemplateColumns: "minmax(0, 1fr)" }}
        >
          <div>
            <blockquote className="rf-report-quote">
              {report.comment_body}
            </blockquote>

            {report.earlier_versions.length > 0 && (
              <>
                <p>
                  <strong>Edited before it was reported.</strong> Earlier
                  wording, oldest first:
                </p>

                {report.earlier_versions.map((body, index) => (
                  <blockquote key={index} className="rf-report-quote">
                    {body}
                  </blockquote>
                ))}
              </>
            )}

            {report.current_body !== null &&
              report.current_body !== report.comment_body && (
                <>
                  <p>
                    <strong>Edited since it was reported.</strong> It now says:
                  </p>

                  <blockquote className="rf-report-quote">
                    {report.current_body}
                  </blockquote>
                </>
              )}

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
              <strong>Comment by:</strong>{" "}
              {report.reported_username ?? "Deleted account or no profile"}, on
              "{report.room_title}"
            </p>

            <p>
              <strong>Reported by:</strong>{" "}
              {report.reporter_username ?? "Deleted account or no profile"},{" "}
              {new Date(report.created_at).toLocaleString()}
            </p>

            {report.status !== "open" && (
              <p>
                <strong>Decision:</strong>{" "}
                {report.status === "comment_deleted"
                  ? "Comment deleted"
                  : "Report dismissed"}
              </p>
            )}

            {report.status === "open" && !report.comment_id && (
              <p>This comment has already been deleted.</p>
            )}

            <div className="rf-dialog-buttons">
              {report.comment_id && (
                <button
                  type="button"
                  className="rf-danger-button"
                  onClick={() => void decide(report, "delete_comment")}
                  disabled={savingId === report.id}
                >
                  Delete comment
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
    </section>
  );
}
