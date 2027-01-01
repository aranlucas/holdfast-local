import { required } from "@test/helpers/required";
import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  blankPurchase,
  isDate,
  returnDeadline,
  returnStatus,
  todayInZone,
  validatePurchase,
  purchaseIssues,
  warrantyDeadline,
} from "@/model";
import { extractReceipt, readReceiptFile } from "@/extraction";
import { samplePolicy, sampleText } from "@/samples";
import { exportPacket, packetHTML } from "@/exports";
import JSZip from "jszip";
import { exportBackup, importBackup } from "@/backup";
import { backupRecord } from "@/backup-schema";

function fixture() {
  const p = extractReceipt(sampleText("2026-10-02"));
  p.policy = samplePolicy();
  p.synthetic = true;

  return p;
}

describe("calendar dates independent of timestamps", () => {
  it.each([
    ["2024-02-29", true],
    ["2026-02-29", false],
    ["2026-04-31", false],
    ["2026-2-01", false],
    ["2026-10-02T00:00Z", false],
    ["1899-01-01", false],
  ])("validates %s", (date, valid) => expect(isDate(date)).toBe(valid));
  it.each([
    ["2024-02-28", 2, "2024-03-01"],
    ["2026-12-31", 1, "2027-01-01"],
    ["2026-11-01", 1, "2026-11-02"],
  ])("adds days across boundaries %s", (date, n, result) => expect(addDays(date, n)).toBe(result));
  it.each([
    ["2024-01-31", 1, "2024-02-29"],
    ["2026-01-31", 1, "2026-02-28"],
    ["2026-12-31", 2, "2027-02-28"],
  ])("clamps month-end %s", (date, n, result) => expect(addMonths(date, n)).toBe(result));
  it("distinguishes local today in time zones", () => {
    const now = new Date("2026-10-02T00:30:00Z");
    expect(todayInZone("America/Los_Angeles", now)).toBe("2026-10-01");
    expect(todayInZone("Pacific/Kiritimati", now)).toBe("2026-10-02");
  });
  it("rejects invalid dates in calculations", () =>
    expect(() => addDays("2026-02-30", 1)).toThrow(/valid calendar date/));
});

describe("confirmed item-specific policies", () => {
  it("never assumes a return or warranty duration", () => {
    const p = blankPurchase();
    p.purchaseDate = "2026-10-02";
    expect(returnDeadline(p).date).toBeNull();
    expect(warrantyDeadline(p).date).toBeNull();
  });
  it("makes day zero versus day one explicit", () => {
    const p = fixture();
    expect(returnDeadline(p).date).toBe("2026-10-07");
    p.policy.countStart = true;
    expect(returnDeadline(p).date).toBe("2026-10-06");
    expect(returnDeadline(p).explanation).toContain("day 1");
  });
  it("does not invent a delivery date", () => {
    const p = fixture();
    p.policy.startOn = "arrival";
    expect(returnDeadline(p).state).toBe("unknown");
    p.arrivalDate = "2026-09-15";
    expect(returnDeadline(p).date).toBe("2026-10-15");
  });
  it("allows an exact date to override durations", () => {
    const p = fixture();
    p.policy.returnMode = "date";
    p.policy.returnDate = "2026-12-31";
    p.policy.warrantyMode = "date";
    p.policy.warrantyDate = "2027-01-15";
    expect(returnDeadline(p).date).toBe("2026-12-31");
    expect(warrantyDeadline(p).date).toBe("2027-01-15");
  });
  it("records no stated window without asserting entitlement", () => {
    const p = fixture();
    p.policy.returnMode = "none";
    expect(returnDeadline(p).state).toBe("none");
    expect(returnStatus(p).label).toBe("No stated window");
  });
  it("rejects missing sources and item scope", () => {
    const p = fixture();
    p.policy.sourceLabel = "";
    p.policy.appliesTo = "";
    expect(validatePurchase(p)).toHaveLength(2);
  });
  it("rejects fractional durations and reversed delivery", () => {
    const p = fixture();
    p.policy.returnDays = 1.5;
    expect(validatePurchase(p).join(" ")).toContain("whole number");
    p.arrivalDate = "2026-01-01";
    expect(validatePurchase(p).join(" ")).toContain("Delivery cannot");
  });
  it("returns unknown rather than overflowing supported date range", () => {
    const p = fixture();
    p.purchaseDate = "2199-12-31";
    expect(returnDeadline(p).state).toBe("unknown");
    expect(warrantyDeadline(p).state).toBe("unknown");
  });
  it("marks today, past dates and closed outcomes distinctly", () => {
    const p = fixture();
    expect(returnStatus(p, "2026-10-07").label).toBe("Recorded date is today");
    expect(returnStatus(p, "2026-10-08").key).toBe("passed");
    p.outcome = "returned";
    expect(returnStatus(p).key).toBe("closed");
  });
});

