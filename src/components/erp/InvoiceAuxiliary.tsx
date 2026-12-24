"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, FileClock, Plus, ScanBarcode, Search, Trash2, Wifi, X } from "lucide-react";
import { ClassicButton, Field, Modal } from "./Ui";
import { fmt, generateEan13, nextInvoiceNumber, num, today } from "@/lib/erp-utils";
import type { ActivityEntry, AppState, DeletedInvoiceEntry, Invoice, Item, Party } from "@/lib/types";

export async function exportInvoicePdf(element: HTMLElement, filename: string, paper: "a4" | "a5" | "thermal") {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
  const canvas = await html2canvas(element, { scale: 2, backgroundColor: "#ffffff", useCORS: true, logging: false });
  const width = paper === "thermal" ? 80 : paper === "a5" ? 148 : 210;
  const height = paper === "thermal" ? Math.max(100, width * canvas.height / canvas.width) : paper === "a5" ? 210 : 297;
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: [width, height], compress: true });
  pdf.addImage(canvas.toDataURL("image/jpeg", .94), "JPEG", 0, 0, width, height, undefined, "FAST");
  pdf.save(`${filename}.pdf`);
}

export function MobileScannerModal({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const session = useMemo(() => crypto.randomUUID(), []); const [qr, setQr] = useState(""); const [connected, setConnected] = useState(false); const [paired, setPaired] = useState(false); const [count, setCount] = useState(0);
  const callback = useRef(onCode); callback.current = onCode;
  const url = `${window.location.origin}/scanner/${session}`;
  useEffect(() => {
    void import("qrcode").then((QR) => QR.toDataURL(url, { width: 230, margin: 1, color: { dark: "#103D51", light: "#FFFFFF" } })).then(setQr);
    const timer = window.setInterval(async () => {
      try { const response = await fetch(`/api/scanner/${session}`, { cache: "no-store" }); const data = await response.json() as { paired: boolean; connected: boolean; codes: { code: string }[] }; setPaired(data.paired); setConnected(data.connected); data.codes.forEach((row) => { callback.current(row.code); setCount((current) => current + 1); }); } catch { setConnected(false); }
    }, 1200);
    return () => window.clearInterval(timer);
  }, [session, url]);
  return <Modal title="كاميرا الموبايل — قارئ باركود لاسلكي" onClose={onClose}><div className="mobile-pairing"><div className="pair-qr">{qr ? <img src={qr} alt="QR لاقتران الهاتف" /> : <span>جارٍ إنشاء QR...</span>}</div><div className="pair-info"><ScanBarcode size={30} /><h3>امسح الرمز بكاميرا هاتفك</h3><p>ستفتح صفحة قارئ آمنة مرتبطة بهذه الفاتورة فقط. يمكن للهاتف والكمبيوتر استخدام WiFi أو الشبكة نفسها.</p><div className={`pair-status ${connected ? "online" : ""}`}><Wifi size={15} />{connected ? "الهاتف متصل الآن" : paired ? "تم الاقتران — بانتظار نشاط الهاتف" : "بانتظار اقتران الهاتف"}</div><div className="pair-link" dir="ltr">{url}</div><ClassicButton onClick={() => void navigator.clipboard.writeText(url)}><Copy size={14} /> نسخ رابط الهاتف</ClassicButton><strong>{count} قراءة وصلت للفاتورة</strong><small>تستمر الجلسة أثناء فتح هذه النافذة فقط، ولا تُحفظ صور الكاميرا على الخادم.</small></div></div></Modal>;
}

export function PriceInquiryModal({ items, onClose }: { items: Item[]; onClose: () => void }) {
  const [query, setQuery] = useState(""); const results = items.filter((item) => `${item.name} ${item.barcode} ${item.code}`.toLowerCase().includes(query.toLowerCase())).slice(0, 12);
  return <Modal title="استعلام سعر صنف (F1)" onClose={onClose}><div className="search-box"><Search size={15} /><input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="اسم الصنف أو الباركود..." /></div><div className="price-inquiry-list">{results.map((item) => <div key={item.id}><span><b>{item.name}</b><small>{item.category}</small></span><span>قطعة <b>{fmt(item.retailPrice)}</b></span><span>دستة <b>{fmt(item.dozenPrice)}</b></span><span className={item.stock <= item.minStock ? "stock-low" : "stock-ok"}>{num(item.stock)}</span></div>)}</div></Modal>;
}

export function CustomerModal({ parties, initial, startAdding = false, onSaved, onClose }: { parties: Party[]; initial?: Party; startAdding?: boolean; onSaved: (party: Party) => void; onClose: () => void }) {
  const [query, setQuery] = useState(""); const [adding, setAdding] = useState(startAdding || !initial); const [name, setName] = useState(""); const [phone, setPhone] = useState(""); const [creditLimit, setCreditLimit] = useState(10000); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const filtered = parties.filter((party) => party.type === "customer" && `${party.name} ${party.code} ${party.phone}`.includes(query));
  const add = async () => {
    setBusy(true); setError("");
    try { const code = `CUS-${Date.now().toString().slice(-6)}`; const response = await fetch("/api/parties", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, name, phone, type: "customer", creditLimit, openingBalance: 0, address: "" }) }); const result = await response.json() as Party & { error?: string }; if (!response.ok) throw new Error(result.error); onSaved(result); }
    catch (err) { setError(err instanceof Error ? err.message : "تعذر الحفظ"); } finally { setBusy(false); }
  };
  return <Modal title={adding ? "إضافة عميل دون مغادرة الفاتورة" : "البحث المتقدم عن عميل (F4)"} onClose={onClose}>{adding ? <div className="quick-customer-form"><Field label="اسم العميل"><input autoFocus value={name} onChange={(event) => setName(event.target.value)} /></Field><Field label="الهاتف / واتساب"><input dir="ltr" value={phone} onChange={(event) => setPhone(event.target.value)} /></Field><Field label="حد الائتمان"><input type="number" value={creditLimit} onChange={(event) => setCreditLimit(Number(event.target.value))} /></Field>{error && <p className="form-error">{error}</p>}<div className="modal-actions"><ClassicButton variant="primary" disabled={busy || !name.trim()} onClick={() => void add()}><Check size={14} /> حفظ واختيار العميل</ClassicButton><ClassicButton onClick={() => setAdding(false)}>بحث في العملاء</ClassicButton></div></div> : <><div className="search-box"><Search size={15} /><input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="الاسم أو الكود أو الهاتف" /></div><div className="customer-search-list">{filtered.map((party) => <button key={party.id} onClick={() => onSaved(party)}><span><b>{party.name}</b><small>{party.code} — {party.phone}</small></span><strong>{fmt(party.openingBalance)}</strong></button>)}</div><ClassicButton variant="primary" onClick={() => setAdding(true)}><Plus size={14} /> عميل جديد</ClassicButton></>}</Modal>;
}

