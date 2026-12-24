"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Banknote, Barcode, Check, CreditCard, Minus, Pause, Plus, Printer, RotateCcw, ScanBarcode, Search, ShoppingCart, Trash2, UserRound, X } from "lucide-react";
import { ClassicButton, Modal, PrintPreview } from "./Ui";
import { InvoiceDocument } from "./InvoicePrint";
import { calculateTotals, fmt, lineFromItem, money, nextInvoiceNumber, today } from "@/lib/erp-utils";
import type { AppState, Invoice, InvoiceLine, InvoicePayload, Item, PaymentMethod } from "@/lib/types";
import type { ProgramSettings } from "@/lib/settings";

interface Props { state: AppState; onRefresh: () => Promise<void>; notify: (message: string, type?: "success" | "error" | "info") => void; command: { name: string; tick: number }; active: boolean; settings: ProgramSettings }

export default function PosWorkspace({ state, onRefresh, notify, command, active, settings }: Props) {
  const [cart, setCart] = useState<InvoiceLine[]>([]);
  const [query, setQuery] = useState("");
  const [payment, setPayment] = useState<PaymentMethod>("cash");
  const [partyId, setPartyId] = useState<number>(state.parties.find((party) => party.code === "CUS-001")?.id ?? 0);
  const [received, setReceived] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [lastInvoice, setLastInvoice] = useState<Invoice | null>(null);
  const [successOpen, setSuccessOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [pendingItem, setPendingItem] = useState<Item | null>(null);
  const [heldOpen, setHeldOpen] = useState(false);
  const scanner = useRef<HTMLInputElement>(null);
  const totals = useMemo(() => calculateTotals(cart, [{ account: "خصم كاشير", addition: 0, deduction: discount, additionPercent: 0, deductionPercent: 0, notes: "" }]), [cart, discount]);
  const results = query ? state.items.filter((item) => `${item.name} ${item.code} ${item.barcode}`.toLowerCase().includes(query.toLowerCase())).slice(0, 8) : state.items.filter((item) => item.quickItem).slice(0, 8);
  const party = state.parties.find((row) => row.id === partyId);
  const held = state.invoices.filter((invoice) => invoice.kind === "sale" && invoice.status === "held");

  const add = (item: Item, saleUnit: "قطعة" | "دستة" = "قطعة") => {
    if (item.stock <= 0) { notify(`الصنف ${item.name} نفد من المخزون`, "error"); return; }
    setCart((current) => {
      const index = current.findIndex((line) => line.itemId === item.id && line.unit === saleUnit);
      if (index >= 0) return current.map((line, i) => i === index ? { ...line, qty: line.qty + 1, net: money((line.qty + 1) * line.unitPrice - line.discountValue) } : line);
      const line = lineFromItem(item, "retail");
      if (saleUnit === "دستة") { line.unit = "دستة"; line.unitFactor = item.piecesPerDozen; line.unitPrice = item.dozenPrice; line.net = item.dozenPrice; }
      return [...current, line];
    });
    setQuery(""); setPendingItem(null); scanner.current?.focus();
  };
  const toggleCartUnit = (index: number) => setCart((current) => current.map((line, i) => {
    if (i !== index) return line;
    const item = state.items.find((row) => row.id === line.itemId); if (!item) return line;
    const dozen = line.unit !== "دستة"; const unitPrice = dozen ? item.dozenPrice : item.retailPrice;
    return { ...line, unit: dozen ? "دستة" : "قطعة", unitFactor: dozen ? item.piecesPerDozen : 1, unitPrice, net: money(line.qty * unitPrice - line.discountValue) };
  }));
  const setQty = (index: number, qty: number) => setCart((current) => qty <= 0 ? current.filter((_, i) => i !== index) : current.map((line, i) => i === index ? { ...line, qty, net: money(qty * line.unitPrice - line.discountValue) } : line));

  const checkout = async (status: "posted" | "held" = "posted") => {
    if (!cart.length) { notify("امسح باركود صنف لبدء عملية البيع", "error"); scanner.current?.focus(); return; }
    setBusy(true);
    try {
      const payload: InvoicePayload = {
        id: editingId, number: editingId ? state.invoices.find((invoice) => invoice.id === editingId)?.number ?? nextInvoiceNumber("sale", state.invoices.map((invoice) => invoice.number)) : nextInvoiceNumber("sale", state.invoices.map((invoice) => invoice.number)), kind: "sale", partyId, partyName: party?.name ?? "عميل نقدي",
        priceTier: "retail", paymentMethod: payment, status, ...totals, paid: payment === "cash" || payment === "transfer" ? totals.grandTotal : 0,
        notes: "نقطة بيع سريعة — كاشير 1", salesperson: "كاشير 1", cashAccount: payment === "transfer" ? "132-بنك مصر" : "131-الصندوق", warehouse: "المخزن الرئيسي", invoiceDate: today(),
        lines: cart, charges: [{ account: "431-خصم كاشير", addition: 0, deduction: discount, additionPercent: 0, deductionPercent: 0, notes: "" }],
      };
      const response = await fetch("/api/invoices", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json() as { id?: number; error?: string };
      if (!response.ok) throw new Error(result.error);
      await onRefresh();
      if (status === "posted") {
        setLastInvoice({ ...payload, id: result.id!, createdAt: new Date().toISOString() });
        setSuccessOpen(true); setEditingId(undefined);
        setCart([]); setDiscount(0); setReceived(0); notify(`تمت عملية البيع — الإجمالي ${fmt(totals.grandTotal)} ج.م`, "success");
      } else { setCart([]); setEditingId(undefined); notify("تم تعليق طلب الكاشير دون خصم المخزون", "success"); }
    } catch (error) { notify(error instanceof Error ? error.message : "تعذر إتمام البيع", "error"); }
    finally { setBusy(false); }
  };

  useEffect(() => {
    if (!active || !command.tick) return;
    if (command.name === "save" || command.name === "print") void checkout();
    if (command.name === "new") { setCart([]); setEditingId(undefined); setDiscount(0); setReceived(0); }
    if (command.name === "hold") void checkout("held");
    if (command.name === "resume") setHeldOpen(true);
  }, [active, command]);

  useEffect(() => {
    if (!active) return;
    scanner.current?.focus();
    const keys = (event: KeyboardEvent) => {
      if (event.key === "F4") { event.preventDefault(); setCart([]); setReceived(0); }
      if (event.key === "F5") { event.preventDefault(); void checkout(); }
      if (event.key === "Escape") setQuery("");
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [active, cart, payment, totals]);

  const scan = (value: string) => {
    setQuery(value);
    const exact = state.items.find((item) => item.barcode === value.trim() || item.code.toLowerCase() === value.trim().toLowerCase());
    if (exact) add(exact);
  };

  const printThermal = () => {
    document.getElementById("dynamic-print-size")?.remove();
    const style = document.createElement("style"); style.id = "dynamic-print-size";
    style.textContent = "@page { size: 80mm 297mm; margin: 3mm; }"; document.head.appendChild(style); window.print();
  };

  return <div className="pos-workspace">
    <section className="pos-catalog"><div className="pos-top"><div><ScanBarcode size={22} /><span><b>نقطة بيع سريعة</b><small>كاشير 1 · وردية الصباح</small></span></div><span className="pos-online"><i /> جاهز للمسح</span></div><div className="scanner-input"><Barcode size={25} /><input ref={scanner} dir="auto" value={query} onChange={(event) => scan(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && results[0]) add(results[0]); }} placeholder="امسح الباركود أو اكتب اسم الصنف..." /><kbd>F2</kbd></div><div className="pos-items-grid">{results.map((item) => <button key={item.id} onClick={() => setPendingItem(item)} disabled={item.stock <= 0}><span className="pos-item-icon">{item.category === "منظفات" ? "CLN" : item.category === "ألبان" ? "MLK" : item.category === "مشروبات" ? "DRK" : "GRO"}</span><b>{item.name}</b><span><strong>{fmt(item.retailPrice)}</strong><small className={item.stock <= item.minStock ? "stock-low" : ""}>دستة {fmt(item.dozenPrice)} · رصيد {item.stock}</small></span><small dir="ltr">{item.barcode}</small></button>)}</div><div className="pos-hint"><Search size={14} /> النتائج تتحدث لحظياً — Enter لإضافة أول نتيجة — F5 للدفع — F4 لطلب جديد</div></section>
    <aside className="pos-cart"><header><div><ShoppingCart size={18} /><b>الطلب الحالي</b><span>{cart.length} صنف</span></div><button onClick={() => { setCart([]); setEditingId(undefined); setDiscount(0); }}><RotateCcw size={14} /> جديد</button></header><div className="pos-customer"><UserRound size={15} /><select value={partyId} onChange={(event) => setPartyId(Number(event.target.value))}>{state.parties.filter((row) => row.type === "customer").map((row) => <option value={row.id} key={row.id}>{row.name}</option>)}</select></div><div className="pos-cart-lines">{cart.map((line, index) => <div key={`${line.itemId}-${index}`}><span className="cart-line-name"><b>{line.itemName}</b><small>{fmt(line.unitPrice)} × {line.qty}</small><button className="pos-unit-toggle" onClick={() => toggleCartUnit(index)}>{line.unit} ⇄</button></span><div className="qty-stepper"><button onClick={() => setQty(index, line.qty - 1)}><Minus size={13} /></button><input type="number" value={line.qty} onChange={(event) => setQty(index, Number(event.target.value))} /><button onClick={() => setQty(index, line.qty + 1)}><Plus size={13} /></button></div><strong>{fmt(line.net)}</strong><button className="row-delete" onClick={() => setQty(index, 0)}><X size={14} /></button></div>)}{!cart.length && <div className="pos-empty"><ShoppingCart size={35} /><b>السلة فارغة</b><span>امسح أول باركود للبدء</span></div>}</div><div className="pos-discount"><span>خصم على الطلب</span><input type="number" min="0" max={totals.subtotal} value={discount} onChange={(event) => setDiscount(Math.min(totals.subtotal, Number(event.target.value)))} /><small>ج.م</small></div><div className="pos-total" style={{ background: settings.amountStyles.net.background, color: settings.amountStyles.net.color }}><span>الإجمالي المستحق</span><b>{fmt(totals.grandTotal)}</b><small>جنيه مصري</small></div><div className="pos-payment-types"><button className={payment === "cash" ? "active" : ""} onClick={() => setPayment("cash")}><Banknote size={17} /> نقدي</button><button className={payment === "transfer" ? "active" : ""} onClick={() => setPayment("transfer")}><CreditCard size={17} /> شبكة</button><button className={payment === "credit" ? "active" : ""} onClick={() => setPayment("credit")}><UserRound size={17} /> آجل</button></div>{payment === "cash" && <div className="tendered"><label>المبلغ المستلم<input type="number" min="0" value={received || ""} onChange={(event) => setReceived(Number(event.target.value))} /></label><div className="cash-keypad">{[50, 100, 200, 500].map((value) => <button key={value} onClick={() => setReceived(value)}>{value}</button>)}<button onClick={() => setReceived(totals.grandTotal)}>تمام</button></div><p>الباقي للعميل <b>{fmt(Math.max(0, received - totals.grandTotal))}</b></p></div>}<button className="pos-checkout" disabled={busy || !cart.length || (payment === "cash" && received > 0 && received < totals.grandTotal)} onClick={() => void checkout()}><Check size={20} /><span><b>دفع وحفظ</b><small>F5 — ترحيل المخزون والصندوق</small></span><strong>{fmt(totals.grandTotal)}</strong></button><div className="pos-secondary"><button onClick={() => void checkout("held")}><Pause size={14} /> تعليق</button><button onClick={() => setHeldOpen(true)}><RotateCcw size={14} /> استئناف ({held.length})</button><button disabled={!lastInvoice} onClick={() => setSuccessOpen(true)}><Printer size={14} /> آخر إيصال</button></div></aside>
    {lastInvoice && successOpen && <div className="pos-receipt-wrap"><Modal title="تمت عملية البيع بنجاح" onClose={() => setSuccessOpen(false)}><div className="sale-success"><Check size={34} /><h3>تم حفظ الفاتورة {lastInvoice.number}</h3><p>تم خصم الأصناف من المخزون وترحيل قيمة العملية للصندوق.</p><ClassicButton variant="primary" onClick={printThermal}><Printer size={15} /> طباعة إيصال 80mm</ClassicButton><ClassicButton onClick={() => setSuccessOpen(false)}>عملية جديدة</ClassicButton></div><div id="print-root" className="print-sheet paper-thermal pos-hidden-receipt"><InvoiceDocument invoice={lastInvoice} lines={lastInvoice.lines} charges={lastInvoice.charges} settings={settings} /></div></Modal></div>}
    {pendingItem && <Modal title="وحدة البيع — نقطة البيع" onClose={() => setPendingItem(null)}><div className="unit-choice"><h3>{pendingItem.name}</h3><p>الدستة تحتوي {pendingItem.piecesPerDozen} قطعة — الرصيد {pendingItem.stock}</p><div><button autoFocus onClick={() => add(pendingItem, "قطعة")}><b>بيع بالقطعة</b><strong>{fmt(pendingItem.retailPrice)} ج.م</strong></button><button onClick={() => add(pendingItem, "دستة")}><b>بيع بالدستة</b><strong>{fmt(pendingItem.dozenPrice)} ج.م</strong></button></div></div></Modal>}
    {heldOpen && <Modal title="استئناف طلب معلق" onClose={() => setHeldOpen(false)}><div className="held-list">{held.map((invoice) => <button key={invoice.id} onClick={() => { setCart(invoice.lines); setEditingId(invoice.id); setPartyId(invoice.partyId ?? partyId); setDiscount(invoice.deductions); setHeldOpen(false); notify(`تم استئناف ${invoice.number}، احفظ لترحيلها`, "info"); }}><span><b>{invoice.number}</b><small>{invoice.partyName}</small></span><strong>{fmt(invoice.grandTotal)}</strong></button>)}{!held.length && <p>لا توجد طلبات معلقة.</p>}</div></Modal>}
  </div>;
}
