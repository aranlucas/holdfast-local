import { expect, it } from "vitest";
import type { TextItem } from "pdfjs-dist/types/src/display/api";
import { extractReceipt, pdfPageText } from "@/extraction";

function textItem(str: string, hasEOL = false): TextItem {
  return {
    str,
    hasEOL,
    dir: "ltr",
    width: 10,
    height: 12,
    transform: [1, 0, 0, 1, 0, 0],
    fontName: "fixture",
  };
}

it("preserves PDF item order, explicit newlines and final unterminated text", () => {
  expect(
    pdfPageText([
      textItem("Merchant:"),
      textItem("Test shop", true),
      textItem("Item: Lamp", true),
      textItem("Total: $12.00"),
    ]),
  ).toBe("Merchant: Test shop\nItem: Lamp\nTotal: $12.00");
});

it("ignores marked-content boundaries without losing receipt text", () => {
  expect(
    pdfPageText([
      { type: "beginMarkedContent", id: "fixture" },
      textItem("Receipt"),
      { type: "endMarkedContent", id: "fixture" },
      textItem("evidence", true),
    ]),
  ).toBe("Receipt evidence");
});

it("keeps explicit empty lines but discards trailing whitespace-only text", () => {
  expect(pdfPageText([textItem("", true), textItem("  ")])).toBe("");
  expect(pdfPageText([textItem("A", true), textItem("", true), textItem("B")])).toBe("A\n\nB");
});

it.each([
  ["Total: €49,99", "49.99", "EUR"],
  ["Total: EUR 1.234,56", "1234.56", "EUR"],
  ["Total: €1.299", "1299", "EUR"],
  ["Total: 50 USD", "50", "USD"],
  ["Total: $50.5", "50.5", "USD"],
  ["Total: $1,299.00", "1299.00", "USD"],
  ["Total: 1,299", "1299", "USD"],
])("reads the amount in %s", (line, amount, currency) => {
  expect(extractReceipt(line)).toMatchObject({ amount, currency });
});

it.each(["Total: $12.34.56", "Total: $1,234.567", "Total: $1,299,00"])(
  "leaves %s for the user instead of suggesting a wrong amount",
  (line) => {
    const p = extractReceipt(line);

    expect(p.amount).toBe("");
    expect(p.evidence.amount.confidence).toBe("unknown");
  },
);

it.each(["Order #: A-123", "Order #A-123", "Order number: A-123"])(
  "reads the order number in %s",
  (line) => {
    expect(extractReceipt(line).orderNumber).toBe("A-123");
  },
);
