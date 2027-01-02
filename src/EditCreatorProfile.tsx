import { useEffect, useState } from "react";
import { explain } from "./lib/errors";
import { signedInUserId } from "./lib/signedInUserId";
import { supabase } from "./lib/supabase";
import LoadError from "./LoadError";
import ProfilePicture from "./ProfilePicture";

export default function EditCreatorProfile() {
  const [userId, setUserId] = useState<string | null>(null);
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [savedName, setSavedName] = useState("");
  const [avatarPath, setAvatarPath] = useState<string | null>(null);
  const [hasProfile, setHasProfile] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      setLoading(true);
      setMessage("");
      setLoadError("");

      try {
        const id = await signedInUserId();

        const { data, error } = await supabase
          .from("profiles")
          .select("username, bio, avatar_path")
          .eq("id", id)
          .maybeSingle();

        if (!active) return;
        if (error) throw error;

        setUserId(id);

        if (data) {
          setUsername(data.username);
          setSavedName(data.username);
          setAvatarPath(data.avatar_path);
          setBio(data.bio ?? "");
          setHasProfile(true);
        } else {
          setMessage("Choose a username to create your creator profile.");
        }
      } catch (err) {
        if (!active) return;

        setLoadError(explain("Your profile could not be loaded.", err));
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadProfile();

    return () => {
      active = false;
    };
  }, [attempt]);

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!userId || saving) return;

    const cleanUsername = username.trim();
    const cleanBio = bio.trim();

    if (cleanUsername.length < 3 || cleanUsername.length > 30) {
      setMessage("Username must contain 3 to 30 characters.");
      return;
    }

    if (!/^[a-zA-Z0-9_]+$/.test(cleanUsername)) {
      setMessage(
        "Username can contain letters, numbers, and underscores only."
      );
      return;
    }

    if (cleanBio.length > 300) {
      setMessage("Biography cannot exceed 300 characters.");
      return;
    }

    setSaving(true);
    setMessage("");

    try {
      if ((await signedInUserId()) !== userId) {
        setMessage("Your session changed. Please sign in again.");
        return;
      }

      const values = {
        username: cleanUsername,
        bio: cleanBio || null,
      };

      // New accounts have no profile yet, so their first save creates it.
      const profiles = supabase.from("profiles");
      const request = hasProfile
        ? profiles.update(values).eq("id", userId)
        : profiles.insert({ id: userId, ...values });

      const { data, error } = await request
        .select("id, username, bio")
        .single();

      if (error?.code === "23505") {
        setMessage("That username is already taken. Please choose another.");
        return;
      }

      if (error) throw error;

      setUsername(data.username);
      setSavedName(data.username);
      setBio(data.bio ?? "");
      setHasProfile(true);
      setMessage("Creator profile saved successfully!");
    } catch (err) {
      setMessage(explain("Your profile could not be saved.", err));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p>Loading creator profile...</p>;
  }

  // An empty form here would look as if the profile had been lost.
  if (loadError) {
    return (
      <LoadError
        text={loadError}
        onRetry={() => setAttempt((current) => current + 1)}
      />
    );
  }

  return (
    <section
      style={{
        maxWidth: "600px",
        margin: "24px auto",
        padding: "24px",
        background: "#ffffff",
        color: "#0f172a",
        border: "1px solid #e2e8f0",
        borderRadius: "14px",
      }}
    >
      <h2>Edit Creator Profile</h2>

      <p style={{ color: "#475569" }}>
        Manage the information visitors see on your published rooms.
      </p>

      {userId && hasProfile ? (
        <ProfilePicture
          userId={userId}
          username={savedName}
          initialPath={avatarPath}
        />
      ) : (
        <p style={{ color: "#475569" }}>
          You can add a profile picture after you save your username.
        </p>
      )}

      <form onSubmit={saveProfile}>
        <div style={{ marginBottom: "18px" }}>
          <label htmlFor="creator-username">
            <strong>Username</strong>
          </label>

          <input
            id="creator-username"
            type="text"
            value={username}
            maxLength={30}
            onChange={(event) => setUsername(event.target.value)}
            required
            style={{
              display: "block",
              width: "100%",
              boxSizing: "border-box",
              marginTop: "8px",
              padding: "12px",
              border: "1px solid #94a3b8",
              borderRadius: "8px",
            }}
          />
        </div>

        <div style={{ marginBottom: "18px" }}>
          <label htmlFor="creator-bio">
            <strong>Biography</strong>
          </label>

          <textarea
            id="creator-bio"
            value={bio}
            maxLength={300}
            rows={5}
            onChange={(event) => setBio(event.target.value)}
            style={{
              display: "block",
              width: "100%",
              boxSizing: "border-box",
              marginTop: "8px",
              padding: "12px",
              border: "1px solid #94a3b8",
              borderRadius: "8px",
              resize: "vertical",
            }}
          />

          <small>{bio.length}/300 characters</small>
        </div>

        <button
          type="submit"
          disabled={saving || !userId}
          style={{
            padding: "12px 20px",
            border: "none",
            borderRadius: "8px",
            background: "#2563eb",
            color: "#ffffff",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          {saving ? "Saving..." : "Save Profile"}
        </button>
      </form>

      {message && (
        <p role="status" style={{ marginTop: "16px" }}>
          {message}
        </p>
      )}
    </section>
  );
}