import { returnDeadline, warrantyDeadline } from "./model";
import type { Purchase } from "./model";

function policyDeadlines(p: Purchase) {
  return [
    { p, kind: "return", deadline: returnDeadline(p) },
    { p, kind: "warranty", deadline: warrantyDeadline(p) },
  ];
}

export function policyEvents(purchases: Purchase[], kind = "all") {
  return purchases
    .filter((p) => p.confirmedAt)
    .flatMap(policyDeadlines)
    .flatMap((e) => {
      const { date } = e.deadline;

      return e.deadline.state === "known" && date && (kind === "all" || e.kind === kind)
        ? [{ ...e, date }]
        : [];
    });
}

export function deadlineQueue(purchases: Purchase[], today: string) {
  return (
    purchases
      .filter((p) => p.outcome === "active")
      .flatMap(policyDeadlines)
      .flatMap(({ p, kind, deadline }) => {
        if (deadline.state === "none") {
          return [];
        }

        const date = p.confirmedAt ? deadline.date : null;

        return date && date < today ? [] : [{ p, kind, date }];
      })
      // oxlint-disable-next-line unicorn/no-array-sort -- Stable sort of a fresh array on ES2022.
      .sort((a, b) => {
        if (!a.date || !b.date) {
          return Number(!a.date) - Number(!b.date);
        }

        return a.date.localeCompare(b.date);
      })
  );
}
