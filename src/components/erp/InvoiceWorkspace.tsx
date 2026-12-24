"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, Barcode, CalendarDays, Check, ChevronDown, CircleDollarSign, Banknote as BanknoteIcon, Wallet as WalletIcon,
  FileImage, FilePlus2, ChevronsLeft, ChevronsRight, Pause, Pencil, Plus, Printer, Save, Search,
  ShieldCheck, Trash2, UserPlus, X, Camera, FileDown, MessageCircle, Undo2, FileClock,
} from "lucide-react";
import { BarcodeLabel, ClassicButton, Field, Modal, PrintPreview } from "./Ui";
import { InvoiceDocument } from "./InvoicePrint";
import { calculateTotals, fmt, itemPrice, lineFromItem, money, nextInvoiceNumber, num, today, units } from "@/lib/erp-utils";
import type { AppState, InstallmentPlanInput, Invoice, InvoiceCharge, InvoiceLine, InvoicePayload, Item, PaymentMethod, PriceTier } from "@/lib/types";
import { STORE } from "@/lib/seed-data";
import type { ProgramSettings } from "@/lib/settings";
import { CustomerModal, MobileScannerModal, PriceInquiryModal, QuickItemEditor, SalesRegisterModal, exportInvoicePdf } from "./InvoiceAuxiliary";

interface Command { name: string; tick: number }
interface Props {
  state: AppState;
  kind: "sale" | "purchase";
  command: Command;
  onRefresh: () => Promise<void>;
  notify: (message: string, type?: "success" | "error" | "info") => void;
  onClose: () => void;
  onOpenParties: () => void;
  onOpenItems: (itemId: number) => void;
  settings: ProgramSettings;
  active: boolean;
}

type Draft = Omit<InvoicePayload, "lines" | "charges" | "plan" | "attachments">;

const defaultPlan = (total: number): InstallmentPlanInput => ({
  downPayment: money(total * 0.2), interestRate: 12, months: 6,
  firstDueDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  guarantorName: "", guarantorNationalId: "", guarantorPhone: "",
});

