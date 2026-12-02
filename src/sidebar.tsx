import { useEffect, useState, useSyncExternalStore } from "react";
import { CalendarDays, LockKeyhole, Package, WifiOff } from "lucide-react";

type SidebarProps = {
  page: string;
  setPage: (page: string) => void;
  count: number;
  hasUpcoming: boolean;
};

function subscribeOnline(net: () => void) {
  window.addEventListener("online", net);
  window.addEventListener("offline", net);

  return () => {
    window.removeEventListener("online", net);
    window.removeEventListener("offline", net);
  };
}

function isOnline() {
  return navigator.onLine;
}

export function Sidebar({ page, setPage, count, hasUpcoming }: SidebarProps) {
  const online = useSyncExternalStore(subscribeOnline, isOnline);
  const [offlineReady, setOfflineReady] = useState(false);
  useEffect(() => {
    if (import.meta.env.PROD && "serviceWorker" in navigator) {
      void navigator.serviceWorker
        .register("/sw.js")
        .then(() => navigator.serviceWorker.ready)
        .then(() => setOfflineReady(true))
        .catch(() => setOfflineReady(false));
    }
  }, []);

  return (
    <aside className="sidebar">
      <button type="button" className="brand" onClick={() => setPage("shelf")}>
        <img src="/icon.svg" width="36" height="36" alt="" />
        <span>
          holdfast<span className="brand-period">.</span>
        </span>
      </button>
      <div className="nav-caption">LIFE AFTER CHECKOUT</div>
      <nav aria-label="Main navigation">
        <button
          type="button"
          className={page === "shelf" ? "active" : ""}
          aria-current={page === "shelf" ? "page" : undefined}
          onClick={() => setPage("shelf")}
        >
          <Package size={18} />
          My shelf <span>{count}</span>
        </button>
        <button
          type="button"
          className={page === "timeline" ? "active" : ""}
          aria-current={page === "timeline" ? "page" : undefined}
          onClick={() => setPage("timeline")}
        >
          <CalendarDays size={18} />
          Timeline{hasUpcoming ? <i /> : null}
        </button>
        <button
          type="button"
          className={page === "privacy" ? "active" : ""}
          aria-current={page === "privacy" ? "page" : undefined}
          onClick={() => setPage("privacy")}
        >
          <LockKeyhole size={18} />
          My device
        </button>
      </nav>
      <div className="sidebar-note">
        <div className="tiny-receipt">
          <FileLines />
        </div>
        <p>
          Keep the proof.
          <br />
          <strong>Lose the paper pile.</strong>
        </p>
      </div>
      <div className="sidebar-footer">
        <span className="local-icon">
          <LockKeyhole size={17} />
        </span>
        <div>
          <strong>Only on this device</strong>
          <small>
            {!online ? (
              <>
                <WifiOff size={12} />
                You’re offline
              </>
            ) : offlineReady ? (
              "Ready to work offline"
            ) : (
              "Private local cabinet"
            )}
          </small>
        </div>
      </div>
    </aside>
  );
}

function FileLines() {
  return (
    <svg width="26" height="34" viewBox="0 0 26 34" fill="none" aria-hidden="true">
      <path d="M4 2h18v29l-4-2-5 2-5-2-4 2V2Z" stroke="currentColor" />
      <path d="M8 9h10M8 14h10M8 19h6" stroke="currentColor" strokeLinecap="round" />
    </svg>
  );
}
