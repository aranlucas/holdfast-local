import { MAX_RECEIPT_CHARACTERS } from "./evidence";
import { useRef, useState } from "react";
import { ArrowRight, FileText, Upload, Sparkles } from "lucide-react";
import { Modal, Notice } from "./ui";
import { extractReceipt, readReceiptFile } from "./extraction";
import { sampleText } from "./samples";
import { todayInZone } from "./model";
import type { Purchase } from "./model";

export function Importer({ onClose, onReady }: ImporterProps) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);

  const input = useRef<HTMLInputElement>(null);

  async function fileReady(file?: File) {
    if (!file) {
      return;
    }

    setError("");
    setBusy(true);

    try {
      onReady(await readReceiptFile(file));
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Could not read this document. Try again or paste its text.",
      );
    } finally {
      setBusy(false);

      if (input.current) {
        input.current.value = "";
      }
    }
  }

  return (
    <Modal
      title="Give your receipt a home"
      onClose={() => {
        if (!busy) {
          onClose();
        }
      }}
    >
      <p className="modal-intro">Drop it in. Verify three facts. Keep a plan and the proof.</p>
      {error ? <Notice kind="error">{error}</Notice> : null}
      <div
        className={`drop-zone ${drag ? "dragging" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);

          if (!busy) {
            fileReady(e.dataTransfer.files[0]).catch(() =>
              setError("Could not read this document. Try again."),
            );
          }
        }}
      >
        <Upload size={30} />
        <strong>{busy ? "Reading on your device…" : "Drop a receipt here"}</strong>
        <span>TXT · PDF · PNG · JPEG · WebP, up to 12 MB</span>
        <button
          type="button"
          className="button secondary"
          onClick={() => input.current?.click()}
          disabled={busy}
        >
          Choose a file
        </button>
        <input
          ref={input}
          type="file"
          accept=".txt,.md,.pdf,.png,.jpg,.jpeg,.webp"
          aria-label="Receipt file"
          onChange={(e) => void fileReady(e.target.files?.[0]).catch(reportError)}
          hidden
        />
      </div>
      <button
        type="button"
        className="text-button multi-sample"
        disabled={busy}
        onClick={() => {
          const p = extractReceipt(
            `SYNTHETIC RECEIPT · Fictional merchant\nMerchant: Northline Goods\nPurchase date: ${todayInZone()}\nOrder: DEMO-BASKET\nItem: Studio wireless headphones — USD 129.00\nItem: Arc desk lamp — USD 48.00\nTax: USD 14.16\nTotal: USD 191.16\nReturn and warranty policies must be checked separately for each item.`,
            "Synthetic Northline multi-item receipt",
          );

          p.synthetic = true;
          onReady(p);
        }}
      >
        <Sparkles size={16} /> Try a receipt with two items
      </button>
      <div className="or">
        <span>or paste the receipt text</span>
      </div>
      <label className="field">
        <span className="sr-only">Receipt text</span>
        <textarea
          aria-label="Receipt text"
          placeholder={"Merchant: …\nPurchase date: YYYY-MM-DD\nItem: …\nTotal: USD …"}
          rows={7}
          maxLength={MAX_RECEIPT_CHARACTERS}
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={busy}
        />
      </label>
      <div className="import-actions">
        <button
          type="button"
          className="text-button"
          onClick={() => {
            const p = extractReceipt(sampleText(), "Synthetic Northline receipt");

            p.synthetic = true;
            onReady(p);
          }}
          disabled={busy}
        >
          <Sparkles size={16} /> Use a synthetic receipt
        </button>
        <button
          type="button"
          className="button primary"
          disabled={!text.trim() || busy}
          onClick={() => onReady(extractReceipt(text))}
        >
          Verify three facts <ArrowRight size={17} />
        </button>
      </div>
      <p className="quiet footnote">
        <FileText size={15} /> PDFs with a text layer are read locally. Photos stay as evidence;
        enter their facts manually. Multiple products get separate verification and timelines.
      </p>
    </Modal>
  );
}

type ImporterProps = {
  onClose: () => void;
  onReady: (p: Purchase) => void;
};
