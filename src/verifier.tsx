import { z } from "zod";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, ChevronDown, FileText } from "lucide-react";
import type { EvidenceKey, VerificationDraft, Purchase } from "./model";
import { formatDate, returnDeadline, purchaseIssues, warrantyDeadline } from "./model";
import { samplePolicy } from "./samples";
import { Field, InputField, TextareaField, Modal, Notice } from "./ui";

function EvidenceLine({ p, field }: EvidenceLineProps) {
  const v = p.evidence[field];

  return (
    <details className="evidence">
      <summary>
        <span className={`confidence ${v.confidence}`}>
          {v.confidence === "high"
            ? "Strong match"
            : v.confidence === "medium"
              ? "Suggestion"
              : v.confidence === "confirmed"
                ? "User edited"
                : "Needs your input"}
        </span>
        <span>Source evidence</span>
        <ChevronDown size={13} />
      </summary>
      <div>
        {v.excerpt ? (
          <blockquote>
            “{v.excerpt}” {v.line ? <small>— line {v.line}</small> : null}
          </blockquote>
        ) : null}
        <p>{v.note}</p>
      </div>
    </details>
  );
}

type FactFieldsProps = {
  p: VerificationDraft;
  field: <K extends keyof Purchase>(key: K, value: Purchase[K]) => void;
};