describe("transparent local extraction", () => {
  it("extracts values with line-level source evidence", () => {
    const p = fixture();
    expect(p.merchant).toBe("Northline Audio");
    expect(p.item).toBe("Studio wireless headphones");
    expect(p.amount).toBe("193.32");
    expect(p.purchaseDate).toBe("2026-09-07");
    expect(p.evidence.merchant.line).toBe(2);
    expect(p.evidence.purchaseDate.excerpt).toBe("Purchase date: 2026-09-07");
  });
  it("retains policy wording without enabling a return rule", () => {
    const p = extractReceipt(sampleText());
    expect(p.policy.text).toContain("SAMPLE RETURN");
    expect(p.policy.returnMode).toBe("unknown");
  });
  it("supports named dates and foreign currencies", () => {
    const p = extractReceipt(
      "Merchant: Shop\nDate: February 28, 2026\nItem: Hat\nSubtotal: 10.00\nTotal: EUR 12.00",
    );

    expect(p.purchaseDate).toBe("2026-02-28");
    expect(p.amount).toBe("12.00");
    expect(p.currency).toBe("EUR");
  });
  it("does not treat numeric month/day dates as ISO", () =>
    expect(extractReceipt("Date: 31/12/2026").purchaseDate).toBe(""));
  it("preserves an image as evidence without fake OCR", async () => {
    const p = await readReceiptFile(new File(["image data"], "photo.png", { type: "image/png" }));

    expect(p.item).toBe("");
    expect(p.attachments[0].name).toBe("photo.png");
    expect(p.notes).toContain("not extracted");
  });
});