export default function InvoiceWorkspace({ state, kind, command, onRefresh, notify, onClose, onOpenParties, onOpenItems, settings, active }: Props) {
  const makeDraft = useCallback((): Draft => ({
    number: nextInvoiceNumber(kind, state.invoices.map((invoice) => invoice.number)), kind,
    partyId: state.parties.find((party) => party.type === (kind === "sale" ? "customer" : "supplier"))?.id ?? null,
    partyName: kind === "sale" ? "عميل نقدي" : "مورد نقدي", priceTier: "retail", paymentMethod: "cash",
    status: "draft", subtotal: 0, lineDiscounts: 0, additions: 0, deductions: 0, grandTotal: 0, paid: 0,
    notes: "", salesperson: "أحمد محمد", cashAccount: "131-الصندوق", warehouse: "المخزن الرئيسي", invoiceDate: today(),
  }), [kind, state.invoices, state.parties]);
  const [draft, setDraft] = useState<Draft>(makeDraft);
  const [lines, setLines] = useState<InvoiceLine[]>([]);
  const [charges, setCharges] = useState<InvoiceCharge[]>([
    { account: "521-مصروفات نقل وشحن", addition: 0, deduction: 0, additionPercent: 0, deductionPercent: 0, notes: "" },
    { account: "431-خصم إضافي مسموح به", addition: 0, deduction: 0, additionPercent: 0, deductionPercent: 0, notes: "" },
  ]);
  const [selectedRow, setSelectedRow] = useState(0);
  const [searchRow, setSearchRow] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<InstallmentPlanInput | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [planDraft, setPlanDraft] = useState<InstallmentPlanInput>(defaultPlan(0));
  const [printOpen, setPrintOpen] = useState(false);
  const [paper, setPaper] = useState<"a4" | "a5" | "thermal" | "label38" | "label50">("a4");
  const [heldOpen, setHeldOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [documentsOpen, setDocumentsOpen] = useState(false);
  const [files, setFiles] = useState<{ name: string; dataUrl: string }[]>([]);
  const [quickPaid, setQuickPaid] = useState(0);
  const [pendingItem, setPendingItem] = useState<{ item: Item; index: number } | null>(null);
  const [floatingOpen, setFloatingOpen] = useState(false);
  const [floatingQuery, setFloatingQuery] = useState("");
  const [quickCategory, setQuickCategory] = useState("الكل");
  const [overpaymentOpen, setOverpaymentOpen] = useState(false);
  const [invoiceSearch, setInvoiceSearch] = useState("");
  const [returnMode, setReturnMode] = useState(false);
  const [originalNumber, setOriginalNumber] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [priceOpen, setPriceOpen] = useState(false);
  const [customerOpen, setCustomerOpen] = useState(false);
  const [customerAdding, setCustomerAdding] = useState(false);
  const [quickItemOpen, setQuickItemOpen] = useState(false);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");
  const [autoSavedAt, setAutoSavedAt] = useState("");
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());
  const pdfRef = useRef<HTMLDivElement>(null);
  const scannerBuffer = useRef({ value: "", at: 0, started: 0 });
  const undoStack = useRef<{ draft: Draft; lines: InvoiceLine[]; charges: InvoiceCharge[]; plan: InstallmentPlanInput | null; quickPaid: number }[]>([]);
  const previousSnapshot = useRef(""); const restoring = useRef(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const lastCommandTick = useRef(0);
  const totals = useMemo(() => calculateTotals(lines, charges), [lines, charges]);
  const heldInvoices = state.invoices.filter((invoice) => invoice.kind === kind && invoice.status === "held");
  const activeParties = state.parties.filter((party) => party.type === (kind === "sale" ? "customer" : "supplier"));

  const reset = useCallback(() => {
    setDraft(makeDraft()); setReturnMode(false); setOriginalNumber(""); setLines([]); setCharges([
      { account: "521-مصروفات نقل وشحن", addition: 0, deduction: 0, additionPercent: 0, deductionPercent: 0, notes: "" },
      { account: "431-خصم إضافي مسموح به", addition: 0, deduction: 0, additionPercent: 0, deductionPercent: 0, notes: "" },
    ]); setPlan(null); setFiles([]); setSelectedRow(0); setQuickPaid(0);
  }, [makeDraft]);

  const loadInvoice = useCallback((invoice: Invoice) => {
    const { lines: savedLines, charges: savedCharges, createdAt: _createdAt, id, ...header } = invoice;
    setDraft({ ...header, id, status: invoice.status === "held" ? "held" : "draft" });
    setLines(savedLines); setCharges(savedCharges.length ? savedCharges : []);
    const contract = state.contracts.find((row) => row.invoiceId === id);
    setPlan(contract ? {
      downPayment: contract.downPayment, interestRate: contract.interestRate, months: contract.months,
      firstDueDate: contract.firstDueDate, guarantorName: contract.guarantorName,
      guarantorNationalId: contract.guarantorNationalId, guarantorPhone: contract.guarantorPhone,
    } : null);
    setFiles(state.attachments.filter((file) => file.invoiceId === id).map(({ name, dataUrl }) => ({ name, dataUrl })));
    setHeldOpen(false); setRegisterOpen(false); setReturnMode(invoice.kind === "sale_return"); setSelectedRow(0);
    notify(`تم فتح الفاتورة ${invoice.number} للتعديل`, "info");
  }, [notify, state.attachments, state.contracts]);

  const save = useCallback(async (status: "posted" | "held" = "posted", overridePlan?: InstallmentPlanInput, automatic = false) => {
    const validLines = lines.filter((line) => line.itemId && line.qty > 0);
    if (!validLines.length) { notify("أضف صنفاً واحداً على الأقل قبل الحفظ", "error"); searchRef.current?.focus(); return; }
    const usedPlan = overridePlan ?? plan;
    if (status === "posted" && draft.paymentMethod === "installment" && !usedPlan) {
      setPlanDraft(defaultPlan(totals.grandTotal)); setPlanOpen(true); return;
    }
    setBusy(true);
    try {
      const payload: InvoicePayload = {
        ...draft, kind: returnMode ? "sale_return" : kind, ...totals, status, paid: draft.paymentMethod === "installment" ? usedPlan?.downPayment ?? 0 : quickPaid > 0 ? quickPaid : ["cash", "transfer", "wallet", "card", "bank", "check"].includes(draft.paymentMethod) ? totals.grandTotal : 0,
        lines: validLines, charges, attachments: files, ...(usedPlan && draft.paymentMethod === "installment" ? { plan: usedPlan } : {}),
      };
      const response = await fetch("/api/invoices", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json() as { id?: number; error?: string };
      if (!response.ok) throw new Error(result.error);
      setDraft((current) => ({ ...current, id: result.id, status }));
      if (usedPlan) setPlan(usedPlan);
      await onRefresh();
      if (!automatic) notify(status === "held" ? `تم تعليق الفاتورة ${draft.number} وحفظ بنودها` : `تم حفظ الفاتورة ${draft.number} وترحيل حركة المخزون`, "success");
      setAutoSavedAt(new Date().toLocaleTimeString("ar-EG"));
      if (status === "posted" && draft.partyId && (!settings.welcomeFirstOnly || state.invoices.filter((invoice) => invoice.partyId === draft.partyId && invoice.status === "posted").length === 0)) setWelcomeOpen(true);
      setPlanOpen(false);
    } catch (error) { notify(error instanceof Error ? error.message : "تعذر الحفظ", "error"); }
    finally { setBusy(false); }
  }, [charges, draft, files, kind, lines, notify, onRefresh, plan, quickPaid, returnMode, settings.welcomeFirstOnly, state.invoices, totals]);

  useEffect(() => {
    if (!active || !command.tick || command.tick === lastCommandTick.current) return;
    lastCommandTick.current = command.tick;
    if (command.name === "save") void save();
    if (command.name === "new") reset();
    if (command.name === "hold") void save("held");
    if (command.name === "resume") setHeldOpen(true);
    if (command.name === "print") { setPaper("a4"); setPrintOpen(true); }
    if (command.name === "preview") { setPaper("a4"); setPrintOpen(true); }
    if (command.name === "edit" && draft.id) notify("الفاتورة مفتوحة بالفعل للتعديل؛ احفظ لاعتماد التغييرات", "info");
    if (command.name === "delete" && draft.id) setDeleteOpen(true);
    if (command.name === "payment") draft.paymentMethod === "installment" ? setPlanOpen(true) : setPaymentOpen(true);
    if (command.name === "documents") setDocumentsOpen(true);
    if (command.name === "close") onClose();
  }, [command, draft.id, draft.paymentMethod, notify, onClose, reset, save]);

  useEffect(() => {
    const keyHandler = (event: KeyboardEvent) => {
      if (!active) return;
      if (event.ctrlKey && event.key.toLowerCase() === "d") { event.preventDefault(); void save("held"); return; }
      if (event.key === "F1") { event.preventDefault(); setPriceOpen(true); return; }
      if (event.key === "F2") { event.preventDefault(); reset(); return; }
      if (event.key === "F3") { event.preventDefault(); setFloatingOpen(true); return; }
      if (event.key === "F4") { event.preventDefault(); setCustomerAdding(false); setCustomerOpen(true); return; }
      if (event.key === "F5" || event.key === "F9") { event.preventDefault(); void save(); return; }
      if (event.key === "F7") { event.preventDefault(); setPrintOpen(true); return; }
      if (event.key === "F8") { event.preventDefault(); setQuickItemOpen(true); return; }
      if (event.key === "F10") { event.preventDefault(); directPrint(); return; }
      if (event.key === " " && document.activeElement?.closest(".invoice-lines-grid") && selectedRow >= 0) { event.preventDefault(); toggleUnit(selectedRow); return; }
      if (/^[0-9A-Za-z]$/.test(event.key)) {
        const now = Date.now(); const restarting = now - scannerBuffer.current.at > 180; scannerBuffer.current = { value: restarting ? event.key : scannerBuffer.current.value + event.key, at: now, started: restarting ? now : scannerBuffer.current.started };
      }
      const target = event.target as HTMLElement | null; const editing = target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.tagName === "SELECT";
      if (event.key === "Enter" && scannerBuffer.current.value.length >= 4 && (!editing || (scannerBuffer.current.value.length >= 8 && Date.now() - scannerBuffer.current.started < 400))) {
        const code = scannerBuffer.current.value; scannerBuffer.current.value = ""; event.preventDefault(); processScannedCode(code);
      }
    };
    window.addEventListener("keydown", keyHandler);
    return () => window.removeEventListener("keydown", keyHandler);
  }, [active, reset, save, selectedRow, lines]);

  useEffect(() => {
    const snapshot = JSON.stringify({ draft, lines, charges, plan, quickPaid });
    if (previousSnapshot.current && previousSnapshot.current !== snapshot && !restoring.current) {
      undoStack.current.push(JSON.parse(previousSnapshot.current)); if (undoStack.current.length > 50) undoStack.current.shift();
    }
    previousSnapshot.current = snapshot; restoring.current = false;
  }, [draft, lines, charges, plan, quickPaid]);
  useEffect(() => {
    if (!active || !lines.some((line) => line.itemId) || draft.status === "posted" || (draft.id && draft.status !== "held")) return;
    const timer = window.setInterval(() => void save("held", undefined, true), 20000);
    return () => window.clearInterval(timer);
  }, [active, draft.id, draft.status, lines, save]);
  useEffect(() => { const timer = window.setInterval(() => setCurrentTime(new Date()), 1000); return () => window.clearInterval(timer); }, []);

  const updateLine = (index: number, patch: Partial<InvoiceLine>) => {
    setLines((current) => current.map((line, rowIndex) => {
      if (rowIndex !== index) return line;
      const next = { ...line, ...patch };
      const gross = next.qty * next.unitPrice;
      if (patch.discountPercent !== undefined) next.discountValue = money(gross * Math.min(100, Math.max(0, next.discountPercent)) / 100);
      if (patch.discountValue !== undefined) {
        next.discountValue = Math.min(gross, Math.max(0, next.discountValue));
        next.discountPercent = gross ? money(next.discountValue / gross * 100) : 0;
      }
      if (patch.qty !== undefined || patch.unitPrice !== undefined || patch.discountPercent !== undefined || patch.discountValue !== undefined) next.discountValue = Math.min(next.discountValue, gross);
      next.net = money(Math.max(0, gross - next.discountValue));
      return next;
    }));
  };

  const requestItem = (index: number, item: Item) => setPendingItem({ item, index });
  const selectItem = (index: number, item: Item, saleUnit: "قطعة" | "دستة" = "قطعة") => {
    const line = lineFromItem(item, draft.priceTier);
    if (saleUnit === "دستة") { line.unit = "دستة"; line.unitFactor = item.piecesPerDozen; line.unitPrice = item.dozenPrice; line.net = item.dozenPrice; }
    setLines((current) => {
      const next = [...current];
      next[index] = { ...line, qty: next[index]?.qty || 1 };
      next[index].net = money(next[index].qty * next[index].unitPrice);
      if (index === current.length) return [...next, ...[]];
      return next;
    });
    if (lines.length === 0 || index === lines.length - 1) setLines((current) => current.length === index + 1 ? current : current);
    setQuery(""); setSearchRow(null); setSelectedRow(index); setPendingItem(null); setFloatingOpen(false);
  };

  function toggleUnit(index: number) {
    const line = lines[index]; const item = state.items.find((row) => row.id === line?.itemId);
    if (!line || !item) return;
    const dozen = line.unit !== "دستة";
    updateLine(index, { unit: dozen ? "دستة" : "قطعة", unitFactor: dozen ? item.piecesPerDozen : 1, unitPrice: dozen ? item.dozenPrice : itemPrice(item, draft.priceTier) });
  }

  const addBlankRow = () => {
    setLines((current) => [...current, { itemId: null, itemName: "", barcode: "", qty: 1, unit: "قطعة", unitFactor: 1, unitPrice: 0, discountPercent: 0, discountValue: 0, net: 0, cost: 0 }]);
    setTimeout(() => searchRef.current?.focus(), 30);
  };

  const results = state.items.filter((item) => `${item.name} ${item.code} ${item.barcode}`.toLowerCase().includes(query.toLowerCase())).slice(0, 7);
  const navigate = (direction: "first" | "previous" | "next" | "last") => {
    const list = [...state.invoices].filter((invoice) => invoice.kind === kind).sort((a, b) => a.number.localeCompare(b.number));
    if (!list.length) return;
    const index = list.findIndex((invoice) => invoice.id === draft.id);
    const target = direction === "first" ? list[0] : direction === "last" ? list.at(-1) : direction === "previous" ? list[Math.max(0, index < 0 ? list.length - 1 : index - 1)] : list[Math.min(list.length - 1, index < 0 ? 0 : index + 1)];
    if (target) loadInvoice(target);
  };

  const changeParty = (id: number) => {
    const party = activeParties.find((row) => row.id === id);
    setDraft((current) => ({ ...current, partyId: id || null, partyName: party?.name ?? (kind === "sale" ? "عميل نقدي" : "مورد نقدي") }));
  };

  const changeTier = (tier: PriceTier) => {
    setDraft((current) => ({ ...current, priceTier: tier }));
    setLines((current) => current.map((line) => {
      const item = state.items.find((row) => row.id === line.itemId);
      if (!item) return line;
      const unitPrice = itemPrice(item, tier) * line.unitFactor;
      return { ...line, unitPrice, net: money(line.qty * unitPrice - line.discountValue) };
    }));
  };

  const changePayment = (paymentMethod: PaymentMethod) => {
    setDraft((current) => ({ ...current, paymentMethod }));
    if (paymentMethod === "installment") { setPlanDraft(plan ?? defaultPlan(totals.grandTotal)); setPlanOpen(true); }
  };

  const remove = async () => {
    if (!draft.id) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/invoices?id=${draft.id}&reason=${encodeURIComponent(deleteReason)}`, { method: "DELETE" });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error);
      await onRefresh(); setDeleteOpen(false); reset(); notify("تم حذف الفاتورة وعكس أثرها المخزني", "success");
    } catch (error) { notify(error instanceof Error ? error.message : "تعذر الحذف", "error"); }
    finally { setBusy(false); }
  };

  const readFiles = (list: FileList | null) => {
    if (!list) return;
    Array.from(list).slice(0, 5 - files.length).forEach((file) => {
      if (file.size > 900_000) { notify(`الملف ${file.name} أكبر من 900 كيلوبايت`, "error"); return; }
      const reader = new FileReader();
      reader.onload = () => setFiles((current) => [...current, { name: file.name, dataUrl: String(reader.result) }]);
      reader.readAsDataURL(file);
    });
  };

  const resolveOverpayment = async (mode: "cash" | "previous" | "credit") => {
    if (mode === "cash") { setQuickPaid(totals.grandTotal); setOverpaymentOpen(false); setPaymentOpen(false); notify(`سلّم الباقي للعميل نقداً: ${fmt(overpaid)} ج.م`, "success"); return; }
    if (!party) { notify("اختر عميلاً مسجلاً أولاً", "error"); return; }
    try {
      const endpoint = mode === "previous" ? "/api/vouchers" : "/api/parties";
      const body = mode === "previous" ? { type: "receipt", partyName: party.name, amount: overpaid, account: "131-الصندوق", notes: `تنزيل باقي زائد من حساب العميل — فاتورة ${draft.number}`, voucherDate: today() } : { ...party, openingBalance: party.openingBalance - overpaid };
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json() as { error?: string }; if (!response.ok) throw new Error(result.error);
      await onRefresh(); setQuickPaid(totals.grandTotal); setOverpaymentOpen(false); setPaymentOpen(false);
      notify(mode === "previous" ? "تم إنشاء سند قبض بالزائد وتنزيله من الحساب السابق" : "تمت إضافة الزائد كرصيد دائن للعميل", "success");
    } catch (error) { notify(error instanceof Error ? error.message : "تعذر ترحيل الزائد", "error"); }
  };

  useEffect(() => {
    setPaper(settings.invoiceTemplate === "thermal" ? "thermal" : settings.invoiceTemplate === "a5" ? "a5" : "a4");
  }, [settings.invoiceTemplate]);
  useEffect(() => {
    setCharges((current) => {
      const withoutTax = current.filter((charge) => charge.account !== "516-ضريبة القيمة المضافة");
      return settings.visibility.tax ? [...withoutTax, { account: "516-ضريبة القيمة المضافة", addition: 0, deduction: 0, additionPercent: settings.vatRate, deductionPercent: 0, notes: "ضريبة القيمة المضافة من إعدادات المحل" }] : withoutTax;
    });
  }, [settings.visibility.tax, settings.vatRate]);

  function undo() {
    const previous = undoStack.current.pop(); if (!previous) { notify("لا توجد تعديلات سابقة للتراجع عنها", "info"); return; }
    restoring.current = true; setDraft(previous.draft); setLines(previous.lines); setCharges(previous.charges); setPlan(previous.plan); setQuickPaid(previous.quickPaid); notify("تم التراجع عن آخر تعديل", "success");
  }
  function openInvoiceByNumber() {
    const invoice = state.invoices.find((row) => row.number.toLowerCase() === invoiceSearch.trim().toLowerCase());
    if (!invoice) { notify("لم يتم العثور على فاتورة بهذا الرقم", "error"); return; } loadInvoice(invoice); setInvoiceSearch("");
  }
  function loadOriginalInvoice() {
    const original = state.invoices.find((row) => row.number.toLowerCase() === originalNumber.trim().toLowerCase() && row.kind === "sale");
    if (!original) { notify("الفاتورة الأصلية غير موجودة", "error"); return; }
    const next = makeDraft(); setDraft({ ...next, kind: "sale_return", number: nextInvoiceNumber("sale_return", state.invoices.map((invoice) => invoice.number)), partyId: original.partyId, partyName: original.partyName, priceTier: original.priceTier, paymentMethod: "cash" });
    setLines(original.lines.map((line) => ({ ...line, id: undefined }))); setCharges(original.charges.map((charge) => ({ ...charge, id: undefined }))); setReturnMode(true); notify(`تم تحميل ${original.lines.length} صنف من الفاتورة الأصلية`, "success");
  }
  function insertScannedItem(item: Item, qty = 1) {
    setLines((current) => {
      const blank = current.findIndex((line) => !line.itemId); const existing = current.findIndex((line) => line.itemId === item.id && line.unit !== "دستة");
      if (existing >= 0) return current.map((line, index) => index === existing ? { ...line, qty: line.qty + qty, net: money((line.qty + qty) * line.unitPrice - line.discountValue) } : line);
      const line = lineFromItem(item, draft.priceTier); line.qty = qty; line.net = money(qty * line.unitPrice);
      if (blank >= 0) return current.map((row, index) => index === blank ? line : row); return [...current, line];
    }); notify(`تمت إضافة ${item.name} — الكمية ${qty}`, "success");
  }
  function processScannedCode(rawCode: string) {
    const code = rawCode.trim(); const exact = state.items.find((item) => item.barcode === code || item.code.toLowerCase() === code.toLowerCase());
    if (exact) { insertScannedItem(exact); return; }
    if (/^2\d{12}$/.test(code)) {
      const item = state.items.find((row) => Number(row.barcode.slice(7, 12)) === Number(code.slice(2, 7)));
      if (item) { const value = Number(code.slice(7, 12)); const qty = /كجم|وزن|كيلو/.test(item.unit) ? value / 1000 : money(value / 100 / Math.max(.01, itemPrice(item, draft.priceTier))); insertScannedItem(item, Math.max(.001, qty)); return; }
    }
    notify(`الباركود ${code} غير مسجل في دليل الأصناف`, "error");
  }
  function directPrint() {
    setPrintOpen(true); document.getElementById("dynamic-print-size")?.remove(); const style = document.createElement("style"); style.id = "dynamic-print-size";
    style.textContent = `@page{size:${paper === "thermal" ? "80mm 297mm" : paper === "a5" ? "A5 portrait" : "A4 portrait"};margin:${paper === "thermal" ? "3mm" : "9mm"}}`; document.head.appendChild(style); window.setTimeout(() => window.print(), 180);
  }
  async function downloadPdf() {
    if (!pdfRef.current) return; try { await exportInvoicePdf(pdfRef.current, draft.number, paper === "thermal" ? "thermal" : paper === "a5" ? "a5" : "a4"); notify("تم إنشاء ملف PDF الحقيقي وتنزيله", "success"); } catch { notify("تعذر إنشاء PDF على هذا المتصفح", "error"); }
  }
  function shareWhatsapp() {
    if (!party?.phone) { notify("اختر عميلاً له رقم واتساب مسجل", "error"); return; }
    const details = [`${settings.storeName}`, `فاتورة ${draft.number} — ${draft.invoiceDate}`, ...lines.filter((line) => line.itemId).map((line) => `${line.itemName}: ${line.qty} ${line.unit} = ${fmt(line.net)}`), `الإجمالي: ${fmt(totals.grandTotal)} ج.م`, `المدفوع: ${fmt(quickPaid)} ج.م`, `المتبقي: ${fmt(Math.max(0, totals.grandTotal - quickPaid))} ج.م`].join("\n");
    window.open(`https://wa.me/${party.phone.replace(/\D/g, "").replace(/^0/, "20")}?text=${encodeURIComponent(details)}`, "_blank", "noopener,noreferrer");
  }

  const floatingItems = state.items.filter((item) => `${item.name} ${item.barcode} ${item.code}`.toLowerCase().includes(floatingQuery.toLowerCase()));
  const quickItems = state.items.filter((item) => item.quickItem && (quickCategory === "الكل" || item.category === quickCategory)).slice(0, 12);
  const party = state.parties.find((row) => row.id === draft.partyId);
  const previousBalance = party ? party.openingBalance + state.invoices.filter((invoice) => invoice.partyId === party.id && invoice.status === "posted").reduce((sum, invoice) => sum + (invoice.kind === "sale" ? invoice.grandTotal - invoice.paid : -(invoice.grandTotal - invoice.paid)), 0) - state.vouchers.filter((voucher) => voucher.partyName === party.name && voucher.type === "receipt").reduce((sum, voucher) => sum + voucher.amount, 0) + state.vouchers.filter((voucher) => voucher.partyName === party.name && voucher.type === "payment").reduce((sum, voucher) => sum + voucher.amount, 0) : 0;
  const overpaid = Math.max(0, quickPaid - totals.grandTotal);
  const immediatePayment = ["cash", "transfer", "wallet", "card", "bank", "check"].includes(draft.paymentMethod);
  const effectivePaid = draft.paymentMethod === "installment" ? plan?.downPayment ?? 0 : quickPaid > 0 ? quickPaid : immediatePayment ? totals.grandTotal : 0;

  return (
    <div className={`invoice-workspace ${settings.visibility.discount ? "" : "hide-discount"} ${settings.visibility.quickItems ? "has-quick" : ""}`}>
      <div className="invoice-commandbar">{settings.visibility.undo && <button data-kind="aux" onClick={undo} title="التراجع عن آخر تعديل"><Undo2 size={15} /> تراجع</button>}<div className="invoice-number-search"><input dir="ltr" value={invoiceSearch} onChange={(event) => setInvoiceSearch(event.target.value)} onKeyDown={(event) => event.key === "Enter" && openInvoiceByNumber()} placeholder="S-2026-000001" /><button onClick={openInvoiceByNumber}><Search size={14} /></button></div>{kind === "sale" && settings.visibility.returnMode && <button className={returnMode ? "active" : ""} onClick={() => { const next = !returnMode; setReturnMode(next); setDraft((current) => ({ ...current, id: undefined, status: "draft", number: nextInvoiceNumber(next ? "sale_return" : "sale", state.invoices.map((invoice) => invoice.number)) })); }}>مرتجع</button>}{returnMode && <div className="original-invoice-search"><input dir="ltr" value={originalNumber} onChange={(event) => setOriginalNumber(event.target.value)} onKeyDown={(event) => event.key === "Enter" && loadOriginalInvoice()} placeholder="باركود / رقم الأصل" /><button onClick={loadOriginalInvoice}>مسح الأصل</button></div>}<button data-kind="delete" disabled={!draft.id} onClick={() => setDeleteOpen(true)}><Trash2 size={14} /> حذف</button><label className="invoice-live-time"><input type="date" value={draft.invoiceDate} onChange={(event) => setDraft({ ...draft, invoiceDate: event.target.value })} /><b dir="ltr">{currentTime.toLocaleTimeString("en-GB")}</b></label>{settings.visibility.camera && <button onClick={() => setMobileOpen(true)}><Camera size={15} /> كاميرا الموبايل</button>}<button data-kind="print" onClick={directPrint}><Printer size={15} /> طباعة F10</button>{settings.visibility.pdf && <button onClick={() => void downloadPdf()}><FileDown size={15} /> PDF</button>}{settings.visibility.whatsapp && <button onClick={shareWhatsapp}><MessageCircle size={15} /> واتساب</button>}<button onClick={() => setDocumentsOpen(true)}><FileImage size={14} /> الوثائق</button></div>
      <div className="document-caption"><span className="caption-icon">{kind === "sale" ? <FilePlus2 size={17} /> : <Barcode size={17} />}</span><b>{returnMode ? "مرتجع مبيعات" : kind === "sale" ? "فاتورة مبيعات" : "فاتورة مشتريات"}</b><span className="caption-path">فواتير / {kind === "sale" ? "مبيعات" : "مشتريات"} / {draft.number}</span><span className={`document-status ${draft.status}`}>{draft.status === "held" ? `معلقة ${autoSavedAt ? "— حفظ تلقائي " + autoSavedAt : ""}` : draft.id ? "محفوظة — وضع التعديل" : "مستند جديد"}</span></div>
      <section className="invoice-header-grid">
        <div className="header-column">
          <Field label={kind === "sale" ? "العميل" : "المورد"}><div className="joined-input"><select value={draft.partyId ?? ""} onChange={(event) => changeParty(Number(event.target.value))}>{activeParties.map((party) => <option key={party.id} value={party.id}>{party.code} — {party.name}</option>)}</select><button title="بحث متقدم F4" onClick={() => { setCustomerAdding(false); setCustomerOpen(true); }}><Search size={14} /></button><button title="إضافة عميل" onClick={() => { setCustomerAdding(true); setCustomerOpen(true); }}><UserPlus size={14} /></button></div></Field>
          <Field label="فئة السعر"><select value={draft.priceTier} onChange={(event) => changeTier(event.target.value as PriceTier)}><option value="retail">قطاعي</option><option value="wholesale">جملة</option><option value="halfWholesale">نصف جملة</option></select></Field>
          <Field label="العملة"><select><option>جنيه مصري — EGP</option></select></Field>
          <Field label="التاريخ"><div className="joined-input"><input type="date" value={draft.invoiceDate} onChange={(event) => setDraft({ ...draft, invoiceDate: event.target.value })} /><CalendarDays size={14} /></div></Field>
        </div>
        <div className="header-column">
          <Field label="طريقة الدفع"><select value={draft.paymentMethod} onChange={(event) => changePayment(event.target.value as PaymentMethod)}><option value="cash">نقدي</option><option value="credit">آجل</option><option value="installment">تقسيط</option><option value="transfer">تحويل بنكي</option><option value="wallet">محفظة إلكترونية</option><option value="card">بطاقة بنكية</option><option value="bank">تحويل / شبكة</option><option value="check">شيك</option></select></Field>
          <Field label="البائع"><select value={draft.salesperson} onChange={(event) => setDraft({ ...draft, salesperson: event.target.value })}><option>أحمد محمد</option><option>محمود السيد</option><option>كاشير 1</option></select></Field>
          {settings.visibility.notes && <Field label="ملاحظات"><input value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} placeholder="بيان إضافي يظهر على الفاتورة" /></Field>}
          <Field label="الحساب"><select value={draft.cashAccount} onChange={(event) => setDraft({ ...draft, cashAccount: event.target.value })}><option>131-الصندوق</option><option>132-بنك مصر</option><option>133-فودافون كاش</option></select></Field>
        </div>
        <div className="invoice-number-panel">
          <span>رقم الفاتورة</span><strong dir="ltr">{draft.number}</strong>
          <div className="record-nav"><button onClick={() => navigate("first")} title="الأول"><ChevronsRight size={15} /></button><button onClick={() => navigate("previous")} title="السابق"><ArrowRight size={15} /></button><button onClick={() => navigate("next")} title="التالي"><ArrowLeft size={15} /></button><button onClick={() => navigate("last")} title="الأخير"><ChevronsLeft size={15} /></button></div>
          <label className="header-paid-input">المدفوع<input type="number" min="0" value={effectivePaid} onChange={(event) => setQuickPaid(Number(event.target.value))} onBlur={() => quickPaid > totals.grandTotal && setOverpaymentOpen(true)} /></label><label>المخزن<select value={draft.warehouse} onChange={(event) => setDraft({ ...draft, warehouse: event.target.value })}><option>المخزن الرئيسي</option><option>مخزن الفرع</option></select></label>
          {settings.visibility.previousBalance && kind === "sale" && <div className={`previous-balance ${previousBalance < 0 ? "creditor" : ""}`} style={{ background: settings.amountStyles.previous.background, color: settings.amountStyles.previous.color }}><span>الرصيد السابق</span><b>{fmt(previousBalance)}</b><small>بعد الفاتورة: {fmt(previousBalance + Math.max(0, totals.grandTotal - effectivePaid))}</small></div>}
        </div>
      </section>

      <section className="grid-section items-grid-section">
        <div className="grid-title"><span>أصناف الفاتورة</span><button className="floating-items-open" onClick={() => setQuickItemOpen(true)}><kbd>F8</kbd> صنف جديد</button>{settings.visibility.quickGroups && <button onClick={() => { setFloatingQuery("الأدوات"); setFloatingOpen(true); }}>+ مجموعة</button>}<button className="floating-items-open" onClick={() => setFloatingOpen(true)}><kbd>F3</kbd> بحث أصناف</button><button onClick={() => setPriceOpen(true)}><kbd>F1</kbd> استعلام سعر</button><button onClick={() => setPrintOpen(true)}><kbd>F7</kbd> معاينة</button><span>Space لتبديل الوحدة — + لإضافة سطر</span><button onClick={addBlankRow}><Plus size={13} /> صنف</button></div>
        {settings.visibility.quickItems && <aside className="quick-items-panel"><h3>بيع سريع</h3><p>بدون باركود</p><select value={quickCategory} onChange={(event) => setQuickCategory(event.target.value)}><option>الكل</option>{[...new Set(state.items.filter((item) => item.quickItem).map((item) => item.category))].map((category) => <option key={category}>{category}</option>)}</select><div>{quickItems.map((item) => <button key={item.id} onClick={() => { const blank = lines.findIndex((line) => !line.itemId); requestItem(blank >= 0 ? blank : lines.length, item); }}><b>{item.name}</b><span>{fmt(item.retailPrice)} <small>قطعة</small></span></button>)}</div></aside>}
        <div className="data-grid-scroll">
          <table className="data-grid invoice-lines-grid"><thead><tr><th>الرقم</th><th className="item-column">الصنف / الباركود</th><th>الكمية</th><th>الوحدة</th><th>السعر</th><th>الإجمالي</th><th>خصم %</th><th>خصم</th><th>الصافي</th><th>الرصيد</th><th></th></tr></thead>
            <tbody>{lines.map((line, index) => {
              const item = state.items.find((row) => row.id === line.itemId);
              return <tr key={index} className={selectedRow === index ? "active-row" : ""} onClick={() => setSelectedRow(index)}>
                <td className="row-number">{index + 1}</td>
                <td className="item-search-cell"><input ref={index === selectedRow ? searchRef : undefined} value={searchRow === index ? query : line.itemName} onFocus={() => { setSearchRow(index); setQuery(""); setSelectedRow(index); }} onBlur={() => setTimeout(() => setSearchRow(null), 160)} onChange={(event) => { setSearchRow(index); setQuery(event.target.value); }} placeholder="اكتب الاسم أو امسح الباركود..." />
                  {searchRow === index && <div className="live-results">{results.map((result) => <button key={result.id} onMouseDown={(event) => event.preventDefault()} onClick={() => requestItem(index, result)}><span><b>{result.name}</b><small dir="ltr">{result.code} · {result.barcode}</small></span><span><b>قطعة {fmt(itemPrice(result, draft.priceTier))}</b><small>دستة {fmt(result.dozenPrice)} · رصيد {num(result.stock)}</small></span></button>)}{!results.length && <p>لا توجد نتائج مطابقة</p>}</div>}
                </td>
                <td><input className="numeric" type="number" min="0.01" step="0.01" value={line.qty} onChange={(event) => updateLine(index, { qty: Number(event.target.value) })} /></td>
                <td><select value={line.unit} onChange={(event) => { const item = state.items.find((row) => row.id === line.itemId); if (item) updateLine(index, event.target.value === "دستة" ? { unit: "دستة", unitFactor: item.piecesPerDozen, unitPrice: item.dozenPrice } : { unit: "قطعة", unitFactor: 1, unitPrice: itemPrice(item, draft.priceTier) }); }}><option>قطعة</option><option>دستة</option></select><button className="unit-toggle" title="تبديل قطعة / دستة — Space" onClick={() => toggleUnit(index)}>⇄</button></td>
                <td><input className="numeric" type="number" min="0" step="0.01" value={line.unitPrice} onChange={(event) => updateLine(index, { unitPrice: Number(event.target.value) })} /></td>
                <td className="calculated">{fmt(line.qty * line.unitPrice)}</td>
                <td><input className="numeric" type="number" min="0" max="100" value={line.discountPercent} onChange={(event) => updateLine(index, { discountPercent: Number(event.target.value) })} /></td>
                <td><input className="numeric" type="number" min="0" value={line.discountValue} onChange={(event) => updateLine(index, { discountValue: Number(event.target.value) })} /></td>
                <td className="net-cell">{fmt(line.net)}</td><td className={item && item.stock <= item.minStock ? "stock-low" : "stock-ok"}>{item ? num(item.stock / line.unitFactor) : "—"}</td>
                <td><button className="row-delete" onClick={() => setLines((current) => current.filter((_, rowIndex) => rowIndex !== index))}><X size={13} /></button></td>
              </tr>;
            })}</tbody>
          </table>
          {!lines.length && <button className="empty-grid-prompt" onClick={addBlankRow}><Plus size={22} /><b>ابدأ بإضافة أول صنف</b><span>بحث بالاسم أو الكود أو مسح الباركود مباشرة</span></button>}
        </div>
      </section>

      <section className="grid-section charges-grid-section">
        <div className="grid-title"><span>الإضافات والحسميات على مستوى الفاتورة</span><button onClick={() => setCharges((current) => [...current, { account: "حساب جديد", addition: 0, deduction: 0, additionPercent: 0, deductionPercent: 0, notes: "" }])}><Plus size={13} /> حساب</button></div>
        <div className="data-grid-scroll"><table className="data-grid charges-grid"><thead><tr><th>الرقم</th><th>الحساب</th><th>الإضافات</th><th>الحسميات</th><th>إضافة %</th><th>حسم %</th><th>ملاحظات</th></tr></thead><tbody>{charges.map((charge, index) => <tr key={index}><td>{index + 1}</td><td><input value={charge.account} onChange={(event) => setCharges((current) => current.map((row, i) => i === index ? { ...row, account: event.target.value } : row))} /></td>{(["addition", "deduction", "additionPercent", "deductionPercent"] as const).map((key) => <td key={key}><input className="numeric" type="number" min="0" value={charge[key]} onChange={(event) => setCharges((current) => current.map((row, i) => i === index ? { ...row, [key]: Number(event.target.value) } : row))} /></td>)}<td><input value={charge.notes} onChange={(event) => setCharges((current) => current.map((row, i) => i === index ? { ...row, notes: event.target.value } : row))} /></td></tr>)}</tbody></table></div>
      </section>

      <section className="invoice-summary">
        <div className="summary-totals"><div style={{ background: settings.amountStyles.total.background, color: settings.amountStyles.total.color }}><span>المجموع</span><b>{fmt(totals.subtotal)}</b></div><div><span>مجموع الحسميات</span><b>{fmt(totals.lineDiscounts + totals.deductions)}</b></div><div><span>مجموع الإضافات</span><b>{fmt(totals.additions)}</b></div><div className="grand-total" style={{ background: settings.amountStyles.net.background, color: settings.amountStyles.net.color }}><span>النهائي</span><b>{fmt(totals.grandTotal)}</b><small>ج.م</small></div></div>
        <div className="line-stats"><div><span>الكمية</span><b>{num(totals.quantity)}</b></div><div><span>خصم أقلام</span><b>{fmt(totals.lineDiscounts)}</b></div><div><span>إضافات أقلام</span><b>{fmt(charges.reduce((sum, row) => sum + row.addition, 0))}</b></div></div>
        <div className="invoice-balance"><span>المدفوع</span><b style={{ background: settings.amountStyles.paid.background, color: settings.amountStyles.paid.color }}>{fmt(effectivePaid)}</b><span>المتبقي</span><strong style={{ background: settings.amountStyles.remaining.background, color: settings.amountStyles.remaining.color }}>{fmt(Math.max(0, totals.grandTotal - effectivePaid))}</strong></div>
      </section>

      <div className="invoice-actions primary-sales-actions">
        <ClassicButton onClick={reset}><FilePlus2 size={15} /> فاتورة جديدة <kbd>F2</kbd></ClassicButton>
        <ClassicButton variant="primary" data-kind="save" onClick={() => void save()} disabled={busy}><Save size={15} /> حفظ الفاتورة <kbd>F9</kbd></ClassicButton>
        <ClassicButton onClick={() => setRegisterOpen(true)}><FileClock size={15} /> سجل المبيعات</ClassicButton>
        <ClassicButton variant="danger" onClick={() => { if (window.confirm("إلغاء جميع بنود الفاتورة الحالية قبل حفظها؟")) reset(); }}><X size={15} /> إلغاء الفاتورة</ClassicButton>
        <ClassicButton data-kind="hold" onClick={() => void save("held")} disabled={busy}><Pause size={15} /> تعليق <kbd>Ctrl+D</kbd></ClassicButton>
        <ClassicButton onClick={() => setHeldOpen(true)}><FileClock size={15} /> الفواتير المعلقة {heldInvoices.length > 0 && <i>{heldInvoices.length}</i>}</ClassicButton>
      </div>

      {mobileOpen && <MobileScannerModal onCode={processScannedCode} onClose={() => setMobileOpen(false)} />}
      {priceOpen && <PriceInquiryModal items={state.items} onClose={() => setPriceOpen(false)} />}
      {customerOpen && <CustomerModal parties={state.parties} initial={party} startAdding={customerAdding} onSaved={(saved) => { void onRefresh().then(() => changeParty(saved.id)); setCustomerOpen(false); }} onClose={() => setCustomerOpen(false)} />}
      {quickItemOpen && <QuickItemEditor items={state.items} onSaved={(item) => { void onRefresh().then(() => insertScannedItem(item)); setQuickItemOpen(false); }} onClose={() => setQuickItemOpen(false)} />}
      {registerOpen && <SalesRegisterModal state={state} onOpen={loadInvoice} onClose={() => setRegisterOpen(false)} />}
      {pendingItem && <Modal title="اختر وحدة البيع" onClose={() => setPendingItem(null)} className="unit-choice-modal"><div className="unit-choice"><h3>{pendingItem.item.name}</h3><p>الرصيد المتاح: <b>{num(pendingItem.item.stock)}</b> — الدستة = {pendingItem.item.piecesPerDozen} قطعة</p><div><button autoFocus onClick={() => selectItem(pendingItem.index, pendingItem.item, "قطعة")}><span>1</span><b>بيع بالقطعة</b><strong>{fmt(itemPrice(pendingItem.item, draft.priceTier))} ج.م</strong><small>Enter للاختيار</small></button><button onClick={() => selectItem(pendingItem.index, pendingItem.item, "دستة")}><span>2</span><b>بيع بالدستة</b><strong>{fmt(pendingItem.item.dozenPrice)} ج.م</strong><small>{pendingItem.item.piecesPerDozen} قطعة — وفّر {fmt(itemPrice(pendingItem.item, draft.priceTier) * pendingItem.item.piecesPerDozen - pendingItem.item.dozenPrice)}</small></button></div></div></Modal>}
      {floatingOpen && <Modal title="الأصناف السريعة — إضافة وتعديل (F3)" onClose={() => setFloatingOpen(false)} wide><div className="floating-items-dialog"><div className="search-box"><Search size={16} /><input autoFocus value={floatingQuery} onChange={(event) => setFloatingQuery(event.target.value)} placeholder="اكتب أي حرف من الاسم أو الباركود..." /></div><div className="floating-items-list">{floatingItems.map((item) => <div key={item.id}><span><b>{item.name}</b><small dir="ltr">{item.code} · {item.barcode}</small></span><span>قطعة <b>{fmt(item.retailPrice)}</b><small>دستة {fmt(item.dozenPrice)}</small></span><span className={item.stock <= item.minStock ? "stock-low" : "stock-ok"}>الرصيد {num(item.stock)}</span><button onClick={() => { const blank = lines.findIndex((line) => !line.itemId); setFloatingOpen(false); requestItem(blank >= 0 ? blank : lines.length, item); }}><Plus size={13} /> إضافة للفاتورة</button><button onClick={() => { setFloatingOpen(false); onOpenItems(item.id); }}><Pencil size={13} /> تعديل</button></div>)}</div></div></Modal>}
      {overpaymentOpen && <Modal title="المبلغ المدفوع أكبر من صافي الفاتورة" onClose={() => setOverpaymentOpen(false)}><div className="overpayment-dialog"><span>المبلغ الزائد / الباقي</span><h2>{fmt(overpaid)} <small>ج.م</small></h2><p>اختر طريقة معالجة الزائد. الخياران المحاسبيان يحفظان مستنداً أو تعديلاً فعلياً على حساب العميل.</p><button onClick={() => void resolveOverpayment("cash")}><BanknoteIcon /><span><b>تسليم الباقي للعميل نقدي</b><small>اعتماد صافي الفاتورة فقط كمدفوع</small></span></button><button disabled={!party || previousBalance <= 0} onClick={() => void resolveOverpayment("previous")}><WalletIcon /><span><b>تنزيل الباقي من الحساب السابق</b><small>سند قبض بالزائد — الرصيد السابق {fmt(previousBalance)}</small></span></button><button disabled={!party} onClick={() => void resolveOverpayment("credit")}><CircleDollarSign size={22} /><span><b>إضافة الباقي كرصيد دائن</b><small>يظهر في كشف حساب العميل تلقائياً</small></span></button></div></Modal>}
      {planOpen && <InstallmentPlanner total={totals.grandTotal} value={planDraft} onChange={setPlanDraft} onClose={() => setPlanOpen(false)} onAccept={() => { setPlan(planDraft); setPlanOpen(false); notify("تم اعتماد جدول الأقساط؛ احفظ الفاتورة لترحيله", "success"); }} onSave={() => void save("posted", planDraft)} busy={busy} />}
      {printOpen && <PrintPreview title="معاينة طباعة الفاتورة" paper={paper} onClose={() => setPrintOpen(false)}><div className="paper-switch no-print"><button className={paper === "a4" ? "active" : ""} onClick={() => setPaper("a4")}>A4</button><button className={paper === "a5" ? "active" : ""} onClick={() => setPaper("a5")}>A5</button><button className={paper === "thermal" ? "active" : ""} onClick={() => setPaper("thermal")}>إيصال 80mm</button></div><InvoiceDocument invoice={{ ...draft, ...totals }} lines={lines} charges={charges} settings={settings} /></PrintPreview>}
      {heldOpen && <Modal title="الفواتير المعلقة — استئناف العمل" onClose={() => setHeldOpen(false)}><div className="modal-note">يتم حفظ البنود والحسميات وبيانات العميل كما هي دون خصم رصيد المخزون.</div>{heldInvoices.length ? <div className="held-list">{heldInvoices.map((invoice) => <button key={invoice.id} onClick={() => loadInvoice(invoice)}><span><b>{invoice.number}</b><small>{invoice.partyName} · {invoice.invoiceDate}</small></span><strong>{fmt(invoice.grandTotal)} ج.م</strong><ArrowLeft size={16} /></button>)}</div> : <p className="empty-modal">لا توجد فواتير معلقة حالياً.</p>}</Modal>}
      {deleteOpen && <Modal title="تأكيد حذف الفاتورة" onClose={() => setDeleteOpen(false)}><div className="confirm-dialog"><Trash2 size={32} /><p>سيتم حذف الفاتورة <b>{draft.number}</b> وعكس حركة الأصناف، مع حفظ نسخة منها وسبب الحذف في سجل المحذوفات والنشاط.</p><Field label="سبب الحذف (إلزامي)"><textarea autoFocus value={deleteReason} onChange={(event) => setDeleteReason(event.target.value)} placeholder="مثال: إدخال مكرر بالخطأ" /></Field><div><ClassicButton variant="danger" disabled={busy || deleteReason.trim().length < 3} onClick={() => void remove()}>حذف آمن وتسجيل السبب</ClassicButton><ClassicButton onClick={() => setDeleteOpen(false)}>تراجع</ClassicButton></div></div></Modal>}
      {paymentOpen && <Modal title="تسجيل دفعة على الفاتورة" onClose={() => setPaymentOpen(false)}><div className="payment-dialog"><Field label="إجمالي الفاتورة"><input value={fmt(totals.grandTotal)} readOnly /></Field><Field label="الدفعة المقدمة / المحصلة"><input autoFocus type="number" min="0" value={quickPaid} onChange={(event) => setQuickPaid(Number(event.target.value))} /></Field><div className="quick-amounts">{[0, .25, .5, 1].map((ratio) => <button key={ratio} onClick={() => setQuickPaid(money(totals.grandTotal * ratio))}>{ratio === 0 ? "بدون دفعة" : ratio === 1 ? "كامل المبلغ" : `${ratio * 100}%`}</button>)}</div><p>المتبقي على الحساب: <b>{fmt(totals.grandTotal - quickPaid)} ج.م</b></p><ClassicButton variant="primary" onClick={() => quickPaid > totals.grandTotal ? setOverpaymentOpen(true) : setPaymentOpen(false)}><Check size={15} /> اعتماد الدفعة</ClassicButton></div></Modal>}
      {welcomeOpen && settings.welcomeMessage && <Modal title="رسالة ترحيب للعميل" onClose={() => setWelcomeOpen(false)}><div className="welcome-customer-message"><Check size={34} /><h3>{settings.welcomeMessage || "شكراً لتعاملكم معنا"}</h3>{settings.discountCode && <p>كود الخصم للعميل: <b>{settings.discountCode}</b></p>}<ClassicButton variant="primary" onClick={() => setWelcomeOpen(false)}>حسناً</ClassicButton></div></Modal>}
      <div ref={pdfRef} className="pdf-render-source"><InvoiceDocument invoice={{ ...draft, ...totals }} lines={lines} charges={charges} settings={settings} /></div>
      {documentsOpen && <Modal title="وثائق ومرفقات الفاتورة" onClose={() => setDocumentsOpen(false)}><div className="attachments-panel"><label className="file-drop"><FileImage size={28} /><b>إرفاق صورة إيصال أو مستند</b><span>PNG / JPG / WEBP — حتى 900KB للملف، بحد أقصى 5 ملفات</span><input type="file" accept="image/*" multiple onChange={(event) => readFiles(event.target.files)} /></label><div className="attachment-list">{files.map((file, index) => <div key={index}><img src={file.dataUrl} alt={file.name} /><span>{file.name}</span><button onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}><Trash2 size={14} /></button></div>)}</div><p className="modal-note">تُحفظ المرفقات مع الفاتورة عند الضغط على حفظ.</p></div></Modal>}
    </div>
  );
}

