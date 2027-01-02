import { PlainError } from "./errors";
import { supabase } from "./supabase";

// Reads the saved sign-in, renewing it first if it has run out. The database
// checks who is asking on every request, so this is not the security check.
export async function signedInUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getSession();

  if (error) throw error;

  if (!data.session) {
    throw new PlainError("Your sign-in has ended. Please sign in again.");
  }

  return data.session.user.id;
}
