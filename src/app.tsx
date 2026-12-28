import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import { Plus, ShieldCheck } from "lucide-react";
import { Shelf } from "./shelf";
import { Sidebar } from "./sidebar";
import { Detail } from "./detail";
import { Importer } from "./importer";
import { Privacy } from "./privacy";
import { Timeline } from "./timeline";
import { Verifier } from "./verifier";
import { Notice } from "./ui";
import { formatDate, todayInZone } from "./model";
import { shelfDeadlines } from "./policy-events";
import type { Purchase } from "./model";
import { demoPurchases } from "./samples";
import { clearPurchases, loadPurchases, saveMany, savePurchase } from "./storage";
import { readReceiptFile } from "./extraction";
import { ReceiptPicker } from "./receipt-picker";
import { receiptItems } from "./receipt-items";

function useToday() {
  const [today, setToday] = useState(todayInZone);
  useEffect(() => {
    const refresh = () => setToday(todayInZone());
    const timer = setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);

    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  return today;
}

type CabinetStatusProps = {
  error: string;
  loaded: boolean;
  load: () => void;
  dismiss: () => void;
};

function CabinetStatus({ error, loaded, load, dismiss }: CabinetStatusProps) {
  if (error) {
    return (
      <div className="app-error">
        <Notice kind="error">{error}</Notice>
        {!loaded ? (
          <button type="button" className="button secondary" onClick={load}>
            Retry device storage
          </button>
        ) : (
          <button type="button" className="text-button" onClick={dismiss}>
            Dismiss
          </button>
        )}
      </div>
    );
  }

  return loaded ? null : (
    <div className="empty-results">
      <p>Opening your local cabinet…</p>
    </div>
  );
}

function useReceiptDrafts(
  save: (p: Purchase) => Promise<void>,
  setSelected: (id: string) => void,
  setToast: (message: string) => void,
  busyRef: RefObject<boolean>,
) {
  const [importing, setImporting] = useState(false);
  const [draft, setDraft] = useState<Purchase | null>(null);
  const [receipt, setReceipt] = useState<Purchase | null>(null);
  const [queue, setQueue] = useState<Purchase[]>([]);
  const [queueTotal, setQueueTotal] = useState(0);

  async function saveDraft(p: Purchase) {
    await save(p);
    setSelected(p.id);
    setDraft(queue[0] || null);
    setQueue(queue.slice(1));
    setToast(
      queue.length
        ? `${p.item} saved. Verify the next item’s own facts.`
        : "Three facts confirmed. Your purchase is saved.",
    );

    if (!queue.length) {
      setQueueTotal(0);
    }
  }

  function startDrafts(items: Purchase[]) {
    setReceipt(null);
    setImporting(false);
    setDraft(items[0] || null);
    setQueue(items.slice(1));
    setQueueTotal(items.length > 1 ? items.length : 0);
  }

  function receiveReceipt(p: Purchase) {
    setImporting(false);

    if (receiptItems(p.receiptText).length > 1) {
      setReceipt(p);
    } else {
      startDrafts([p]);
    }
  }

  function cancelDrafts() {
    if (busyRef.current) {
      return;
    }

    setDraft(null);
    setQueue([]);
    setQueueTotal(0);

    if (queueTotal) {
      setToast("Unsaved items discarded. Already verified items stay on your shelf.");
    }
  }

  return {
    importing,
    setImporting,
    draft,
    setDraft,
    receipt,
    setReceipt,
    startDrafts,
    receiveReceipt,
    saveDraft,
    cancelDrafts,
    queueProgress: queueTotal
      ? { current: queueTotal - queue.length, total: queueTotal }
      : undefined,
  };
}

type ReceiptDialogsProps = {
  drafts: ReturnType<typeof useReceiptDrafts>;
  detail?: Purchase;
  onCloseDetail: () => void;
  busy: boolean;
  save: (purchase: Purchase) => Promise<void>;
};

function ReceiptDialogs({ drafts, detail, onCloseDetail, busy, save }: ReceiptDialogsProps) {
  const {
    importing,
    setImporting,
    draft,
    setDraft,
    receipt,
    setReceipt,
    startDrafts,
    receiveReceipt,
    saveDraft,
    cancelDrafts,
    queueProgress,
  } = drafts;

  return (
    <>
      {importing ? <Importer onClose={() => setImporting(false)} onReady={receiveReceipt} /> : null}
      {receipt ? (
        <ReceiptPicker receipt={receipt} onClose={() => setReceipt(null)} onReady={startDrafts} />
      ) : null}
      {draft ? (
        <Verifier
          key={draft.id}
          initial={draft}
          onClose={cancelDrafts}
          onSave={saveDraft}
          busy={busy}
          queueProgress={queueProgress}
        />
      ) : null}
      {detail && !draft && !receipt ? (
        <Detail
          key={detail.id}
          p={detail}
          onClose={onCloseDetail}
          onEdit={() => setDraft(detail)}
          onSave={save}
          busy={busy}
        />
      ) : null}
    </>
  );
}

export default function App() {
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [page, setPage] = useState("shelf");
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");

  const busyRef = useRef(false);

  const today = useToday();

  const load = useCallback(() => {
    loadPurchases()
      .then((records) => {
        setPurchases(records);
        setLoaded(true);

        return setError("");
      })
      .catch(() =>
        setError(
          "Device storage is unavailable. Your saved cabinet could not be loaded. Retry, or allow browser storage for this address.",
        ),
      );
  }, []);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (!toast) {
      return;
    }

    const timer = setTimeout(() => setToast(""), 5000);

    return () => clearTimeout(timer);
  }, [toast]);

  async function save(p: Purchase) {
    if (busyRef.current) {
      throw new Error("A save is still in progress. Try again in a moment.");
    }

    busyRef.current = true;
    const previous = purchases;
    setBusy(true);
    setPurchases((old) => [p, ...old.filter((x) => x.id !== p.id)]);

    try {
      await savePurchase(p);
      setError("");
    } catch {
      setPurchases(previous);
      throw new Error(
        "Could not save on this device. Check browser storage or free space, then try again. Your draft is still here.",
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const drafts = useReceiptDrafts(save, setSelected, setToast, busyRef);

  async function demo() {
    setBusy(true);

    try {
      const p = demoPurchases();
      await saveMany(p);
      setPurchases((old) => [...p, ...old]);
      setToast("Four fictional purchases added. Every document and policy is synthetic.");
    } catch {
      setError("Could not save samples. Check device storage and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function drop(file?: File) {
    if (!file || busy) {
      return;
    }

    setBusy(true);
    setError("");

    try {
      const p = await readReceiptFile(file);

      drafts.receiveReceipt(p);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read this receipt. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function restore(p: Purchase[]) {
    setBusy(true);

    try {
      await saveMany(p);

      try {
        setPurchases(await loadPurchases());
      } catch {
        setLoaded(false);
        setError(
          "Your backup was saved, but the updated cabinet could not be loaded. Retry device storage to refresh it; no need to restore again.",
        );
      }
    } finally {
      setBusy(false);
    }
  }

  async function clear() {
    setBusy(true);

    try {
      await clearPurchases();
      setPurchases([]);
      setSelected(null);
    } finally {
      setBusy(false);
    }
  }

  const deadlines = useMemo(() => shelfDeadlines(purchases, today), [purchases, today]);

  const detail = purchases.find((p) => p.id === selected);

  return (
    <div className="app-shell">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <Sidebar
        page={page}
        setPage={setPage}
        count={purchases.length}
        hasUpcoming={deadlines.upcoming.size > 0}
      />
      <div className="workspace">
        <header className="topbar">
          <p>
            {page === "shelf" ? "My shelf" : page === "timeline" ? "Timeline" : "My device"}{" "}
            <span>/</span> {formatDate(today)}
          </p>
          <button
            type="button"
            className="button primary"
            onClick={() => drafts.setImporting(true)}
            disabled={!loaded || busy}
          >
            <Plus size={17} />
            Add receipt
          </button>
        </header>
        <main id="main" tabIndex={-1}>
          <CabinetStatus error={error} loaded={loaded} load={load} dismiss={() => setError("")} />
          {page === "shelf" && loaded ? (
            <Shelf
              purchases={purchases}
              deadlines={deadlines}
              today={today}
              busy={busy}
              filter={filter}
              search={search}
              setFilter={setFilter}
              setSearch={setSearch}
              onSelect={setSelected}
              onImport={() => drafts.setImporting(true)}
              onDemo={() => void demo().catch(reportError)}
              onDropFile={(file) => void drop(file).catch(reportError)}
            />
          ) : null}
          {page === "timeline" && loaded ? (
            <Timeline purchases={purchases} onSelect={setSelected} />
          ) : null}
          {page === "privacy" && loaded ? (
            <Privacy purchases={purchases} onRestore={restore} onClear={clear} busy={busy} />
          ) : null}
        </main>
      </div>
      <ReceiptDialogs
        drafts={drafts}
        detail={detail}
        onCloseDetail={() => setSelected(null)}
        busy={busy}
        save={save}
      />
      {toast ? (
        <div className="toast" role="status">
          <ShieldCheck size={18} />
          {toast}
        </div>
      ) : null}
    </div>
  );
}
