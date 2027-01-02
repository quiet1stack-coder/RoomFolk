import { useRef, useState } from "react";
import type { ChangeEvent } from "react";

import { explain, PlainError } from "./lib/errors";
import { preparePhoto } from "./lib/preparePhoto";
import { signedInUserId } from "./lib/signedInUserId";
import { supabase } from "./lib/supabase";
import Avatar from "./Avatar";

const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
const maxOriginalSize = 25 * 1024 * 1024;

// Shown at up to 96 pixels, so this stays sharp on high-resolution screens.
const pictureSide = 320;

const photos = () => supabase.storage.from("room-photos");

// Deletes every picture in your avatar folder except the one in use, which
// also clears up after an earlier change that was interrupted.
async function deleteUnusedPictures(userId: string) {
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("avatar_path")
    .eq("id", userId)
    .single();

  if (profileError) throw profileError;

  const folder = `${userId}/avatar`;
  const { data: files, error: listError } = await photos().list(folder);

  if (listError) throw listError;

  const unused = files
    .map((file) => `${folder}/${file.name}`)
    .filter((path) => path !== profile.avatar_path);

  if (unused.length === 0) return;

  const { error: removeError } = await photos().remove(unused);

  if (removeError) throw removeError;
}

export default function ProfilePicture({
  userId,
  username,
  initialPath,
}: {
  userId: string;
  username: string;
  initialPath: string | null;
}) {
  const [path, setPath] = useState(initialPath);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const input = useRef<HTMLInputElement>(null);

  async function savePath(newPath: string | null) {
    const { data, error } = await supabase
      .from("profiles")
      .update({ avatar_path: newPath })
      .eq("id", userId)
      .select("avatar_path")
      .single();

    if (error) throw error;

    setPath(data.avatar_path);
  }

  async function run(
    change: () => Promise<void>,
    success: string,
    failure: string
  ) {
    if (saving) return;

    setSaving(true);
    setMessage("");

    try {
      if ((await signedInUserId()) !== userId) {
        throw new PlainError("Your session changed. Please sign in again.");
      }

      await change();
      setMessage(success);
    } catch (err) {
      setMessage(explain(failure, err));
    }

    // The change itself is already decided, so this can't undo it.
    await deleteUnusedPictures(userId).catch((err: unknown) =>
      console.error("Unused profile pictures were not deleted:", err)
    );

    setSaving(false);
  }

  function choosePicture(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    // Lets the same file be chosen again after a problem.
    event.target.value = "";

    if (!file) return;

    if (!allowedTypes.includes(file.type)) {
      setMessage("Only JPEG, PNG, and WebP images are allowed.");
      return;
    }

    if (file.size > maxOriginalSize) {
      setMessage("The picture must be 25 MB or smaller.");
      return;
    }

    void run(
      async () => {
        // Also removes hidden details, such as GPS position.
        const picture = await preparePhoto(file, {
          maxSide: pictureSide,
          square: true,
        });

        const newPath = `${userId}/avatar/${crypto.randomUUID()}.jpg`;
        const { error } = await photos().upload(newPath, picture, {
          contentType: picture.type,
          upsert: false,
        });

        if (error) throw error;

        await savePath(newPath);
      },
      "Profile picture saved.",
      "Your profile picture could not be saved."
    );
  }

  return (
    <div className="rf-picture-editor">
      <Avatar path={path} name={username} size={96} />

      <div>
        <strong>Profile picture</strong>

        <div className="rf-picture-buttons">
          <input
            ref={input}
            type="file"
            accept={allowedTypes.join(",")}
            aria-label="Choose a profile picture"
            onChange={choosePicture}
            hidden
          />

          <button
            type="button"
            className="rf-secondary-button"
            disabled={saving}
            onClick={() => input.current?.click()}
          >
            {saving ? "Saving..." : path ? "Change picture" : "Add picture"}
          </button>

          {path && (
            <button
              type="button"
              className="rf-secondary-button"
              disabled={saving}
              onClick={() =>
                void run(
                  () => savePath(null),
                  "Profile picture removed.",
                  "Your profile picture could not be removed."
                )
              }
            >
              Remove picture
            </button>
          )}
        </div>

        <small className="rf-muted">
          People signed in to RoomFolk can see it. The middle of the photo is
          used.
        </small>

        {message && <p role="status">{message}</p>}
      </div>
    </div>
  );
}
