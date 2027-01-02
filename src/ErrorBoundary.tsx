import { Component } from "react";
import type { ReactNode } from "react";

// Without this, one unexpected fault would leave a blank white page.
export default class ErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;

    return (
      <div className="rf-load-error" role="alert">
        <p>Something went wrong on this page.</p>

        <button
          type="button"
          className="rf-secondary-button"
          onClick={() => window.location.reload()}
        >
          Reload RoomFolk
        </button>
      </div>
    );
  }
}
