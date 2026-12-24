import type { InvoiceCharge, InvoiceLine, Item, PriceTier } from "@/lib/types";

export const money = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
export const fmt = (value: number) => new Intl.NumberFormat("ar-EG", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number.isFinite(value) ? value : 0);
export const num = (value: number) => new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 2 }).format(Number.isFinite(value) ? value : 0);
export const today = () => new Date().toISOString().slice(0, 10);

export const units = [
  { name: "قطعة", factor: 1 },
  { name: "علبة", factor: 6 },
  { name: "كرتونة", factor: 12 },
];

export function itemPrice(item: Item, tier: PriceTier) {
  return tier === "wholesale" ? item.wholesalePrice : tier === "halfWholesale" ? item.halfWholesalePrice : item.retailPrice;
}

export function lineFromItem(item: Item, tier: PriceTier): InvoiceLine {
  return {
    itemId: item.id, itemName: item.name, barcode: item.barcode, qty: 1, unit: "قطعة", unitFactor: 1,
    unitPrice: itemPrice(item, tier), discountPercent: 0, discountValue: 0,
    net: itemPrice(item, tier), cost: item.purchasePrice,
  };
}

export function calculateTotals(lines: InvoiceLine[], charges: InvoiceCharge[]) {
  const valid = lines.filter((line) => line.itemId && line.qty > 0);
  const subtotal = money(valid.reduce((sum, line) => sum + line.qty * line.unitPrice, 0));
  const lineDiscounts = money(valid.reduce((sum, line) => sum + line.discountValue, 0));
  const additions = money(charges.reduce((sum, charge) => sum + charge.addition + subtotal * charge.additionPercent / 100, 0));
  const deductions = money(charges.reduce((sum, charge) => sum + charge.deduction + subtotal * charge.deductionPercent / 100, 0));
  return {
    subtotal, lineDiscounts, additions, deductions,
    grandTotal: money(Math.max(0, subtotal - lineDiscounts + additions - deductions)),
    quantity: valid.reduce((sum, line) => sum + line.qty, 0),
  };
}

export function nextInvoiceNumber(kind: "sale" | "purchase" | "sale_return", numbers: string[]) {
  const prefix = kind === "sale" ? "S" : kind === "sale_return" ? "R" : "P";
  const max = numbers.filter((number) => number.startsWith(`${prefix}-`)).reduce((current, number) => {
    const serial = Number(number.split("-").at(-1));
    return Number.isFinite(serial) ? Math.max(current, serial) : current;
  }, kind === "sale" ? 1244 : kind === "sale_return" ? 0 : 386);
  return `${prefix}-2026-${String(max + 1).padStart(6, "0")}`;
}

const eanL = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const eanG = ["0100111", "0110011", "0011011", "0100001", "0011101", "0111001", "0000101", "0010001", "0001001", "0011101"];
const eanR = eanL.map((code) => code.split("").map((bit) => bit === "1" ? "0" : "1").join("").split("").reverse().join(""));
const parity = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

export function eanCheckDigit(first12: string) {
  const sum = first12.split("").reduce((total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 1 : 3), 0);
  return (10 - sum % 10) % 10;
}

export function isValidEan13(value: string) {
  return /^\d{13}$/.test(value) && eanCheckDigit(value.slice(0, 12)) === Number(value[12]);
}

export function generateEan13(existing: string[] = []) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const random = new Uint32Array(1);
    globalThis.crypto.getRandomValues(random);
    const first12 = `200${String(random[0] % 1000000000).padStart(9, "0")}`;
    const barcode = `${first12}${eanCheckDigit(first12)}`;
    if (!existing.includes(barcode)) return barcode;
  }
  throw new Error("تعذر توليد باركود فريد، حاول مرة أخرى");
}

export function eanBits(value: string) {
  if (!isValidEan13(value)) return "";
  const digits = value.split("").map(Number);
  const pattern = parity[digits[0]];
  let bits = "101";
  for (let index = 0; index < 6; index++) bits += pattern[index] === "L" ? eanL[digits[index + 1]] : eanG[digits[index + 1]];
  bits += "01010";
  for (let index = 7; index < 13; index++) bits += eanR[digits[index]];
  return bits + "101";
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escape = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`;
  const content = "\uFEFF" + [headers, ...rows].map((row) => row.map(escape).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function downloadJson(filename: string, value: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
