"use client";

import { useMemo, useState } from "react";
import { BookOpen, Check, Download, MessageCircle, Plus, Printer, Search, UserRound, UsersRound } from "lucide-react";
import { ClassicButton, Field, Modal, PrintPreview } from "./Ui";
import { downloadCsv, fmt } from "@/lib/erp-utils";
import type { AppState, Party } from "@/lib/types";
import { STORE } from "@/lib/seed-data";

interface Props { state: AppState; onRefresh: () => Promise<void>; notify: (message: string, type?: "success" | "error" | "info") => void }
type PartyDraft = Omit<Party, "id"> & { id?: number };

export default function PartiesWorkspace({ state, onRefresh, notify }: Props) {
  const [type, setType] = useState<"customer" | "supplier">("customer");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<number>(state.parties.find((party) => party.code === "CUS-003")?.id ?? state.parties[0]?.id);
  const [edit, setEdit] = useState<PartyDraft | null>(null);
  const [printOpen, setPrintOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const selected = state.parties.find((party) => party.id === selectedId) ?? state.parties[0];
  const list = state.parties.filter((party) => party.type === type && `${party.name} ${party.code} ${party.phone}`.includes(query));

  const balanceFor = (party: Party) => {
    const sales = state.invoices.filter((invoice) => invoice.partyId === party.id && invoice.kind === "sale" && invoice.status === "posted");
    const purchases = state.invoices.filter((invoice) => invoice.partyId === party.id && invoice.kind === "purchase" && invoice.status === "posted");
    const vouchers = state.vouchers.filter((voucher) => voucher.partyName === party.name);
    return party.openingBalance + sales.reduce((sum, invoice) => sum + invoice.grandTotal - invoice.paid, 0) - purchases.reduce((sum, invoice) => sum + invoice.grandTotal - invoice.paid, 0) - vouchers.filter((voucher) => voucher.type === "receipt").reduce((sum, voucher) => sum + voucher.amount, 0) + vouchers.filter((voucher) => voucher.type === "payment").reduce((sum, voucher) => sum + voucher.amount, 0);
  };

  const statement = useMemo(() => {
    if (!selected) return [];
    const rows: { date: string; ref: string; description: string; debit: number; credit: number }[] = [];
    if (selected.openingBalance !== 0) rows.push({ date: "2026-01-01", ref: "OPEN", description: "رصيد افتتاحي مرحل", debit: Math.max(0, selected.openingBalance), credit: Math.max(0, -selected.openingBalance) });
    state.invoices.filter((invoice) => invoice.partyId === selected.id && invoice.status === "posted").forEach((invoice) => {
      rows.push({ date: invoice.invoiceDate, ref: invoice.number, description: invoice.kind === "sale" ? "فاتورة مبيعات" : "فاتورة مشتريات", debit: invoice.kind === "sale" ? invoice.grandTotal : invoice.paid, credit: invoice.kind === "sale" ? invoice.paid : invoice.grandTotal });
    });
    state.vouchers.filter((voucher) => voucher.partyName === selected.name).forEach((voucher) => rows.push({ date: voucher.voucherDate, ref: voucher.number, description: voucher.type === "receipt" ? "سند قبض" : voucher.type === "payment" ? "سند صرف" : voucher.notes, debit: voucher.type === "payment" ? voucher.amount : 0, credit: voucher.type === "receipt" ? voucher.amount : 0 }));
    let running = 0;
    return rows.sort((a, b) => a.date.localeCompare(b.date)).map((row) => { running += row.debit - row.credit; return { ...row, balance: running }; });
  }, [selected, state.invoices, state.vouchers]);

  const save = async () => {
    if (!edit) return;
    setBusy(true);
    try {
      const response = await fetch("/api/parties", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(edit) });
      const result = await response.json() as { id?: number; error?: string };
      if (!response.ok) throw new Error(result.error);
      await onRefresh(); if (result.id) setSelectedId(result.id); setEdit(null); notify("تم حفظ بيانات الحساب والرصيد الافتتاحي", "success");
    } catch (error) { notify(error instanceof Error ? error.message : "تعذر الحفظ", "error"); }
    finally { setBusy(false); }
  };

  const share = () => {
    if (!selected) return;
    const phone = selected.phone.replace(/\D/g, "").replace(/^0/, "20");
    const text = `كشف حساب من ${STORE.shopName}\nالحساب: ${selected.name}\nالرصيد الحالي: ${fmt(balanceFor(selected))} ج.م\nعدد الحركات: ${statement.length}\nللاستفسار: ${STORE.phone}`;
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  const exportStatement = () => {
    if (!selected) return;
    downloadCsv(`statement-${selected.code}.csv`, ["التاريخ", "المرجع", "البيان", "مدين", "دائن", "الرصيد"], statement.map((row) => [row.date, row.ref, row.description, row.debit, row.credit, row.balance]));
    notify("تم تصدير كشف الحساب بصيغة CSV", "success");
  };

  if (!selected) return null;
  const balance = balanceFor(selected);
  const limitUsage = selected.creditLimit ? Math.min(100, Math.max(0, balance / selected.creditLimit * 100)) : 0;
  return <div className="module-page parties-page">
    <div className="module-heading"><div><span className="module-icon"><UsersRound size={20} /></span><div><h2>العملاء والموردون</h2><p>حسابات تفصيلية، أرصدة افتتاحية وحدود ائتمان ومشاركة مباشرة</p></div></div><ClassicButton variant="primary" onClick={() => setEdit({ code: `${type === "customer" ? "CUS" : "SUP"}-${String(state.parties.filter((party) => party.type === type).length + 1).padStart(3, "0")}`, name: "", type, phone: "", address: "", openingBalance: 0, creditLimit: type === "customer" ? 10000 : 0 })}><Plus size={15} /> حساب جديد</ClassicButton></div>
    <div className="parties-layout"><aside className="party-directory"><div className="sub-tabs"><button className={type === "customer" ? "active" : ""} onClick={() => setType("customer")}>العملاء</button><button className={type === "supplier" ? "active" : ""} onClick={() => setType("supplier")}>الموردون</button></div><div className="search-box"><Search size={14} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="بحث في الحسابات" /></div><div className="party-list">{list.map((party) => <button className={selected.id === party.id ? "active" : ""} key={party.id} onClick={() => setSelectedId(party.id)}><span className="party-avatar"><UserRound size={17} /></span><span><b>{party.name}</b><small>{party.code} · {party.phone || "بدون هاتف"}</small></span><strong className={balanceFor(party) > party.creditLimit && party.creditLimit > 0 ? "over-limit" : ""}>{fmt(balanceFor(party))}</strong></button>)}</div></aside>
      <section className="statement-panel"><div className="account-card"><div><small>{selected.type === "customer" ? "حساب عميل" : "حساب مورد"} · {selected.code}</small><h3>{selected.name}</h3><p>{selected.address} — <span dir="ltr">{selected.phone}</span></p></div><div className="account-balance"><span>الرصيد الحالي</span><b>{fmt(balance)} <small>ج.م</small></b><span>{balance > 0 ? "مدين / مستحق عليه" : balance < 0 ? "دائن / مستحق له" : "حساب مسدد"}</span></div><div className="credit-block"><span>استهلاك حد الائتمان</span><div><i style={{ width: `${limitUsage}%` }} /></div><b>{fmt(selected.creditLimit)} ج.م</b></div></div>
        <div className="statement-actions"><ClassicButton onClick={() => setEdit({ ...selected })}>تعديل البطاقة</ClassicButton><ClassicButton onClick={exportStatement}><Download size={14} /> تصدير CSV</ClassicButton><ClassicButton onClick={() => setPrintOpen(true)}><Printer size={14} /> طباعة كشف حساب</ClassicButton><ClassicButton variant="success" onClick={share} disabled={!selected.phone}><MessageCircle size={14} /> مشاركة واتساب</ClassicButton></div>
        <div className="statement-title"><BookOpen size={16} /><b>كشف حساب تفصيلي</b><span>{statement.length} حركة مرحلة</span></div><div className="data-grid-scroll module-grid"><table className="data-grid"><thead><tr><th>التاريخ</th><th>المرجع</th><th>البيان</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead><tbody>{statement.map((row, index) => <tr key={`${row.ref}-${index}`}><td>{row.date}</td><td dir="ltr">{row.ref}</td><td>{row.description}</td><td className="debit">{row.debit ? fmt(row.debit) : "—"}</td><td className="credit">{row.credit ? fmt(row.credit) : "—"}</td><td><b>{fmt(row.balance)}</b></td></tr>)}<tr className="statement-total"><td colSpan={3}>الإجمالي والرصيد الختامي</td><td>{fmt(statement.reduce((sum, row) => sum + row.debit, 0))}</td><td>{fmt(statement.reduce((sum, row) => sum + row.credit, 0))}</td><td>{fmt(balance)}</td></tr></tbody></table></div>
      </section></div>

    {edit && <Modal title={edit.id ? "تعديل بطاقة حساب" : "إضافة عميل / مورد"} onClose={() => setEdit(null)}><div className="form-grid two"><Field label="كود الحساب"><input dir="ltr" value={edit.code} onChange={(event) => setEdit({ ...edit, code: event.target.value })} /></Field><Field label="نوع الحساب"><select value={edit.type} onChange={(event) => setEdit({ ...edit, type: event.target.value as "customer" | "supplier" })}><option value="customer">عميل</option><option value="supplier">مورد</option></select></Field><Field label="الاسم" className="span-two"><input autoFocus value={edit.name} onChange={(event) => setEdit({ ...edit, name: event.target.value })} /></Field><Field label="رقم الهاتف / واتساب"><input dir="ltr" value={edit.phone} onChange={(event) => setEdit({ ...edit, phone: event.target.value })} /></Field><Field label="حد الائتمان"><input type="number" min="0" value={edit.creditLimit} onChange={(event) => setEdit({ ...edit, creditLimit: Number(event.target.value) })} /></Field><Field label="العنوان" className="span-two"><input value={edit.address} onChange={(event) => setEdit({ ...edit, address: event.target.value })} /></Field><Field label="الرصيد الافتتاحي"><input type="number" value={edit.openingBalance} onChange={(event) => setEdit({ ...edit, openingBalance: Number(event.target.value) })} /></Field><div className="form-hint">الموجب مدين، والسالب دائن. يظهر ضمن كشف الحساب كرصيد مرحل.</div></div><div className="modal-actions"><ClassicButton variant="primary" disabled={busy} onClick={() => void save()}><Check size={14} /> حفظ الحساب</ClassicButton><ClassicButton onClick={() => setEdit(null)}>إلغاء</ClassicButton></div></Modal>}
    {printOpen && <PrintPreview title="طباعة كشف حساب تفصيلي" onClose={() => setPrintOpen(false)}><article className="statement-document"><h1>{STORE.shopName}</h1><h2>كشف حساب تفصيلي</h2><div><b>{selected.name}</b><span>كود الحساب: {selected.code}</span><span>تاريخ الطباعة: {new Date().toLocaleDateString("ar-EG")}</span></div><table><thead><tr><th>التاريخ</th><th>المرجع</th><th>البيان</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead><tbody>{statement.map((row, index) => <tr key={index}><td>{row.date}</td><td>{row.ref}</td><td>{row.description}</td><td>{fmt(row.debit)}</td><td>{fmt(row.credit)}</td><td>{fmt(row.balance)}</td></tr>)}</tbody></table><h3>الرصيد الختامي: {fmt(balance)} جنيه مصري</h3><p>هذا الكشف صادر آلياً من نظام التاجر برو — الدعم الفني {STORE.phone}</p></article></PrintPreview>}
  </div>;
}
