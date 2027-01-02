import { useEffect, useRef, useState } from "react";

import { legalPages } from "./legalPages";
import "./safety.css";

// Each page has its own address, such as /#privacy, so it can be linked to directly.
const currentPage = () =>
  legalPages.find((page) => `#${page.id}` === window.location.hash);

export default function LegalFooter() {
  const [page, setPage] = useState(currentPage);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const update = () => setPage(currentPage());

    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);

  useEffect(() => {
    if (page) {
      if (!dialog.current?.open) dialog.current?.showModal();
      dialog.current?.scrollTo(0, 0);
    } else {
      dialog.current?.close();
    }
  }, [page]);

  function closePage() {
    // The Back button may already have moved on from this page.
    if (!currentPage()) return;

    window.history.replaceState(
      null,
      "",
      window.location.pathname + window.location.search
    );
    setPage(undefined);
  }

  return (
    <footer>
      <nav className="rf-legal-footer" aria-label="Policies">
        {legalPages.map(({ id, title }) => (
          <a key={id} href={`#${id}`}>
            {title}
          </a>
        ))}
      </nav>

      <dialog
        ref={dialog}
        className="rf-dialog rf-legal"
        aria-label={page?.title}
        onClose={closePage}
      >
        {page && (
          <>
            <h2>{page.title}</h2>

            <p className="rf-draft-notice">
              <strong>Draft.</strong> This page needs review by a lawyer before
              RoomFolk launches. Text in [square brackets] still has to be
              filled in.
            </p>

            {page.sections.map((section) => (
              <section key={section.heading}>
                <h3>{section.heading}</h3>
                {section.text?.map((text) => <p key={text}>{text}</p>)}
                {section.list && (
                  <ul>
                    {section.list.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}

            <div className="rf-dialog-buttons">
              <button
                type="button"
                className="rf-secondary-button"
                onClick={() => dialog.current?.close()}
              >
                Close
              </button>
            </div>
          </>
        )}
      </dialog>
    </footer>
  );
}
