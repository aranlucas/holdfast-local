import { useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  ChevronRight,
  CircleHelp,
  Headphones,
  LampDesk,
  Leaf,
  LockKeyhole,
  Package,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";
import {
  daysLeft,
  formatDate,
  money,
  returnDeadline,
  returnStatus,
  warrantyDeadline,
} from "./model";
import { deadlineQueue } from "./policy-events";
import type { Purchase } from "./model";

function ItemIcon({ item }: ItemIconProps) {
  return /headphone/i.test(item) ? (
    <Headphones size={25} strokeWidth={1.4} />
  ) : /lamp/i.test(item) ? (
    <LampDesk size={25} strokeWidth={1.4} />
  ) : /shoe/i.test(item) ? (
    <Leaf size={25} strokeWidth={1.4} />
  ) : (
    <Package size={25} strokeWidth={1.4} />
  );
}

function ReceiptArt() {
  return (
    <div className="receipt-art" aria-hidden="true">
      <div className="receipt-shadow" />
      <div className="paper-slip">
        <div className="paper-brand">
          <ShieldCheck size={24} />
          <span>
            ONE LESS THING
            <br />
            TO WORRY ABOUT
          </span>
        </div>
        <div className="paper-dash" />
        <div className="paper-line">
          <span>Purchase</span>
          <i />
        </div>
        <div className="paper-line">
          <span>Policy</span>
          <i />
        </div>
        <div className="paper-line">
          <span>Proof</span>
          <i />
        </div>
        <div className="paper-dash" />
        <div className="paper-total">
          <span>Peace of mind</span>
          <strong>✓</strong>
        </div>
        <div className="paper-barcode" />
      </div>
      <span className="art-seal">
        <CheckStamp />
      </span>
    </div>
  );
}

function CheckStamp() {
  return (
    <svg width="37" height="37" viewBox="0 0 37 37" fill="none">
      <path
        d="m9 19 6 6 13-14"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

type ShelfProps = {
  purchases: Purchase[];
  soon: Purchase[];
  today: string;
  busy: boolean;
  filter: string;
  search: string;
  setFilter: (value: string) => void;
  setSearch: (value: string) => void;
  onSelect: (id: string) => void;
  onImport: () => void;
  onDemo: () => void;
  onDropFile: (file?: File) => void;
};

type PurchaseRowProps = Pick<ShelfProps, "today" | "onSelect"> & { p: Purchase };

function PurchaseRow({ p, today, onSelect }: PurchaseRowProps) {
  const status = returnStatus(p, today);
  const ret = returnDeadline(p);
  const war = warrantyDeadline(p);

  return (
    <button type="button" className="purchase-row" onClick={() => onSelect(p.id)}>
      <span className="sr-only">Open </span>
      <span className="item-cell">
        <span className={`item-icon ${status.key}`}>
          <ItemIcon item={p.item} />
        </span>
        <span>
          <strong>{p.item}</strong>
          <small>
            {p.merchant}
            {p.synthetic ? " · sample" : ""}
          </small>
        </span>
      </span>
      <span className="purchase-cell">
        <strong>{money(p)}</strong>
        <small>{formatDate(p.purchaseDate)}</small>
      </span>
      <span className="return-cell">
        <span className={`status ${status.tone}`}>{status.label}</span>
        <small>{ret.date ? formatDate(ret.date) : "Rule not confirmed"}</small>
      </span>
      <span className="warranty-cell">
        <ShieldCheck size={14} />
        <span>
          {war.date
            ? formatDate(war.date)
            : war.state === "none"
              ? "None recorded"
              : "Not confirmed"}
        </span>
      </span>
      <ChevronRight className="row-chevron" size={18} />
    </button>
  );
}

function DeadlineQueue({ purchases, today }: Pick<ShelfProps, "purchases" | "today">) {
  const entries = deadlineQueue(purchases, today);

  if (!entries.length) {
    return null;
  }

  return (
    <details className="deadline-queue">
      <summary>Return-ready queue · Upcoming and unknown dates</summary>
      <ol aria-label="Return-ready queue">
        {entries.map(({ p, kind, date }) => (
          <li key={p.id + kind}>
            <strong>{p.item}</strong> · {kind === "return" ? "Return" : "Warranty"} ·{" "}
            {date ? formatDate(date) : "Unknown date"}
            <small>
              {p.merchant} · {p.policy.sourceLabel || "No policy source recorded"}
            </small>
          </li>
        ))}
      </ol>
    </details>
  );
}

function ShelfSpotlight({
  soon,
  purchases,
  today,
  setFilter,
  onSelect,
}: Pick<ShelfProps, "soon" | "purchases" | "today" | "setFilter" | "onSelect">) {
  const unknown = purchases.filter(
    (p) => returnStatus(p, today).key === "unknown" && p.outcome === "active",
  );

  const spotlightEntry = soon
    .flatMap((purchase) => {
      const date = returnDeadline(purchase).date;
      const left = daysLeft(date, today);

      return date && left !== null ? [{ purchase, date, left }] : [];
    })
    // oxlint-disable-next-line unicorn/no-array-sort -- Sort only this newly filtered or mapped array; the browser target remains ES2022.
    .sort((a, b) => a.date.localeCompare(b.date))[0];

  if (spotlightEntry) {
    const { purchase: spotlight, left } = spotlightEntry;

    return (
      <button type="button" className="spotlight" onClick={() => onSelect(spotlight.id)}>
        <span className="spotlight-calendar">
          <CalendarDays size={23} />
        </span>
        <span>
          <strong>A good time to decide.</strong>
          <span>
            {spotlight.item} · your recorded return date is{" "}
            {left === 0 ? "today" : `in ${left} days`}.
          </span>
        </span>
        <span className="spotlight-action">
          Get the proof ready <ArrowRight size={17} />
        </span>
      </button>
    );
  }

  return unknown.length ? (
    <button type="button" className="spotlight question" onClick={() => setFilter("unknown")}>
      <CircleHelp size={25} />
      <span>
        <strong>One small question to clear up.</strong>
        <span>
          {unknown.length} {unknown.length === 1 ? "item needs" : "items need"} an item-specific
          return rule. No dates guessed.
        </span>
      </span>
      <ArrowRight size={18} />
    </button>
  ) : null;
}

function FirstReceipt({
  busy,
  onImport,
  onDropFile,
}: Pick<ShelfProps, "busy" | "onImport" | "onDropFile">) {
  const [drag, setDrag] = useState(false);

  return (
    <div
      className={`first-drop ${drag ? "dragging" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        onDropFile(e.dataTransfer.files[0]);
      }}
    >
      <div className="drop-icon">
        <Upload size={27} strokeWidth={1.5} />
      </div>
      <h3>Your first receipt is a fresh start.</h3>
      <p>
        Drop a document here, or paste its text.
        <br />
        We’ll help you verify the purchase, date, and policy.
      </p>
      <button type="button" className="button secondary" disabled={busy} onClick={onImport}>
        {busy ? "Reading receipt…" : "Add your first receipt"}
        <ArrowRight size={16} />
      </button>
      <span>Everything stays in this browser.</span>
    </div>
  );
}

export function Shelf({
  purchases,
  soon,
  today,
  busy,
  filter,
  search,
  setFilter,
  setSearch,
  onSelect,
  onImport,
  onDemo,
  onDropFile,
}: ShelfProps) {
  const visible = purchases
    .filter(
      (p) =>
        (filter === "all" || returnStatus(p, today).key === filter) &&
        `${p.item} ${p.merchant} ${p.orderNumber}`.toLowerCase().includes(search.toLowerCase()),
    )
    // oxlint-disable-next-line unicorn/no-array-sort -- Sort only this newly filtered or mapped array; the browser target remains ES2022.
    .sort((a, b) => {
      const da = returnDeadline(a).date;
      const db = returnDeadline(b).date;

      return (da ?? "9999").localeCompare(db ?? "9999");
    });

  return (
    <>
      <section className="shelf-hero">
        <div>
          <h1>
            A little less
            <br />
            <em>“where’s that receipt?”</em>
          </h1>
          <p>
            Everything you need for life after checkout.
            <br />
            The dates, the details, and the proof.
          </p>
          <div className="hero-actions">
            <button type="button" className="button primary" onClick={onImport} disabled={busy}>
              <Upload size={17} />
              Give a receipt a home <ArrowRight size={17} />
            </button>
            {!purchases.length ? (
              <button type="button" className="text-button" disabled={busy} onClick={onDemo}>
                <Sparkles size={16} />
                Try a sample shelf
              </button>
            ) : null}
          </div>
        </div>
        <ReceiptArt />
      </section>
      <ShelfSpotlight
        purchases={purchases}
        soon={soon}
        today={today}
        setFilter={setFilter}
        onSelect={onSelect}
      />
      <DeadlineQueue purchases={purchases} today={today} />
      <section className="shelf-section">
        <div className="shelf-title">
          <h2>
            Your shelf <span>{purchases.length}</span>
          </h2>
          {purchases.some((p) => p.synthetic) ? (
            <span className="sample-label">Contains fictional samples</span>
          ) : (
            <span className="quiet footnote">Proof, kept close.</span>
          )}
        </div>
        <div className="shelf-tools">
          <div className="tabs" aria-label="Filter purchases">
            {[
              ["all", "All items"],
              ["soon", "Coming up"],
              ["unknown", "Policy needed"],
              ["passed", "Past dates"],
              ["closed", "Closed"],
            ].map(([v, l]) => (
              <button
                type="button"
                key={v}
                aria-pressed={filter === v}
                className={filter === v ? "selected" : ""}
                onClick={() => setFilter(v)}
              >
                {l}
              </button>
            ))}
          </div>
          <label className="search">
            <Search size={16} />
            <input
              type="search"
              placeholder="Find an item or merchant"
              aria-label="Search purchases"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>
        {purchases.length ? (
          <>
            <div className="list-head">
              <span>ITEM / MERCHANT</span>
              <span>PURCHASED</span>
              <span>RETURN DATE</span>
              <span>WARRANTY DATE</span>
            </div>
            <div className="purchase-list">
              {visible.map((p) => (
                <PurchaseRow key={p.id} p={p} today={today} onSelect={onSelect} />
              ))}
              {!visible.length ? (
                <div className="empty-results">
                  <Search size={27} />
                  <h3>Nothing in this view.</h3>
                  <p>Try another filter or search.</p>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => {
                      setFilter("all");
                      setSearch("");
                    }}
                  >
                    Show all purchases
                  </button>
                </div>
              ) : null}
            </div>
          </>
        ) : (
          <FirstReceipt busy={busy} onImport={onImport} onDropFile={onDropFile} />
        )}
      </section>
      <footer className="page-footer">
        <span>
          <LockKeyhole size={13} />
          Local by design. Yours by default.
        </span>
        <span>Recorded dates are planning aids. Check the merchant’s terms.</span>
      </footer>
    </>
  );
}

type ItemIconProps = { item: string };
