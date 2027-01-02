import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";

import { explain, PlainError } from "./lib/errors";
import { supabase } from "./lib/supabase";
import Avatar from "./Avatar";
import LoadError from "./LoadError";
import SafetyActions from "./safety/SafetyActions";

type RoomComment = {
  id: string;
  author_id: string;
  body: string;
  created_at: string;
  edited_at: string | null;
};

type Author = { username: string; avatar_path: string | null };

type RoomCommentsProps = {
  roomId: string;
  roomOwnerId: string;
  roomTitle: string;
  currentUserId: string | null;
  onOpenCreator?: (creatorId: string) => void;
};

const maxLength = 1000;
const pageSize = 50;

const linkButtonStyle = {
  padding: "6px 0",
  border: "none",
  background: "transparent",
  color: "#334155",
  cursor: "pointer",
  textDecoration: "underline",
  fontSize: "14px",
} as const;

const textareaStyle = {
  display: "block",
  width: "100%",
  boxSizing: "border-box",
  margin: "6px 0 8px",
  padding: "10px",
  border: "1px solid #94a3b8",
  borderRadius: "8px",
  resize: "vertical",
  font: "inherit",
  fontSize: "15px",
} as const;

export default function RoomComments({
  roomId,
  roomOwnerId,
  roomTitle,
  currentUserId,
  onOpenCreator,
}: RoomCommentsProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <div style={{ marginTop: "14px" }}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`${open ? "Hide" : "Show"} comments on ${roomTitle}`}
        onClick={() => setOpen((current) => !current)}
        style={{ ...linkButtonStyle, color: "#1d4ed8", fontWeight: 700 }}
      >
        💬 {open ? "Hide comments" : "Comments"}
      </button>

      <div id={panelId}>
        {open && (
          <CommentPanel
            roomId={roomId}
            roomOwnerId={roomOwnerId}
            currentUserId={currentUserId}
            onOpenCreator={onOpenCreator}
          />
        )}
      </div>
    </div>
  );
}

