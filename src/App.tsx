import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { User } from "@supabase/supabase-js";

import { explain, explainSignIn } from "./lib/errors";
import { supabase } from "./lib/supabase";
import { useOnline } from "./lib/useOnline";

import CreateRoomPost from "./CreateRoomPost";
import MyRooms from "./MyRooms";
import Community from "./Community";
import Followers from "./Followers";
import EditCreatorProfile from "./EditCreatorProfile";
import ErrorBoundary from "./ErrorBoundary";
import ProfileReminder from "./ProfileReminder";

import AdminReviewQueue from "./safety/AdminReviewQueue";
import BlockedCreators from "./safety/BlockedCreators";
import DeleteAccount from "./safety/DeleteAccount";
import HiddenRoomsNotice from "./safety/HiddenRoomsNotice";
import LegalFooter from "./safety/LegalFooter";
import SuspensionNotice from "./safety/SuspensionNotice";
import { useIsAdmin } from "./safety/useIsAdmin";

// Available under "npm run dev" only. Production builds leave this code out.
const DeveloperTools = import.meta.env.DEV
  ? lazy(() => import("./DeveloperTools"))
  : null;

type Page =
  | "home"
  | "search"
  | "create"
  | "rooms"
  | "profile"
  | "review"
  | "developer";

const navigation: {
  id: Page;
  label: string;
  icon: string;
}[] = [
  { id: "home", label: "Home", icon: "🏠" },
  { id: "search", label: "Search", icon: "🔎" },
  { id: "create", label: "Create Room", icon: "➕" },
  { id: "rooms", label: "My Rooms", icon: "🛋️" },
  { id: "profile", label: "My Profile", icon: "👤" },
  ...(DeveloperTools
    ? [
        {
          id: "developer" as const,
          label: "Developer Tools",
          icon: "🧪",
        },
      ]
    : []),
];

