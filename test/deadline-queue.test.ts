import { expect, it } from "vitest";
import { blankPurchase, todayInZone } from "@/model";
import { deadlineQueue, shelfDeadlines } from "@/policy-events";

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

it("highlights a clamped month-end warranty after the return has passed", () => {
  const clock = purchase("Clock", "2028-02-14");
  clock.purchaseDate = "2028-01-31";
  clock.policy.warrantyMode = "months";
  clock.policy.warrantyMonths = 1;

  expect(shelfDeadlines([clock], "2028-02-21").spotlight).toBeUndefined();
  expect(shelfDeadlines([clock], "2028-02-22").spotlight).toEqual({
    p: clock,
    kind: "warranty",
    left: 7,
  });
  expect(shelfDeadlines([clock], "2028-03-01").upcoming.size).toBe(0);
});

it("lists each purchase once by its earliest upcoming date across spring daylight saving", () => {
  const lamp = purchase("Lamp", "2027-03-17");
  lamp.policy.warrantyMode = "date";
  lamp.policy.warrantyDate = "2027-03-15";
  const cup = purchase("Cup", "2027-03-16");
  const unconfirmed = purchase("Watch", "2027-03-14");
  unconfirmed.confirmedAt = "";

  const { upcoming, warranties, spotlight } = shelfDeadlines(
    [cup, lamp, unconfirmed],
    todayInZone("America/Los_Angeles", new Date("2027-03-15T06:30:00Z")),
  );

  expect([...upcoming]).toEqual([lamp, cup]);
  expect([...warranties]).toEqual([lamp]);
  expect(spotlight).toEqual({ p: lamp, kind: "warranty", left: 1 });
});
