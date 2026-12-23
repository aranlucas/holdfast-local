import { expect, it } from "vitest";
import { blankPurchase } from "@/model";
import { deadlineQueue } from "@/policy-events";

const today = "2026-12-23";

function purchase(item: string, date: string) {
  const p = blankPurchase();
  p.item = item;
  p.confirmedAt = "2026-12-01T00:00:00Z";
  p.policy.returnMode = "date";
  p.policy.returnDate = date;
  p.policy.warrantyMode = "none";

  return p;
}

it("orders returns and warranties together beyond the seven-day spotlight", () => {
  const lamp = purchase("Lamp", "2027-01-10");
  lamp.policy.warrantyMode = "date";
  lamp.policy.warrantyDate = "2026-12-24";
  expect(deadlineQueue([lamp, purchase("Cup", "2026-12-28")], today)).toMatchObject([
    { kind: "warranty", date: "2026-12-24" },
    { kind: "return", date: "2026-12-28" },
    { kind: "return", date: "2027-01-10" },
  ]);
});

it("keeps same-day ties in shelf order", () => {
  const entries = deadlineQueue([purchase("Watch", today), purchase("Bag", today)], today);
  expect(entries.map(({ p }) => p.item)).toEqual(["Watch", "Bag"]);
});

it("includes today but excludes passed dates and closed purchases", () => {
  const kept = purchase("Clock", today);
  kept.outcome = "kept";

  const entries = deadlineQueue(
    [purchase("Pen", "2026-12-22"), kept, purchase("Hat", today)],
    today,
  );

  expect(entries.map(({ p }) => p.item)).toEqual(["Hat"]);
});

it("keeps unknown rules after dated entries without inventing dates for them", () => {
  const bag = blankPurchase();
  bag.confirmedAt = "2026-12-01T00:00:00Z";
  expect(deadlineQueue([bag, purchase("Hat", today)], today)).toMatchObject([
    { date: today },
    { kind: "return", date: null, p: { id: bag.id } },
    { kind: "warranty", date: null, p: { id: bag.id } },
  ]);
});