export default function App() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [user, setUser] = useState<User | null>(null);
  const [checkedSignIn, setCheckedSignIn] = useState(false);
  const online = useOnline();
  const isAdmin = useIsAdmin(user?.id);

  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const [page, setPage] = useState<Page>("home");
  const [visit, setVisit] = useState(0);
  const [followerId, setFollowerId] = useState<string | null>(null);

  const [roomsRefreshKey, setRoomsRefreshKey] = useState(0);

  // True while signing out on purpose, so only other endings are explained.
  const leaving = useRef(false);

  useEffect(() => {
    let active = true;

    supabase.auth.getUser().then(({ data, error }) => {
      if (active && !error) {
        setUser(data.user);
      }
    });

    const { data: listener } =
      supabase.auth.onAuthStateChange((event, session) => {
        if (!active) return;

        setUser(session?.user ?? null);
        setCheckedSignIn(true);

        if (event === "SIGNED_OUT" && !leaving.current) {
          setMessage(
            "You have been signed out. Please sign in again to continue."
          );
        }

        if (event === "SIGNED_OUT") leaving.current = false;
      });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function signUp(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setLoading(true);
    setMessage("");

    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        // The form can't be sent until the age and terms box is ticked.
        options: {
          data: { age_18_and_terms_accepted_at: new Date().toISOString() },
        },
      });

      if (error) throw error;

      setMessage(
        data.session
          ? "Your account is ready. Welcome to RoomFolk!"
          : "Check your email for a link to confirm your account. If you already have an account, choose Sign In instead."
      );
    } catch (err) {
      setMessage(explainSignIn("Your account could not be created.", err));
    } finally {
      setLoading(false);
    }
  }

  async function signIn() {
    setLoading(true);
    setMessage("");

    try {
      const { error } =
        await supabase.auth.signInWithPassword({
          email,
          password,
        });

      if (error) throw error;

      setPage("home");
      setMessage("Successfully signed in!");
    } catch (err) {
      setMessage(explainSignIn("You could not be signed in.", err));
    } finally {
      setLoading(false);
    }
  }

  async function signOut() {
    setLoading(true);
    setMessage("");
    leaving.current = true;

    try {
      const { error } = await supabase.auth.signOut();

      if (error) throw error;

      setUser(null);
      setPage("home");
      setEmail("");
      setPassword("");
      setMessage("Successfully signed out.");
    } catch (err) {
      setMessage(explain("You are still signed in.", err));
    } finally {
      leaving.current = false;
      setLoading(false);
    }
  }

  function changePage(nextPage: Page) {
    setPage(nextPage);
    setVisit((current) => current + 1);
    setFollowerId(null);
    setMessage("");
  }

  function renderPage() {
    switch (page) {
      case "home":
      case "search":
        // A new key starts the page afresh, so choosing Home again shows the latest posts.
        return <Community key={`${page}-${visit}`} page={page} />;

      case "create":
        return (
          <section>
            <h2>Create Room</h2>

            <ProfileReminder
              userId={user!.id}
              onOpenProfile={() => changePage("profile")}
            />

            <CreateRoomPost
              onRoomCreated={(warning) => {
                setRoomsRefreshKey((current) => current + 1);
                setMessage(warning || "Room created successfully.");
                setPage("rooms");
              }}
            />
          </section>
        );

      case "rooms":
        return (
          <section>
            <h2>My Rooms</h2>

            <HiddenRoomsNotice userId={user!.id} />

            <ProfileReminder
              userId={user!.id}
              onOpenProfile={() => changePage("profile")}
            />

            <MyRooms refreshKey={roomsRefreshKey} />
          </section>
        );

      case "profile":
        // A follower's page opens on top, and Back returns to My Profile.
        if (followerId) {
          return (
            <Community
              page="home"
              startCreatorId={followerId}
              onLeave={() => setFollowerId(null)}
            />
          );
        }

        return (
          <section>
            <EditCreatorProfile />
            <Followers userId={user!.id} onOpenCreator={setFollowerId} />
            <BlockedCreators />
            <DeleteAccount
              onDeleted={() => {
                leaving.current = true;
                setPage("home");
                setMessage("Your account has been deleted.");
              }}
            />
          </section>
        );

      case "review":
        return isAdmin ? <AdminReviewQueue /> : null;

      case "developer":
        return DeveloperTools ? (
          <Suspense fallback={<p>Loading developer tools...</p>}>
            <DeveloperTools />
          </Suspense>
        ) : null;

      default:
        return null;
    }
  }

  return (
    <main className="rf-app">
      <style>
        {`
          .rf-app {
            min-height: 100vh;
            font-family: Arial, sans-serif;
            background: #f8fafc;
            color: #0f172a;
            color-scheme: light;
            --text-h: #0f172a;
          }

          .rf-app * {
            box-sizing: border-box;
          }

          .rf-header {
            background: #ffffff;
            border-bottom: 1px solid #e2e8f0;
            padding: 18px 24px;
          }

          .rf-header-inner {
            max-width: 1250px;
            margin: auto;
            display: flex;
            justify-content: space-between;
            align-items: center;
            flex-wrap: wrap;
            gap: 16px;
          }

          .rf-brand {
            font-size: 28px;
            font-weight: 800;
            color: #2563eb;
            margin: 0;
          }

          .rf-tagline {
            margin: 5px 0 0;
            color: #64748b;
            font-size: 14px;
          }

          .rf-account {
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            gap: 12px;
            font-size: 14px;
          }

          .rf-nav {
            background: #ffffff;
            border-bottom: 1px solid #e2e8f0;
          }

          .rf-nav-inner {
            max-width: 1250px;
            margin: auto;
            padding: 12px 20px;
            display: flex;
            flex-wrap: wrap;
            gap: 10px;
          }

          .rf-nav-button {
            padding: 12px 16px;
            border: none;
            border-radius: 9px;
            background: #f1f5f9;
            color: #334155;
            font-weight: 700;
            cursor: pointer;
          }

          .rf-nav-button:hover {
            background: #dbeafe;
          }

          .rf-nav-button.active {
            background: #2563eb;
            color: white;
          }

          .rf-content {
            max-width: 1250px;
            margin: 0 auto;
            padding: 28px 20px;
          }

          .rf-panel {
            background: white;
            padding: 24px;
            border-radius: 16px;
            border: 1px solid #e2e8f0;
          }

          .rf-primary-button {
            padding: 11px 18px;
            background: #2563eb;
            color: white;
            border: none;
            border-radius: 8px;
            cursor: pointer;
            font-weight: 700;
          }

          .rf-secondary-button {
            padding: 11px 18px;
            background: white;
            color: #334155;
            border: 1px solid #cbd5e1;
            border-radius: 8px;
            cursor: pointer;
            font-weight: 700;
          }

          .rf-primary-button:disabled,
          .rf-secondary-button:disabled {
            opacity: 0.6;
            cursor: not-allowed;
          }

          .rf-muted {
            color: #64748b;
          }

          .rf-login {
            max-width: 450px;
            margin: 50px auto;
            padding: 30px;
            background: white;
            border: 1px solid #e2e8f0;
            border-radius: 16px;
          }

          .rf-input {
            display: block;
            width: 100%;
            padding: 12px;
            margin: 8px 0 18px;
            border: 1px solid #94a3b8;
            border-radius: 8px;
          }

          .rf-status {
            max-width: 1250px;
            margin: 0 auto;
            padding: 12px 20px;
            color: #334155;
          }

          .rf-offline {
            margin: 0;
            padding: 10px 20px;
            background: #fef3c7;
            color: #78350f;
            text-align: center;
          }

          .rf-nav-button:focus-visible,
          .rf-primary-button:focus-visible,
          .rf-secondary-button:focus-visible {
            outline: 3px solid #f59e0b;
            outline-offset: 3px;
          }

          @media (max-width: 600px) {
            .rf-header {
              padding: 16px;
            }

            .rf-nav-inner {
              padding: 10px;
            }

            .rf-nav-button {
              flex: 1 1 135px;
            }

            .rf-content {
              padding: 16px 10px;
            }

            .rf-panel {
              padding: 14px;
            }
          }
        `}
      </style>

      <header className="rf-header">
        <div className="rf-header-inner">
          <div>
            <h1 className="rf-brand">RoomFolk</h1>

            <p className="rf-tagline">
              Share your space. Discover your style.
            </p>
          </div>

          {user && (
            <div className="rf-account">
              <span>
                Signed in as: <strong>{user.email}</strong>
              </span>

              <button
                type="button"
                className="rf-secondary-button"
                onClick={() => void signOut()}
                disabled={loading}
              >
                Sign Out
              </button>
            </div>
          )}
        </div>
      </header>

      {!online && (
        <p className="rf-offline" role="status">
          You're offline. Check your connection to keep using RoomFolk.
        </p>
      )}

      {!checkedSignIn ? (
        <p className="rf-status">Loading RoomFolk...</p>
      ) : user ? (
        <>
          <nav className="rf-nav" aria-label="Main navigation">
            <div className="rf-nav-inner">
              {navigation.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`rf-nav-button ${
                    page === item.id ? "active" : ""
                  }`}
                  aria-current={
                    page === item.id ? "page" : undefined
                  }
                  onClick={() => changePage(item.id)}
                >
                  {item.icon} {item.label}
                </button>
              ))}

              {isAdmin && (
                <button
                  type="button"
                  className={`rf-nav-button ${
                    page === "review" ? "active" : ""
                  }`}
                  aria-current={page === "review" ? "page" : undefined}
                  onClick={() => changePage("review")}
                >
                  🚩 Review Reports
                </button>
              )}
            </div>
          </nav>

          <div className="rf-content">
            <SuspensionNotice userId={user.id} />

            <div className="rf-panel">
              <ErrorBoundary key={page}>
                {renderPage()}
              </ErrorBoundary>
            </div>
          </div>
        </>
      ) : (
        <div className="rf-login">
          <h2>Create an Account</h2>

          <form onSubmit={(e) => void signUp(e)}>
            <label htmlFor="email">Email Address</label>

            <input
              id="email"
              className="rf-input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <label htmlFor="password">Password</label>

            <input
              id="password"
              className="rf-input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
            />

            <div className="rf-consent">
              <input id="consent" type="checkbox" required />

              <label htmlFor="consent">
                New accounts: I am 18 or older, I accept the{" "}
                <a href="#terms">Terms of Service</a>, and I have read the{" "}
                <a href="#privacy">Privacy Policy</a>.
              </label>
            </div>

            <button
              type="submit"
              className="rf-primary-button"
              disabled={loading}
            >
              Create Account
            </button>

            <button
              type="button"
              className="rf-secondary-button"
              onClick={() => void signIn()}
              disabled={loading || !email || !password}
              style={{ marginLeft: "10px" }}
            >
              Sign In
            </button>
          </form>
        </div>
      )}

      {message && (
        <p className="rf-status" role="status">
          {message}
        </p>
      )}

      <LegalFooter />
    </main>
  );
}