export function QuickItemEditor({ items, onSaved, onClose }: { items: Item[]; onSaved: (item: Item) => void; onClose: () => void }) {
  const [name, setName] = useState(""); const [purchasePrice, setPurchase] = useState(0); const [retailPrice, setRetail] = useState(0); const [stock, setStock] = useState(0); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const barcode = useMemo(() => generateEan13(items.map((item) => item.barcode)), [items]);
  const save = async () => {
    setBusy(true); try { const item = { code: `QCK-${Date.now().toString().slice(-7)}`, barcode, name, category: "أصناف سريعة", purchasePrice, retailPrice, wholesalePrice: retailPrice * .9, halfWholesalePrice: retailPrice * .95, dozenPrice: retailPrice * 12 * .92, piecesPerDozen: 12, quickItem: true, stock, minStock: 5, unit: "قطعة", expiryDate: null }; const response = await fetch("/api/items", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(item) }); const result = await response.json() as Item & { error?: string }; if (!response.ok) throw new Error(result.error); onSaved(result); }
    catch (err) { setError(err instanceof Error ? err.message : "تعذر الحفظ"); } finally { setBusy(false); }
  };
  return <Modal title="إضافة صنف سريع (F8)" onClose={onClose}><div className="form-grid two"><Field label="اسم الصنف" className="span-two"><input autoFocus value={name} onChange={(event) => setName(event.target.value)} /></Field><Field label="سعر الشراء"><input type="number" value={purchasePrice} onChange={(event) => setPurchase(Number(event.target.value))} /></Field><Field label="سعر بيع القطعة"><input type="number" value={retailPrice} onChange={(event) => setRetail(Number(event.target.value))} /></Field><Field label="الرصيد الافتتاحي"><input type="number" value={stock} onChange={(event) => setStock(Number(event.target.value))} /></Field><Field label="باركود تلقائي"><input dir="ltr" value={barcode} readOnly /></Field></div>{error && <p className="form-error">{error}</p>}<div className="modal-actions"><ClassicButton variant="primary" disabled={busy || !name.trim() || retailPrice <= 0} onClick={() => void save()}><Plus size={14} /> حفظ وإضافة للفاتورة</ClassicButton></div></Modal>;
}

export function SalesRegisterModal({ state, onOpen, onClose }: { state: AppState; onOpen: (invoice: Invoice) => void; onClose: () => void }) {
  const [tab, setTab] = useState<"invoices" | "activity" | "deleted">("invoices"); const [query, setQuery] = useState("");
  const invoices = state.invoices.filter((invoice) => `${invoice.number} ${invoice.partyName}`.includes(query));
  return <Modal title="سجل المبيعات والنشاط والمحذوفات" onClose={onClose} wide><div className="sub-tabs"><button className={tab === "invoices" ? "active" : ""} onClick={() => setTab("invoices")}>الفواتير</button><button className={tab === "activity" ? "active" : ""} onClick={() => setTab("activity")}>سجل النشاط</button><button className={tab === "deleted" ? "active" : ""} onClick={() => setTab("deleted")}>سجل المحذوفات</button></div>{tab === "invoices" && <><div className="search-box"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="رقم الفاتورة أو العميل" /></div><div className="sales-register-list">{invoices.map((invoice) => <button key={invoice.id} onClick={() => onOpen(invoice)}><span><b>{invoice.number}</b><small>{invoice.invoiceDate} — {invoice.partyName}</small></span><span>{invoice.kind === "sale_return" ? "مرتجع" : invoice.kind === "purchase" ? "شراء" : "بيع"}<small>{invoice.status}</small></span><strong>{fmt(invoice.grandTotal)}</strong></button>)}</div></>}{tab === "activity" && <ActivityRows rows={state.activities} />}{tab === "deleted" && <div className="deleted-log">{state.deletions.map((row) => <div key={row.id}><Trash2 size={16} /><span><b>{row.number}</b><small>{row.deletedBy} — {new Date(row.deletedAt).toLocaleString("ar-EG")}</small></span><p>{row.reason}</p></div>)}</div>}</Modal>;
}
function ActivityRows({ rows }: { rows: ActivityEntry[] }) { return <div className="activity-log-list">{rows.map((row) => <div key={row.id}><FileClock size={15} /><span><b>{row.action} — {row.reference}</b><small>{row.actor} — {new Date(row.createdAt).toLocaleString("ar-EG")}</small></span><p>{row.details}</p></div>)}</div>; }