function InstallmentPlanner({ total, value, onChange, onClose, onAccept, onSave, busy }: { total: number; value: InstallmentPlanInput; onChange: (value: InstallmentPlanInput) => void; onClose: () => void; onAccept: () => void; onSave: () => void; busy: boolean }) {
  const principal = Math.max(0, total - value.downPayment);
  const financed = principal * (1 + value.interestRate / 100);
  const monthly = value.months > 0 ? financed / value.months : 0;
  const schedule = Array.from({ length: Math.max(0, Math.min(60, value.months)) }, (_, index) => {
    const due = new Date(`${value.firstDueDate}T12:00:00`); due.setMonth(due.getMonth() + index);
    return { number: index + 1, date: due.toISOString().slice(0, 10), amount: index === value.months - 1 ? financed - money(monthly) * (value.months - 1) : money(monthly) };
  });
  const update = <K extends keyof InstallmentPlanInput>(key: K, next: InstallmentPlanInput[K]) => onChange({ ...value, [key]: next });
  return <Modal title="حاسبة وجدول البيع بالتقسيط" onClose={onClose} wide><div className="installment-planner"><div className="planner-inputs"><Field label="إجمالي الفاتورة"><input value={`${fmt(total)} ج.م`} readOnly /></Field><Field label="المقدم"><input type="number" min="0" max={total} value={value.downPayment} onChange={(event) => update("downPayment", Math.min(total, Number(event.target.value)))} /></Field><Field label="نسبة الفائدة / المرابحة %"><input type="number" min="0" max="100" value={value.interestRate} onChange={(event) => update("interestRate", Number(event.target.value))} /></Field><Field label="عدد الأقساط"><input type="number" min="1" max="60" value={value.months} onChange={(event) => update("months", Math.max(1, Math.min(60, Number(event.target.value))))} /></Field><Field label="تاريخ أول قسط"><input type="date" value={value.firstDueDate} onChange={(event) => update("firstDueDate", event.target.value)} /></Field><div className="planner-result"><span>المبلغ الممول</span><b>{fmt(principal)}</b><span>إجمالي المرابحة</span><b>{fmt(financed - principal)}</b><span>القسط الشهري</span><strong>{fmt(monthly)} ج.م</strong></div></div><div className="guarantor-fields"><h3><ShieldCheck size={17} /> بيانات الضامن</h3><Field label="اسم الضامن"><input value={value.guarantorName} onChange={(event) => update("guarantorName", event.target.value)} placeholder="الاسم رباعي" /></Field><Field label="الرقم القومي"><input dir="ltr" maxLength={14} value={value.guarantorNationalId} onChange={(event) => update("guarantorNationalId", event.target.value.replace(/\D/g, ""))} placeholder="14 رقم" /></Field><Field label="هاتف الضامن"><input dir="ltr" value={value.guarantorPhone} onChange={(event) => update("guarantorPhone", event.target.value)} placeholder="01xxxxxxxxx" /></Field></div><div className="schedule-preview"><h3>الجدول المعتمد <span>{schedule.length} قسط — الإجمالي {fmt(financed)}</span></h3><div>{schedule.map((row) => <span key={row.number}><small>قسط {row.number}</small><b>{fmt(row.amount)}</b><time>{row.date}</time></span>)}</div></div><div className="modal-actions"><ClassicButton variant="primary" onClick={onSave} disabled={busy || !value.guarantorName.trim()}><Save size={15} /> اعتماد وحفظ الفاتورة</ClassicButton><ClassicButton onClick={onAccept}><Check size={15} /> اعتماد الجدول فقط</ClassicButton><ClassicButton onClick={onClose}>إلغاء</ClassicButton></div>{!value.guarantorName.trim() && <p className="validation-note">اسم الضامن مطلوب لحفظ عقد التقسيط.</p>}</div></Modal>;
}