function PurchaseFields({ p, field }: FactFieldsProps) {
  return (
    <>
      <InputField
        label="Merchant"
        value={p.merchant}
        maxLength={200}
        onChange={(e) => field("merchant", e.target.value)}
      />
      <EvidenceLine p={p} field="merchant" />
      <InputField
        label="Item you are tracking"
        hint="Track one product per record. Receipt totals may include other items."

        value={p.item}
        maxLength={300}
        onChange={(e) => field("item", e.target.value)}
      />
      <EvidenceLine p={p} field="item" />
      <div className="form-grid">
        <InputField
          label="Amount for this item"
          inputMode="decimal"
          placeholder="Optional"
          value={p.amount}
          maxLength={20}
          onChange={(e) => field("amount", e.target.value)}
        />
        <Field label="Currency">
          <select value={p.currency} onChange={(e) => field("currency", e.target.value)}>
            {["USD", "EUR", "GBP", "CAD", "AUD", "JPY", "CHF", "INR"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
      </div>
      <EvidenceLine p={p} field="amount" />
      <InputField
        label="Order / receipt number"
        value={p.orderNumber}
        maxLength={200}
        onChange={(e) => field("orderNumber", e.target.value)}
        placeholder="Optional"
      />
    </>
  );
}

function DateFields({ p, field }: FactFieldsProps) {
  return (
    <>
      <InputField
        label="Purchase date"
        type="date"
        min="1900-01-01"
        max="2199-12-31"
        value={p.purchaseDate}
        onChange={(e) => field("purchaseDate", e.target.value)}
      />
      <EvidenceLine p={p} field="purchaseDate" />
      <InputField
        label="Delivery / received date"
        hint="Optional unless a confirmed rule starts on delivery."

        type="date"
        min="1900-01-01"
        max="2199-12-31"
        value={p.arrivalDate}
        onChange={(e) => field("arrivalDate", e.target.value)}
      />
      <div className="date-note">
        <CheckCircle2 size={24} />
        <p>
          Dates are calendar days.
          <br />
          <span>We do not infer midnight cutoffs, shipping time, holidays, or store hours.</span>
        </p>
      </div>
    </>
  );
}

type DraftPolicy = VerificationDraft["policy"];

function readDuration(input: HTMLInputElement) {
  return Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : null;
}

type PolicyFieldsProps = {
  p: VerificationDraft;
  policy: <K extends keyof DraftPolicy>(key: K, value: DraftPolicy[K]) => void;
  onSample: () => void;
};

function PolicyFields({ p, policy, onSample }: PolicyFieldsProps) {
  const returns = returnDeadline(p);
  const warranty = warrantyDeadline(p);

  return (
    <>
      <div className="policy-top">
        <Field label="Return rule">
          <select
            value={p.policy.returnMode}
            onChange={(e) =>
              policy(
                "returnMode",
                z.enum(["unknown", "days", "date", "none"]).parse(e.target.value),
              )
            }
          >
            <option value="unknown">Unknown — verify with merchant</option>
            <option value="days">A number of calendar days</option>
            <option value="date">An exact end date</option>
            <option value="none">No stated return window</option>
          </select>
        </Field>
        {p.synthetic ? (
          <button type="button" className="text-button" onClick={onSample}>
            Use fictional sample policy
          </button>
        ) : null}
      </div>
      {p.policy.returnMode === "days" ? (
        <>
          <div className="form-grid">
            <InputField
              label="Return window (days)"
              type="number"
              min="1"
              max="3650"
              value={p.policy.returnDays ?? ""}
              onChange={(e) => policy("returnDays", readDuration(e.currentTarget))}
            />
            <Field label="Return window starts on">
              <select
                value={p.policy.startOn}
                onChange={(e) =>
                  policy("startOn", z.enum(["purchase", "arrival"]).parse(e.target.value))
                }
              >
                <option value="purchase">Purchase date</option>
                <option value="arrival">Delivery date</option>
              </select>
            </Field>
          </div>
          <label className="checkbox-line">
            <input
              type="checkbox"
              checked={p.policy.countStart}
              onChange={(e) => policy("countStart", e.target.checked)}
            />
            Count the start date as day 1 <span className="quiet">(otherwise day 0)</span>
          </label>
        </>
      ) : null}
      {p.policy.returnMode === "date" ? (
        <InputField
          label="Exact return end date"
          type="date"
          min="1900-01-01"
          max="2199-12-31"
          value={p.policy.returnDate}
          onChange={(e) => policy("returnDate", e.target.value)}
        />
      ) : null}
      <Field label="Warranty rule">
        <select
          value={p.policy.warrantyMode}
          onChange={(e) =>
            policy(
              "warrantyMode",
              z.enum(["unknown", "months", "date", "none"]).parse(e.target.value),
            )
          }
        >
          <option value="unknown">Unknown — coverage needs verification</option>
          <option value="months">A number of calendar months</option>
          <option value="date">An exact end date</option>
          <option value="none">No stated warranty</option>
        </select>
      </Field>
      {p.policy.warrantyMode === "months" ? (
        <div className="form-grid">
          <InputField
            label="Warranty term (months)"
            type="number"
            min="1"
            max="1200"
            value={p.policy.warrantyMonths ?? ""}
            onChange={(e) => policy("warrantyMonths", readDuration(e.currentTarget))}
          />
          <Field label="Warranty starts on">
            <select
              value={p.policy.warrantyStartOn}
              onChange={(e) =>
                policy("warrantyStartOn", z.enum(["purchase", "arrival"]).parse(e.target.value))
              }
            >
              <option value="purchase">Purchase date</option>
              <option value="arrival">Delivery date</option>
            </select>
          </Field>
        </div>
      ) : null}
      {p.policy.warrantyMode === "date" ? (
        <InputField
          label="Exact warranty end date"
          type="date"
          min="1900-01-01"
          max="2199-12-31"
          value={p.policy.warrantyDate}
          onChange={(e) => policy("warrantyDate", e.target.value)}
        />
      ) : null}
      <InputField
        label="Policy source label"
        hint="A receipt note, saved policy document, or a reference you checked. URLs remain plain text."

        value={p.policy.sourceLabel}
        maxLength={300}
        onChange={(e) => policy("sourceLabel", e.target.value)}
        placeholder="e.g. Receipt policy, checked 2 Oct 2026"
      />
      <InputField
        label="Applies to this item / category"
        value={p.policy.appliesTo}
        maxLength={300}
        placeholder={p.item}
        onChange={(e) => policy("appliesTo", e.target.value)}
      />
      <TextareaField
        label="Policy text and conditions"
        value={p.policy.text}
        maxLength={100000}
        rows={4}
        onChange={(e) => policy("text", e.target.value)}
        placeholder="Paste the item-specific wording; include exclusions, condition requirements, and fees."
      />
      <TextareaField
        label="Exceptions / uncertainty"
        value={p.policy.notes}
        maxLength={10000}
        rows={2}
        onChange={(e) => policy("notes", e.target.value)}
        placeholder="Optional: things to double-check"
      />
      <div className="calculation-preview">
        <strong>Recorded dates</strong>
        <div>
          <span>Return</span>
          <b>{returns.state === "none" ? "No stated window" : formatDate(returns.date)}</b>
        </div>
        <p>{returns.explanation}</p>
        <div>
          <span>Warranty</span>
          <b>{warranty.state === "none" ? "No stated warranty" : formatDate(warranty.date)}</b>
        </div>
        <p>{warranty.explanation}</p>
      </div>
    </>
  );
}

const steps = [
  {
    title: "The purchase",
    heading: "What did you buy?",
    hint: "We suggest matches. You decide what goes in the record.",
    confirmation: "I checked the merchant, item, and amount.",
  },
  {
    title: "The date",
    heading: "When does the clock start?",
    hint: "Calendar dates stay the same across time zones. Confirm a delivery date if the rule starts there.",
    confirmation: "I checked the purchase date and any delivery date.",
  },
  {
    title: "The policy",
    heading: "Which rule applies to this item?",
    hint: "Keep it unknown if you have not checked. Each record has its own item-specific rule.",
    confirmation: "I checked the item-specific rule, or intentionally left it unknown.",
  },
];

type VerificationRailProps = {
  p: VerificationDraft;
  step: number;
  busy: boolean;
  onStep: (step: number) => void;
};

function VerificationRail({ p, step, busy, onStep }: VerificationRailProps) {
  return (
    <aside className="verify-rail">
      <p>
        A quick human check.
        <br />A timeline you can trust.
      </p>
      <ol>
        {steps.map(({ title }, i) => (
          <li key={title} className={step === i ? "current" : step > i ? "done" : ""}>
            <button
              type="button"
              onClick={() => onStep(i)}
              aria-current={step === i ? "step" : undefined}
              disabled={i > step || busy}
            >
              <span>{step > i ? <Check size={15} /> : i + 1}</span>
              {title}
            </button>
          </li>
        ))}
      </ol>
      <div className="rail-source">
        <FileText size={20} />
        <strong>{p.sourceLabel}</strong>
        <span>{p.synthetic ? "Synthetic document · fictional terms" : "Stays on this device"}</span>
      </div>
    </aside>
  );
}

export function Verifier({ initial, onClose, onSave, busy, queueProgress }: VerifierProps) {
  const [p, setP] = useState<VerificationDraft>(initial);
  const [step, setStep] = useState(0);
  const [confirmed, setConfirmed] = useState([false, false, false]);
  const [errors, setErrors] = useState<string[]>([]);

  const stepHeading = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(step);

  useEffect(() => {
    if (previousStep.current !== step) {
      stepHeading.current?.focus();
      previousStep.current = step;
    }
  }, [step]);

  function field<K extends keyof Purchase>(key: K, value: Purchase[K]) {
    setP((old) => {
      const updated = { ...old, [key]: value };

      const evidenceField = (["merchant", "item", "purchaseDate", "amount"] as const).find(
        (candidate) => candidate === key,
      );

      if (evidenceField !== undefined) {
        updated.evidence = {
          ...old.evidence,
          [evidenceField]: {
            ...old.evidence[evidenceField],
            confidence: "confirmed",
            note: "Edited by you. Original extraction evidence is retained.",
          },
        };
      }

      return updated;
    });
    setConfirmed((old) => old.map((v, i) => (i >= step ? false : v)));
  }

  function policy<K extends keyof DraftPolicy>(key: K, value: DraftPolicy[K]) {
    setP((old) => ({ ...old, policy: { ...old.policy, [key]: value } }));
    setConfirmed((old) => old.map((v, i) => (i === 2 ? false : v)));
  }

  function next() {
    const group = step === 0 ? "facts" : "dates";

    const relevant = purchaseIssues(p)
      .filter((issue) => step === 2 || issue.group === group)
      .map((issue) => issue.message);

    if (relevant.length) {
      setErrors(relevant);

      return;
    }

    if (!confirmed[step]) {
      setErrors(["Confirm this fact after checking the evidence."]);

      return;
    }

    setErrors([]);

    if (step < 2) {
      setStep(step + 1);
    } else {
      void onSave({
        ...p,
        policy: {
          ...p.policy,
          returnDays: p.policy.returnDays ?? initial.policy.returnDays,
          warrantyMonths: p.policy.warrantyMonths ?? initial.policy.warrantyMonths,
        },
        confirmedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }).catch((e) => setErrors([e instanceof Error ? e.message : "Could not save. Try again."]));
    }
  }

  return (
    <Modal
      title={initial.confirmedAt ? "Review your facts" : "Verify three facts"}
      onClose={() => {
        if (!busy) {
          onClose();
        }
      }}
      wide
    >
      <div className="verify-layout">
        <VerificationRail
          p={p}
          step={step}
          busy={busy}
          onStep={(i) => {
            setStep(i);
            setErrors([]);
          }}
        />
        <section className="verify-main">
          {queueProgress ? (
            <div className="queue-progress">
              <strong>
                Item {queueProgress.current} of {queueProgress.total} · {p.item}
              </strong>
              <span>
                Saved items stay on your shelf. Closing discards this item and any remaining drafts.
              </span>
            </div>
          ) : null}
          <div className="step-kicker">Fact {step + 1} of 3</div>
          <h3 ref={stepHeading} tabIndex={-1}>
            {steps[step].heading}
          </h3>
          <p className="quiet">{steps[step].hint}</p>
          {p.notes && !initial.confirmedAt ? <Notice>{p.notes}</Notice> : null}
          {errors.length ? (
            <Notice kind="error">
              <ul>
                {errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </Notice>
          ) : null}
          {step === 0 ? <PurchaseFields p={p} field={field} /> : null}
          {step === 1 ? <DateFields p={p} field={field} /> : null}
          {step === 2 ? (
            <PolicyFields
              p={p}
              policy={policy}
              onSample={() => {
                field("policy", samplePolicy(p.item));
              }}
            />
          ) : null}
          <label className="confirm-fact">
            <input
              type="checkbox"
              checked={confirmed[step]}
              onChange={(e) =>
                setConfirmed((old) => old.map((v, i) => (i === step ? e.target.checked : v)))
              }
            />
            <span>{steps[step].confirmation}</span>
          </label>
          <div className="wizard-actions">
            <button
              type="button"
              className="text-button"
              disabled={busy}
              onClick={() => {
                if (step) {
                  setStep(step - 1);
                  setErrors([]);
                } else {
                  onClose();
                }
              }}
            >
              <ArrowLeft size={16} />
              {step ? "Back" : queueProgress ? "Discard remaining items" : "Cancel"}
            </button>
            <button type="button" className="button primary" onClick={next} disabled={busy}>
              {busy ? "Saving…" : step === 2 ? "Save to my shelf" : "Confirm & continue"}
              {step === 2 ? <Check size={17} /> : <ArrowRight size={17} />}
            </button>
          </div>
        </section>
      </div>
    </Modal>
  );
}

type QueueProgress = { current: number; total: number };

type EvidenceLineProps = { p: VerificationDraft; field: EvidenceKey };

type VerifierProps = {
  initial: Purchase;
  onClose: () => void;
  onSave: (p: Purchase) => Promise<void>;
  busy: boolean;
  queueProgress?: QueueProgress;
};