describe("portable, safe proof and backup exports", () => {
  it("escapes the item and policy source in packet HTML", () => {
    const p = fixture();
    p.item = "<script>alert(1)</script>";
    p.policy.sourceLabel = 'a&b" onclick="evil';
    const html = packetHTML(p);
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("a&amp;b&quot; onclick=&quot;evil");
  });
  it("creates an offline packet with original bytes and a checklist", async () => {
    const p = fixture();
    p.attachments = [
      {
        id: "original",
        name: "folder/receipt.txt",
        type: "text/plain",
        size: 3,
        blob: new Blob(["abc"]),
      },
    ];
    const packet = await exportPacket(p);
    const zip = await JSZip.loadAsync(await packet.arrayBuffer());
    const evidence = zip.file(/^evidence\//);
    expect(evidence).toHaveLength(1);
    expect(evidence[0].name).toMatch(/^evidence\/[^/\\]*receipt\.txt$/);
    expect(await evidence[0].async("string")).toBe("abc");
    expect(zip.file("proof-packet.html")).not.toBeNull();
    expect(zip.file("checklist.md")).not.toBeNull();

    const purchaseJson: unknown = JSON.parse(
      await required(zip.file("purchase.json"), "Expected packet metadata").async("string"),
    );

    expect(purchaseJson).toMatchObject({
      attachments: [{ id: "original", name: "folder/receipt.txt", type: "text/plain", size: 3 }],
    });
    expect(purchaseJson).not.toHaveProperty("attachments.0.blob");
    expect(await p.attachments[0].blob.text()).toBe("abc");
  });
  it("keeps the file type of evidence with a long name", async () => {
    const p = fixture();
    p.attachments = [
      {
        id: "original",
        name: `${"scanned receipt ".repeat(10)}.pdf`,
        type: "application/pdf",
        size: 3,
        blob: new Blob(["abc"]),
      },
    ];
    const zip = await JSZip.loadAsync(await (await exportPacket(p)).arrayBuffer());
    expect(zip.file(/^evidence\//)[0].name).toMatch(/\.pdf$/);
  });
  it("rejects a proof packet used as a backup", async () => {
    const packet = await exportPacket(fixture());
    await expect(importBackup([new File([packet], "proof.zip")])).rejects.toThrow(
      "not a Holdfast backup",
    );
  });
  it("rejects missing attachment evidence before saving", async () => {
    const p = fixture();
    p.attachments = [
      {
        id: "file-1",
        name: "receipt.txt",
        type: "text/plain",
        size: 3,
        blob: new Blob(["abc"]),
      },
    ];
    const [{ blob }] = await exportBackup([p]);
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    zip.remove(`evidence/${p.id}/file-1`);
    const damaged = await zip.generateAsync({ type: "blob" });
    await expect(importBackup([new File([damaged], "damaged.zip")])).rejects.toThrow(
      "Missing evidence",
    );
  });
});

it("labels a date with no purchase label as a suggestion", () => {
  const p = extractReceipt("Merchant: Shop\nDelivery date: 2026-10-02\nItem: Hat");

  expect(p.evidence.purchaseDate.confidence).toBe("medium");
  expect(p.evidence.purchaseDate.note).toContain("delivery date");
});

it("discloses the editable default for an unspecified dollar currency", () => {
  const p = extractReceipt("Merchant: Shop\nDate: 2026-10-02\nItem: Hat\nTotal: $19.00");

  expect(p.evidence.amount.note).toContain("USD is an editable default");
});

it("rejects invalid backup record fields", () => {
  const p = fixture();
  expect(() => backupRecord.parse({})).toThrow(/merchant/);
  expect(() =>
    backupRecord.parse({ ...p, policy: { ...p.policy, returnMode: "invalid" } }),
  ).toThrow(/returnMode/);
  expect(() => backupRecord.parse({ ...p, synthetic: "false" })).toThrow(/synthetic/);
  expect(() => backupRecord.parse({ ...p, checklist: { receipt: "yes" } })).toThrow(/receipt/);
  expect(() =>
    backupRecord.parse({
      ...p,
      policy: { ...p.policy, returnDays: Infinity },
    }),
  ).toThrow(/returnDays/);
  expect(() =>
    backupRecord.parse({
      ...p,
      evidence: { ...p.evidence, item: { ...p.evidence.item, line: 0 } },
    }),
  ).toThrow(/line/);
});

it("assigns verification errors to the facts users must correct", () => {
  const p = fixture();
  p.merchant = "";
  p.purchaseDate = "invalid";
  p.policy.returnDays = 0;
  const issues = purchaseIssues(p);
  expect(issues).toContainEqual({ group: "facts", message: "Enter the merchant." });
  expect(issues).toContainEqual({
    group: "dates",
    message: "Enter a valid purchase date between 1900 and 2199.",
  });
  expect(issues).toContainEqual({
    group: "policy",
    message: "Return days must be a whole number from 1 to 3650.",
  });
});

it("requests rule-required delivery dates in date verification", () => {
  const p = fixture();
  p.policy.startOn = "arrival";
  p.arrivalDate = "";
  expect(purchaseIssues(p)).toContainEqual({
    group: "dates",
    message: "Enter the delivery date used by your rule, or choose a purchase-date rule.",
  });
});

it("keeps a policy end before purchase in policy verification", () => {
  const p = fixture();
  p.policy.returnMode = "date";
  p.purchaseDate = "2026-10-02";
  p.policy.returnDate = "2026-10-01";
  expect(purchaseIssues(p)).toContainEqual({
    group: "policy",
    message: "A policy end date cannot be before the purchase date.",
  });
});
