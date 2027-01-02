import type { Links } from "./lib/useLinks";

type LinkButtonProps = {
  links: Links;
  id: string;
  kind: "save" | "follow";
  name: string;
};

const text = {
  save: { off: "♡ Save", on: "♥ Saved", add: "Save", remove: "Unsave" },
  follow: {
    off: "+ Follow",
    on: "✓ Following",
    add: "Follow",
    remove: "Unfollow",
  },
};

// Save button for a room, or Follow button for a creator.
export default function LinkButton({
  links,
  id,
  kind,
  name,
}: LinkButtonProps) {
  // You can't follow yourself.
  if (!links.ready || id === links.userId) return null;

  const isOn = links.ids.has(id);
  const busy = links.isBusy(id);
  const words = text[kind];

  return (
    <button
      type="button"
      aria-label={`${isOn ? words.remove : words.add} ${name}`}
      onClick={() => void links.toggle(id)}
      disabled={busy}
      style={{
        marginTop: kind === "save" ? "10px" : 0,
        padding: "9px 16px",
        borderRadius: "9px",
        border: "1px solid #2563eb",
        background: isOn ? "#2563eb" : "#ffffff",
        color: isOn ? "#ffffff" : "#1d4ed8",
        fontWeight: 700,
        fontSize: "14px",
        cursor: busy ? "wait" : "pointer",
        opacity: busy ? 0.6 : 1,
      }}
    >
      {isOn ? words.on : words.off}
    </button>
  );
}
