// What an emailed link said when it opened RoomFolk. This is read before the
// Supabase client starts, because the client clears it from the address.
const answer = new URLSearchParams(window.location.hash.slice(1));

export const emailLink = {
  isReset:
    answer.get("type") === "recovery" && answer.has("access_token"),
  failed: answer.has("error") || answer.has("error_code"),
};
