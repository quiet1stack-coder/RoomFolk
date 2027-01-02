import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";

export default function EditCreatorProfile() {
  const [userId, setUserId] = useState<string | null>(null);
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [hasProfile, setHasProfile] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      setLoading(true);
      setMessage("");

      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (!active) return;

      if (authError || !authData.user) {
        setMessage("Please sign in to edit your profile.");
        setLoading(false);
        return;
      }

      const id = authData.user.id;
      setUserId(id);

      const { data, error } = await supabase
        .from("profiles")
        .select("username, bio")
        .eq("id", id)
        .maybeSingle();

      if (!active) return;

      if (error) {
        setMessage(`Unable to load profile: ${error.message}`);
      } else if (data) {
        setUsername(data.username);
        setBio(data.bio ?? "");
        setHasProfile(true);
      } else {
        setMessage("Choose a username to create your creator profile.");
      }

      setLoading(false);
    }

    void loadProfile();

    return () => {
      active = false;
    };
  }, []);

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
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (
        authError ||
        !authData.user ||
        authData.user.id !== userId
      ) {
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

      if (error) {
        setMessage(`Unable to save profile: ${error.message}`);
        return;
      }

      setUsername(data.username);
      setBio(data.bio ?? "");
      setHasProfile(true);
      setMessage("Creator profile saved successfully!");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p>Loading creator profile...</p>;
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