function CommentPanel({
  roomId,
  roomOwnerId,
  currentUserId,
  onOpenCreator,
}: Omit<RoomCommentsProps, "roomTitle">) {
  const [comments, setComments] = useState<RoomComment[]>([]);
  const [authors, setAuthors] = useState<Record<string, Author>>({});
  const [hasOlder, setHasOlder] = useState(false);

  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [posting, setPosting] = useState(false);
  const [editing, setEditing] = useState<{
    id: string;
    text: string;
  } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");

  const inputId = useId();
  const requestId = useRef(0);

  // Newest first. Asks for one extra to learn whether older ones exist.
  const loadComments = useCallback(
    async (count: number) => {
      const request = ++requestId.current;
      const isCurrent = () => request === requestId.current;

      try {
        const { data, error } = await supabase
          .from("comments")
          .select("id, author_id, body, created_at, edited_at")
          .eq("room_id", roomId)
          .order("created_at", { ascending: false })
          .order("id")
          .limit(count + 1);

        if (error) throw error;

        const rows = ((data ?? []) as RoomComment[]).slice(0, count);
        const authorIds = [...new Set(rows.map((row) => row.author_id))];

        const { data: profiles, error: profileError } = authorIds.length
          ? await supabase
              .from("profiles")
              .select("id, username, avatar_path")
              .in("id", authorIds)
          : { data: [], error: null };

        // Comments are still worth showing without their names.
        if (profileError) {
          console.error("Comment names unavailable:", profileError.message);
        }

        if (!isCurrent()) return;

        setAuthors(
          Object.fromEntries(
            (profiles ?? []).map((profile) => [profile.id, profile])
          )
        );
        setComments(rows);
        setHasOlder((data ?? []).length > count);
        setLoaded(true);
        setLoadError("");
      } catch (err) {
        if (!isCurrent()) return;

        setLoadError(explain("Comments could not be loaded.", err));
      } finally {
        if (isCurrent()) setLoading(false);
      }
    },
    [roomId]
  );

  useEffect(() => {
    void loadComments(pageSize);

    return () => {
      requestId.current += 1;
    };
  }, [loadComments]);

  async function postComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const body = draft.trim();
    if (!body || posting) return;

    setPosting(true);
    setMessage("");

    try {
      // The database fills in the author and time.
      const { error } = await supabase
        .from("comments")
        .insert({ room_id: roomId, body });

      if (error) throw error;

      setDraft("");
      await loadComments(Math.max(pageSize, comments.length + 1));
    } catch (err) {
      const text = explain("Your comment could not be posted.", err);

      setMessage(
        (err as { code?: string }).code === "42501"
          ? "Your comment could not be posted. The room may no longer be published."
          : text
      );
    } finally {
      setPosting(false);
    }
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const body = editing?.text.trim();
    if (!editing || !body || savingEdit) return;

    setSavingEdit(true);
    setMessage("");

    try {
      // The database sets the edited time and keeps the earlier wording.
      const { data, error } = await supabase
        .from("comments")
        .update({ body })
        .eq("id", editing.id)
        .select("body, edited_at")
        .maybeSingle();

      if (error) throw error;
      if (!data) throw new PlainError(
          "Your change could not be saved. The room or comment may no longer be available."
        );

      setComments((current) =>
        current.map((item) =>
          item.id === editing.id ? { ...item, ...data } : item
        )
      );
      setEditing(null);
    } catch (err) {
      const text = explain("Your change could not be saved.", err);

      setMessage(
        (err as { code?: string }).code === "P0001"
          ? "This comment has been edited too many times to change again."
          : text
      );
    } finally {
      setSavingEdit(false);
    }
  }

  async function deleteComment(comment: RoomComment) {
    if (!window.confirm("Delete this comment? This cannot be undone.")) {
      return;
    }

    setDeletingId(comment.id);
    setMessage("");

    try {
      const { error } = await supabase
        .from("comments")
        .delete()
        .eq("id", comment.id);

      if (error) throw error;

      setComments((current) =>
        current.filter((item) => item.id !== comment.id)
      );
    } catch (err) {
      setMessage(explain("The comment could not be deleted.", err));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div
      style={{
        marginTop: "8px",
        padding: "14px",
        background: "#f8fafc",
        border: "1px solid #cbd5e1",
        borderRadius: "12px",
        textAlign: "left",
      }}
    >
      <form onSubmit={(event) => void postComment(event)}>
        <label
          htmlFor={inputId}
          style={{ fontWeight: 700, fontSize: "14px" }}
        >
          Add a comment
        </label>

        <textarea
          id={inputId}
          value={draft}
          maxLength={maxLength}
          rows={2}
          onChange={(event) => setDraft(event.target.value)}
          style={textareaStyle}
        />

        <button
          type="submit"
          className="rf-primary-button"
          disabled={posting || !draft.trim()}
        >
          {posting ? "Posting..." : "Post Comment"}
        </button>
      </form>

      {message && (
        <p role="alert" style={{ color: "#b91c1c", marginTop: "10px" }}>
          {message}
        </p>
      )}

      {loadError && (
        <LoadError
          text={loadError}
          onRetry={() =>
            void loadComments(Math.max(pageSize, comments.length))
          }
        />
      )}

      {loading && <p style={{ marginTop: "12px" }}>Loading comments...</p>}

      {loaded && comments.length === 0 && (
        <p style={{ marginTop: "12px", color: "#475569" }}>
          No comments yet.
        </p>
      )}

      <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {comments.map((comment) => {
          const author = authors[comment.author_id];
          const isMine = comment.author_id === currentUserId;
          const isEditing = editing?.id === comment.id;
          const canDelete =
            currentUserId !== null &&
            (isMine || roomOwnerId === currentUserId);

          return (
            <li
              key={comment.id}
              style={{
                marginTop: "12px",
                paddingTop: "12px",
                borderTop: "1px solid #e2e8f0",
              }}
            >
              <p style={{ fontSize: "14px", color: "#475569" }}>
                <Avatar
                  path={author?.avatar_path}
                  name={author?.username}
                  size={28}
                />{" "}
                {author?.username && onOpenCreator ? (
                  <button
                    type="button"
                    className="rf-name-button"
                    onClick={() => onOpenCreator(comment.author_id)}
                  >
                    {author?.username}
                  </button>
                ) : (
                  <strong style={{ color: "#0f172a" }}>
                    {author?.username ?? "RoomFolk member"}
                  </strong>
                )}{" "}
                <time dateTime={comment.created_at}>
                  {new Date(comment.created_at).toLocaleString(undefined, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </time>
                {comment.edited_at && (
                  <span
                    title={new Date(comment.edited_at).toLocaleString()}
                  >
                    {" "}
                    · Edited
                  </span>
                )}
              </p>

              {isEditing ? (
                <form onSubmit={(event) => void saveEdit(event)}>
                  <textarea
                    aria-label="Edit your comment"
                    autoFocus
                    value={editing.text}
                    maxLength={maxLength}
                    rows={3}
                    onChange={(event) =>
                      setEditing({ id: comment.id, text: event.target.value })
                    }
                    style={textareaStyle}
                  />

                  <div style={{ display: "flex", gap: "8px" }}>
                    <button
                      type="submit"
                      className="rf-primary-button"
                      disabled={savingEdit || !editing.text.trim()}
                    >
                      {savingEdit ? "Saving..." : "Save"}
                    </button>

                    <button
                      type="button"
                      className="rf-secondary-button"
                      disabled={savingEdit}
                      onClick={() => setEditing(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <p
                  style={{
                    margin: "4px 0 0",
                    fontSize: "15px",
                    whiteSpace: "pre-wrap",
                    overflowWrap: "anywhere",
                  }}
                >
                  {comment.body}
                </p>
              )}

              {isMine && !isEditing && (
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => {
                    setMessage("");
                    setEditing({ id: comment.id, text: comment.body });
                  }}
                  style={{ ...linkButtonStyle, marginRight: "16px" }}
                >
                  Edit
                </button>
              )}

              {canDelete && !isEditing && (
                <button
                  type="button"
                  disabled={deletingId === comment.id}
                  onClick={() => void deleteComment(comment)}
                  style={linkButtonStyle}
                >
                  {deletingId === comment.id ? "Deleting..." : "Delete"}
                </button>
              )}

              <SafetyActions
                ownerId={comment.author_id}
                ownerName={author?.username}
                commentId={comment.id}
                onBlocked={() =>
                  void loadComments(Math.max(pageSize, comments.length))
                }
              />
            </li>
          );
        })}
      </ul>

      {hasOlder && (
        <button
          type="button"
          onClick={() => void loadComments(comments.length + pageSize)}
          style={{ ...linkButtonStyle, marginTop: "10px" }}
        >
          Show older comments
        </button>
      )}
    </div>
  );
}
