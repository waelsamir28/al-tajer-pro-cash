"use client";

import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Banknote, Check, FileMinus2, Plus, Printer, Receipt, Search, Wallet } from "lucide-react";
import { ClassicButton, Field, Modal, PrintPreview } from "./Ui";
import { fmt, today } from "@/lib/erp-utils";
import type { AppState, Voucher } from "@/lib/types";
import { STORE } from "@/lib/seed-data";

interface Props { state: AppState; onRefresh: () => Promise<void>; notify: (message: string, type?: "success" | "error" | "info") => void }
type VoucherDraft = { type: Voucher["type"]; partyName: string; amount: number; account: string; notes: string; voucherDate: string };
const blank = (): VoucherDraft => ({ type: "receipt", partyName: "", amount: 0, account: "131-الصندوق", notes: "", voucherDate: today() });
const typeName = (type: Voucher["type"]) => type === "receipt" ? "سند قبض" : type === "payment" ? "سند صرف" : "مصروف محل";

export default function VouchersWorkspace({ state, onRefresh, notify }: Props) {
  const [draft, setDraft] = useState<VoucherDraft | null>(null);
  const [filter, setFilter] = useState<"all" | Voucher["type"]>("all");
  const [query, setQuery] = useState("");
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [printing, setPrinting] = useState<Voucher | null>(null);
  const list = state.vouchers.filter((voucher) => (filter === "all" || voucher.type === filter) && (!date || voucher.voucherDate === date) && `${voucher.number} ${voucher.partyName} ${voucher.notes}`.includes(query));
  const receipts = state.vouchers.filter((row) => row.type === "receipt").reduce((sum, row) => sum + row.amount, 0);
  const payments = state.vouchers.filter((row) => row.type !== "receipt").reduce((sum, row) => sum + row.amount, 0);

  const save = async () => {
    if (!draft) return;
    if (!draft.partyName.trim()) { notify("اختر الحساب أو اكتب جهة السند", "error"); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/vouchers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft) });
      const result = await response.json() as Voucher & { error?: string };
      if (!response.ok) throw new Error(result.error);
      await onRefresh(); setDraft(null); notify(`تم حفظ ${typeName(result.type)} برقم ${result.number}`, "success");
    } catch (error) { notify(error instanceof Error ? error.message : "تعذر حفظ السند", "error"); }
    finally { setBusy(false); }
  };

  return <div className="module-page vouchers-page">
    <div className="module-heading"><div><span className="module-icon"><Receipt size={20} /></span><div><h2>السندات والمصروفات</h2><p>قبض وصرف نقدي ومصروفات تشغيل مرتبطة بحركة الصندوق</p></div></div><ClassicButton variant="primary" onClick={() => setDraft(blank())}><Plus size={15} /> سند جديد</ClassicButton></div>
    <div className="metric-cards three"><div><span className="metric-icon green"><ArrowDownLeft size={20} /></span><span>إجمالي المقبوضات<small>سندات القبض والتحصيل</small></span><b>{fmt(receipts)} <small>ج.م</small></b></div><div><span className="metric-icon red"><ArrowUpRight size={20} /></span><span>إجمالي المدفوعات<small>صرف ومصروفات محل</small></span><b>{fmt(payments)} <small>ج.م</small></b></div><div><span className="metric-icon blue"><Wallet size={20} /></span><span>صافي حركة السندات<small>قبض ناقص صرف</small></span><b>{fmt(receipts - payments)} <small>ج.م</small></b></div></div>
    <div className="list-toolbar"><div className="search-box"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="رقم السند، الحساب أو البيان..." /></div><select value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)}><option value="all">كل السندات</option><option value="receipt">سندات قبض</option><option value="payment">سندات صرف</option><option value="expense">مصروفات المحل</option></select><input type="date" value={date} onChange={(event) => setDate(event.target.value)} />{date && <button className="text-button" onClick={() => setDate("")}>كل التواريخ</button>}<span className="record-count">{list.length} سند</span></div>
    <div className="data-grid-scroll module-grid"><table className="data-grid"><thead><tr><th>رقم السند</th><th>التاريخ</th><th>النوع</th><th>الحساب / الجهة</th><th>حساب الخزينة</th><th>البيان</th><th>قبض</th><th>صرف</th><th>طباعة</th></tr></thead><tbody>{list.map((voucher) => <tr key={voucher.id}><td dir="ltr"><b>{voucher.number}</b></td><td>{voucher.voucherDate}</td><td><span className={`voucher-type ${voucher.type}`}>{voucher.type === "receipt" ? <ArrowDownLeft size={13} /> : <ArrowUpRight size={13} />}{typeName(voucher.type)}</span></td><td>{voucher.partyName}</td><td>{voucher.account}</td><td>{voucher.notes || "—"}</td><td className="credit">{voucher.type === "receipt" ? fmt(voucher.amount) : "—"}</td><td className="debit">{voucher.type !== "receipt" ? fmt(voucher.amount) : "—"}</td><td><button className="table-print" onClick={() => setPrinting(voucher)}><Printer size={14} /> طباعة</button></td></tr>)}</tbody><tfoot><tr><td colSpan={6}>إجمالي الصفوف المعروضة</td><td>{fmt(list.filter((row) => row.type === "receipt").reduce((sum, row) => sum + row.amount, 0))}</td><td>{fmt(list.filter((row) => row.type !== "receipt").reduce((sum, row) => sum + row.amount, 0))}</td><td></td></tr></tfoot></table></div>
    {draft && <Modal title="إنشاء سند قبض / صرف / مصروف" onClose={() => setDraft(null)}><div className="voucher-form"><div className="voucher-type-picker">{([{ type: "receipt", label: "سند قبض", icon: <ArrowDownLeft size={20} /> }, { type: "payment", label: "سند صرف", icon: <ArrowUpRight size={20} /> }, { type: "expense", label: "مصروف محل", icon: <FileMinus2 size={20} /> }] as const).map((row) => <button key={row.type} className={draft.type === row.type ? "active" : ""} onClick={() => setDraft({ ...draft, type: row.type, account: row.type === "expense" ? "511-مصروفات المحل" : "131-الصندوق" })}>{row.icon}<b>{row.label}</b></button>)}</div><div className="form-grid two"><Field label="الجهة / اسم الحساب" className="span-two"><input list="party-names" value={draft.partyName} onChange={(event) => setDraft({ ...draft, partyName: event.target.value })} placeholder="اختر أو اكتب اسم الجهة" /><datalist id="party-names">{state.parties.map((party) => <option key={party.id} value={party.name} />)}<option value="مصروفات تشغيل" /><option value="المالك" /></datalist></Field><Field label="قيمة السند"><input autoFocus type="number" min="0.01" value={draft.amount || ""} onChange={(event) => setDraft({ ...draft, amount: Number(event.target.value) })} /></Field><Field label="التاريخ"><input type="date" value={draft.voucherDate} onChange={(event) => setDraft({ ...draft, voucherDate: event.target.value })} /></Field><Field label="الحساب" className="span-two"><select value={draft.account} onChange={(event) => setDraft({ ...draft, account: event.target.value })}><option>131-الصندوق</option><option>132-بنك مصر</option><option>133-فودافون كاش</option><option>511-مصروفات المحل</option><option>512-إيجار المحل</option><option>513-كهرباء ومياه</option></select></Field><Field label="البيان" className="span-two"><textarea value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} placeholder="تفاصيل عملية القبض أو الصرف" /></Field></div><div className="modal-actions"><ClassicButton variant="primary" disabled={busy} onClick={() => void save()}><Check size={14} /> حفظ وترحيل السند</ClassicButton><ClassicButton onClick={() => setDraft(null)}>إلغاء</ClassicButton></div></div></Modal>}
    {printing && <PrintPreview title={`طباعة ${typeName(printing.type)}`} paper="a5" onClose={() => setPrinting(null)}><article className="voucher-document"><Banknote size={34} /><h1>{STORE.shopName}</h1><h2>{typeName(printing.type)}</h2><p className="voucher-doc-number">رقم السند: <b>{printing.number}</b> — التاريخ: {printing.voucherDate}</p><div className="voucher-doc-body"><p>{printing.type === "receipt" ? "استلمنا من" : "صرفنا إلى"}: <b>{printing.partyName}</b></p><p>مبلغ وقدره: <strong>{fmt(printing.amount)} جنيه مصري</strong></p><p>وذلك عن: {printing.notes || typeName(printing.type)}</p><p>الحساب: {printing.account}</p></div><footer>المحاسب: ........................<br />المستلم: ........................<br />الاعتماد: ........................</footer><small>التاجر برو — {STORE.developer} — {STORE.phone}</small></article></PrintPreview>}
  </div>;
}
