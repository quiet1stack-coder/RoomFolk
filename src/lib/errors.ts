// Turns technical errors into words anyone can act on. The technical details
// still go to the browser's console, for whoever is fixing the problem.

// An error whose message was written for the person using RoomFolk.
export class PlainError extends Error {}

type ErrorDetails = { name?: string; message?: string; code?: string };

const details = (error: unknown) => (error ?? {}) as ErrorDetails;

function isConnectionError(error: unknown): boolean {
  const { name = "", message = "" } = details(error);

  return (
    /^(AuthRetryableFetchError|FunctionsFetchError|AbortError)$/.test(name) ||
    /failed to fetch|fetch failed|load failed|network ?error|abort/i.test(
      message
    )
  );
}

function isSessionError(error: unknown): boolean {
  const { name = "", message = "", code = "" } = details(error);

  return (
    name === "AuthSessionMissingError" ||
    /^(PGRST30[123]|bad_jwt|session_|refresh_token_)/.test(code) ||
    /jwt expired|invalid jwt|"exp" claim/i.test(message)
  );
}

function reasonFor(error: unknown): string {
  if (!navigator.onLine) {
    return "You appear to be offline. Check your connection and try again.";
  }

  if (isConnectionError(error)) {
    return "RoomFolk could not be reached. Check your connection and try again.";
  }

  if (isSessionError(error)) {
    return "Your sign-in has expired. Please sign out and sign in again.";
  }

  // RF001 is set in database/launch-safety/5-suspend-accounts.sql.
  if (details(error).code === "RF001") {
    return "Your account is suspended.";
  }

  // 42501 is the database's "not allowed".
  if (details(error).code === "42501") {
    return "RoomFolk didn't allow this. If it keeps happening, sign out and sign in again.";
  }

  return "Something went wrong. Please try again in a moment.";
}

// "what" says what didn't happen, such as "Your profile could not be saved."
export function explain(what: string, error: unknown): string {
  console.error(what, error);

  return error instanceof PlainError
    ? error.message
    : `${what} ${reasonFor(error)}`;
}

const signInReasons: Record<string, string> = {
  invalid_credentials:
    "That email and password don't match an account. Check both and try again.",
  email_not_confirmed:
    "Please confirm your email first. Open the link RoomFolk emailed you, then sign in.",
  user_already_exists:
    "That email already has an account. Choose Sign In instead.",
  email_exists: "That email already has an account. Choose Sign In instead.",
  email_address_invalid: "That email address can't be used. Please check it.",
  validation_failed: "Please enter a valid email address and a password.",
  over_request_rate_limit:
    "Too many attempts. Please wait a few minutes and try again.",
  over_email_send_rate_limit:
    "Too many emails were requested. Please wait a while and try again.",
  email_address_not_authorized:
    "RoomFolk can't send email to that address yet.",
  same_password: "That is already your password. Please choose a new one.",
  signup_disabled: "New accounts can't be created right now.",
  user_banned: "This account can't sign in.",
};

export function explainSignIn(what: string, error: unknown): string {
  const { code = "", message = "" } = details(error);

  // Supabase's own wording here lists what the password still needs.
  if (code === "weak_password") return message;

  return signInReasons[code] ?? explain(what, error);
}
