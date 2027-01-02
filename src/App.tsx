import { lazy, Suspense, useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { User } from "@supabase/supabase-js";

import { supabase } from "./lib/supabase";

import CreateRoomPost from "./CreateRoomPost";
import MyRooms from "./MyRooms";
import DiscoverRooms from "./DiscoverRooms";
import EditCreatorProfile from "./EditCreatorProfile";

import AdminReviewQueue from "./safety/AdminReviewQueue";
import BlockedCreators from "./safety/BlockedCreators";
import DeleteAccount from "./safety/DeleteAccount";
import HiddenRoomsNotice from "./safety/HiddenRoomsNotice";
import LegalFooter from "./safety/LegalFooter";
import { useIsAdmin } from "./safety/useIsAdmin";

// Available under "npm run dev" only. Production builds leave this code out.
const DeveloperTools = import.meta.env.DEV
  ? lazy(() => import("./DeveloperTools"))
  : null;

type Page =
  | "home"
  | "discover"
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
  { id: "discover", label: "Discover", icon: "🔎" },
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
  const isAdmin = useIsAdmin(user?.id);

  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const [page, setPage] = useState<Page>("home");

  const [roomsRefreshKey, setRoomsRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;

    supabase.auth.getUser().then(({ data, error }) => {
      if (active && !error) {
        setUser(data.user);
      }
    });

    const { data: listener } =
      supabase.auth.onAuthStateChange((_event, session) => {
        if (active) {
          setUser(session?.user ?? null);
        }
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
      const { error } = await supabase.auth.signUp({
        email,
        password,
      });

      if (error) {
        setMessage(error.message);
      } else {
        setMessage(
          "Registration submitted. Check your email for confirmation."
        );
      }
    } catch {
      setMessage("Unable to complete registration.");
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

      if (error) {
        setMessage(error.message);
      } else {
        setPage("home");
        setMessage("Successfully signed in!");
      }
    } catch {
      setMessage("Unable to sign in.");
    } finally {
      setLoading(false);
    }
  }

  async function signOut() {
    setLoading(true);
    setMessage("");

    try {
      const { error } = await supabase.auth.signOut();

      if (error) {
        setMessage(error.message);
      } else {
        setUser(null);
        setPage("home");
        setEmail("");
        setPassword("");
        setMessage("Successfully signed out.");
      }
    } catch {
      setMessage("Unable to sign out.");
    } finally {
      setLoading(false);
    }
  }

  function changePage(nextPage: Page) {
    setPage(nextPage);
    setMessage("");
  }

  function renderPage() {
    switch (page) {
      case "home":
        return (
          <section>
            <h2>Welcome to RoomFolk!</h2>

            <p>
              Share your space. Discover your style.
            </p>

            <div className="rf-home-grid">
              <button
                type="button"
                className="rf-feature-card"
                onClick={() => changePage("discover")}
              >
                <span className="rf-feature-icon">🔎</span>
                <strong>Discover Rooms</strong>
                <span>
                  Explore inspiring rooms and shop furniture.
                </span>
              </button>

              <button
                type="button"
                className="rf-feature-card"
                onClick={() => changePage("create")}
              >
                <span className="rf-feature-icon">➕</span>
                <strong>Create a Room</strong>
                <span>
                  Share a photograph of your space.
                </span>
              </button>

              <button
                type="button"
                className="rf-feature-card"
                onClick={() => changePage("rooms")}
              >
                <span className="rf-feature-icon">🛋️</span>
                <strong>My Rooms</strong>
                <span>
                  Manage your rooms and furniture tags.
                </span>
              </button>

              <button
                type="button"
                className="rf-feature-card"
                onClick={() => changePage("profile")}
              >
                <span className="rf-feature-icon">👤</span>
                <strong>My Profile</strong>
                <span>
                  Update your creator information.
                </span>
              </button>
            </div>
          </section>
        );

      case "discover":
        return <DiscoverRooms />;

      case "create":
        return (
          <section>
            <h2>Create Room</h2>

            <CreateRoomPost
              onRoomCreated={() => {
                setRoomsRefreshKey((current) => current + 1);
                setMessage("Room created successfully.");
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

            <MyRooms refreshKey={roomsRefreshKey} />
          </section>
        );

      case "profile":
        return (
          <section>
            <EditCreatorProfile />
            <BlockedCreators />
            <DeleteAccount />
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

          .rf-home-grid {
            display: grid;
            grid-template-columns:
              repeat(auto-fit, minmax(min(100%, 240px), 1fr));
            gap: 20px;
            margin-top: 28px;
          }

          .rf-feature-card {
            text-align: left;
            background: white;
            border: 1px solid #e2e8f0;
            border-radius: 16px;
            padding: 26px;
            cursor: pointer;
            display: flex;
            flex-direction: column;
            gap: 12px;
            color: #0f172a;
            box-shadow: 0 4px 14px rgba(0,0,0,0.05);
          }

          .rf-feature-card:hover {
            border-color: #2563eb;
            background: #eff6ff;
          }

          .rf-feature-icon {
            font-size: 32px;
          }

          .rf-feature-card strong {
            font-size: 20px;
          }

          .rf-feature-card span:last-child {
            color: #475569;
            line-height: 1.5;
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

          .rf-nav-button:focus-visible,
          .rf-feature-card:focus-visible,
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

      {user ? (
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
            <div className="rf-panel">
              {renderPage()}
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