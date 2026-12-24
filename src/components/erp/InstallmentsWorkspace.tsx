"use client";

import { useMemo, useState } from "react";
import { AlarmClock, Banknote, CalendarClock, Check, ChevronDown, ChevronUp, CircleCheck, MessageCircle, Printer, ReceiptText, ShieldCheck, WalletCards } from "lucide-react";
import { ClassicButton, Field, Modal, PrintPreview } from "./Ui";
import { fmt, today } from "@/lib/erp-utils";
import type { AppState, Installment, InstallmentContract } from "@/lib/types";
import { STORE } from "@/lib/seed-data";

interface Props { state: AppState; onRefresh: () => Promise<void>; notify: (message: string, type?: "success" | "error" | "info") => void }
type Filter = "all" | "due" | "late" | "unpaid" | "paid";
interface Receipt { contract: InstallmentContract; installment: Installment; amount: number; receiptNumber: string; remaining: number }

export default function InstallmentsWorkspace({ state, onRefresh, notify }: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  const [expanded, setExpanded] = useState<number | null>(state.contracts[0]?.id ?? null);
  const [paying, setPaying] = useState<{ contract: InstallmentContract; installment: Installment } | null>(null);
  const [amount, setAmount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [contractPrint, setContractPrint] = useState<InstallmentContract | null>(null);
  const allInstallments = state.contracts.flatMap((contract) => contract.installments);
  const remaining = (row: Installment) => Math.max(0, row.amount - row.paidAmount);
  const isLate = (row: Installment) => remaining(row) > 0 && row.dueDate < today();
  const isDue = (row: Installment) => remaining(row) > 0 && row.dueDate === today();
  const matches = (contract: InstallmentContract) => {
    if (filter === "all") return true;
    return contract.installments.some((row) => filter === "late" ? isLate(row) : filter === "due" ? isDue(row) : filter === "paid" ? remaining(row) <= 0 : remaining(row) > 0);
  };
  const filtered = state.contracts.filter(matches);
  const totalRemaining = allInstallments.reduce((sum, row) => sum + remaining(row), 0);
  const lateAmount = allInstallments.filter(isLate).reduce((sum, row) => sum + remaining(row), 0);
  const dueCount = allInstallments.filter(isDue).length;
  const collected = allInstallments.reduce((sum, row) => sum + row.paidAmount, 0) + state.contracts.reduce((sum, contract) => sum + contract.downPayment, 0);

  const openPayment = (contract: InstallmentContract, installment: Installment) => { setPaying({ contract, installment }); setAmount(remaining(installment)); };
  const collect = async () => {
    if (!paying) return;
    setBusy(true);
    try {
      const response = await fetch("/api/installments/pay", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: paying.installment.id, amount }) });
      const result = await response.json() as { paid?: number; remaining?: number; receiptNumber?: string; error?: string };
      if (!response.ok) throw new Error(result.error);
      setReceipt({ ...paying, amount: result.paid ?? amount, remaining: result.remaining ?? 0, receiptNumber: result.receiptNumber ?? "" });
      setPaying(null); await onRefresh(); notify("تم تحصيل الدفعة وإنشاء سند القبض وإيصال القسط", "success");
    } catch (error) { notify(error instanceof Error ? error.message : "تعذر التحصيل", "error"); }
    finally { setBusy(false); }
  };

  const remind = (contract: InstallmentContract) => {
    const party = state.parties.find((row) => row.name === contract.customerName);
    if (!party?.phone) { notify("لا يوجد هاتف مسجل لهذا العميل", "error"); return; }
    const next = contract.installments.find((row) => remaining(row) > 0);
    const text = next ? `عزيزنا ${contract.customerName}، نذكركم باستحقاق القسط رقم ${next.number} بمبلغ ${fmt(remaining(next))} ج.م بتاريخ ${next.dueDate}. ${STORE.shopName} — ${STORE.phone}` : `عزيزنا ${contract.customerName}، تم سداد جميع أقساط العقد. شكراً لتعاملكم مع ${STORE.shopName}.`;
    window.open(`https://wa.me/${party.phone.replace(/\D/g, "").replace(/^0/, "20")}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  return <div className="module-page installments-page">
    <div className="module-heading"><div><span className="module-icon"><WalletCards size={20} /></span><div><h2>نظام البيع بالتقسيط</h2><p>العقود والجداول والتحصيل الجزئي والمتأخرات وإيصالات السداد</p></div></div><div className="heading-metrics"><span>عقود نشطة <b>{state.contracts.filter((contract) => contract.installments.some((row) => remaining(row) > 0)).length}</b></span><span>إجمالي المحصل <b>{fmt(collected)}</b></span></div></div>
    <div className="metric-cards four"><div><span className="metric-icon blue"><Banknote size={20} /></span><span>إجمالي المتبقي<small>على جميع العقود</small></span><b>{fmt(totalRemaining)} <small>ج.م</small></b></div><div className={dueCount ? "attention" : ""}><span className="metric-icon amber"><CalendarClock size={20} /></span><span>مستحق اليوم<small>يحتاج متابعة وتحصيل</small></span><b>{dueCount} <small>قسط</small></b></div><div className={lateAmount ? "danger-card" : ""}><span className="metric-icon red"><AlarmClock size={20} /></span><span>قيمة المتأخرات<small>{allInstallments.filter(isLate).length} قسط متأخر</small></span><b>{fmt(lateAmount)} <small>ج.م</small></b></div><div><span className="metric-icon green"><CircleCheck size={20} /></span><span>نسبة التحصيل<small>من قيمة الجداول والمقدمات</small></span><b>{fmt(collected / Math.max(1, collected + totalRemaining) * 100)}%</b></div></div>
    <div className="filter-bar">{([{ key: "all", label: "كل العقود" }, { key: "due", label: "مستحق اليوم" }, { key: "late", label: "المتأخرات" }, { key: "unpaid", label: "غير المسدد" }, { key: "paid", label: "أقساط مسددة" }] as const).map((row) => <button className={filter === row.key ? "active" : ""} key={row.key} onClick={() => setFilter(row.key)}>{row.label}<span>{row.key === "all" ? state.contracts.length : state.contracts.filter((contract) => contract.installments.some((installment) => row.key === "late" ? isLate(installment) : row.key === "due" ? isDue(installment) : row.key === "paid" ? remaining(installment) <= 0 : remaining(installment) > 0)).length}</span></button>)}</div>
    <div className="contracts-list">{filtered.map((contract) => {
      const paid = contract.installments.reduce((sum, row) => sum + row.paidAmount, 0);
      const scheduled = contract.installments.reduce((sum, row) => sum + row.amount, 0);
      const open = expanded === contract.id;
      return <section className="contract-card" key={contract.id}><div className="contract-header" role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter") setExpanded(open ? null : contract.id); }} onClick={() => setExpanded(open ? null : contract.id)}><span className="contract-number"><b>عقد #{String(contract.id).padStart(4, "0")}</b><small>{contract.invoiceNumber}</small></span><span><b>{contract.customerName}</b><small><ShieldCheck size={12} /> الضامن: {contract.guarantorName}</small></span><span><small>المقدم</small><b>{fmt(contract.downPayment)}</b></span><span><small>الأقساط</small><b>{contract.installments.filter((row) => remaining(row) <= 0).length} / {contract.months}</b></span><span><small>المتبقي</small><b>{fmt(contract.installments.reduce((sum, row) => sum + remaining(row), 0))}</b></span><span className="contract-progress"><i><em style={{ width: `${scheduled ? paid / scheduled * 100 : 0}%` }} /></i><small>{fmt(scheduled ? paid / scheduled * 100 : 0)}%</small></span><span className="contract-actions"><button title="تذكير واتساب" onClick={(event) => { event.stopPropagation(); remind(contract); }}><MessageCircle size={15} /></button><button title="طباعة العقد" onClick={(event) => { event.stopPropagation(); setContractPrint(contract); }}><Printer size={15} /></button>{open ? <ChevronUp size={17} /> : <ChevronDown size={17} />}</span></div>
        {open && <div className="contract-schedule"><div className="guarantor-strip"><ShieldCheck size={14} /><span>الضامن: <b>{contract.guarantorName}</b></span><span>الرقم القومي: <b dir="ltr">{contract.guarantorNationalId}</b></span><span>الهاتف: <b dir="ltr">{contract.guarantorPhone}</b></span><span>المرابحة: <b>{contract.interestRate}%</b></span></div><table className="data-grid"><thead><tr><th>القسط</th><th>تاريخ الاستحقاق</th><th>قيمة القسط</th><th>المسدد</th><th>المتبقي</th><th>الحالة</th><th>آخر تحصيل</th><th>إجراء</th></tr></thead><tbody>{contract.installments.map((installment) => <tr key={installment.id} className={isLate(installment) ? "late-row" : isDue(installment) ? "due-row" : remaining(installment) <= 0 ? "paid-row" : ""}><td>#{installment.number}</td><td>{installment.dueDate}</td><td>{fmt(installment.amount)}</td><td>{fmt(installment.paidAmount)}</td><td><b>{fmt(remaining(installment))}</b></td><td><span className={`status-pill ${remaining(installment) <= 0 ? "paid" : isLate(installment) ? "late" : isDue(installment) ? "due" : installment.paidAmount > 0 ? "partial" : "pending"}`}>{remaining(installment) <= 0 ? "مسدد" : isLate(installment) ? "متأخر" : isDue(installment) ? "مستحق اليوم" : installment.paidAmount > 0 ? "سداد جزئي" : "قادم"}</span></td><td>{installment.paidAt || "—"}</td><td>{remaining(installment) > 0 ? <ClassicButton variant="primary" onClick={() => openPayment(contract, installment)}><ReceiptText size={13} /> تحصيل</ClassicButton> : <span className="paid-check"><Check size={14} /> تم</span>}</td></tr>)}</tbody></table></div>}
      </section>;
    })}{!filtered.length && <div className="empty-state"><CalendarClock size={34} /><strong>لا توجد نتائج ضمن هذا المرشح</strong><p>اختر «كل العقود» لعرض جميع الجداول المسجلة.</p></div>}</div>

    {paying && <Modal title={`تحصيل القسط ${paying.installment.number} — ${paying.contract.customerName}`} onClose={() => setPaying(null)}><div className="payment-dialog"><div className="installment-due-summary"><span>قيمة القسط <b>{fmt(paying.installment.amount)}</b></span><span>مدفوع سابقاً <b>{fmt(paying.installment.paidAmount)}</b></span><span>المتبقي <b>{fmt(remaining(paying.installment))}</b></span></div><Field label="المبلغ المحصل الآن"><input autoFocus type="number" min="0.01" max={remaining(paying.installment)} value={amount} onChange={(event) => setAmount(Math.min(remaining(paying.installment), Number(event.target.value)))} /></Field><div className="quick-amounts"><button onClick={() => setAmount(remaining(paying.installment))}>سداد كامل</button><button onClick={() => setAmount(Math.round(remaining(paying.installment) / 2))}>نصف المتبقي</button><button onClick={() => setAmount(100)}>100 ج.م</button></div><div className="payment-account"><span>حساب التحصيل</span><b>131 — الصندوق الرئيسي</b></div><ClassicButton variant="primary" disabled={busy || amount <= 0} onClick={() => void collect()}><Banknote size={15} /> تحصيل وإصدار إيصال</ClassicButton></div></Modal>}
    {receipt && <PrintPreview title="إيصال سداد قسط" paper="a5" onClose={() => setReceipt(null)}><ReceiptDocument receipt={receipt} /></PrintPreview>}
    {contractPrint && <PrintPreview title="طباعة عقد وجدول التقسيط" onClose={() => setContractPrint(null)}><ContractDocument contract={contractPrint} /></PrintPreview>}
  </div>;
}

function ReceiptDocument({ receipt }: { receipt: Receipt }) {
  return <article className="receipt-document"><header><div><h1>{STORE.shopName}</h1><p>{STORE.address} — {STORE.phone}</p></div><ReceiptText size={38} /></header><h2>إيصال سداد قسط</h2><div className="receipt-number">رقم الإيصال: <b dir="ltr">{receipt.receiptNumber}</b><span>التاريخ: {today()}</span></div><p>استلمنا من السيد/ة: <b>{receipt.contract.customerName}</b></p><p>مبلغ وقدره: <strong>{fmt(receipt.amount)} جنيه مصري</strong></p><p>وذلك عن القسط رقم <b>{receipt.installment.number}</b> من العقد رقم <b>{receipt.contract.id}</b> والفاتورة <b>{receipt.contract.invoiceNumber}</b>.</p><dl><div><dt>قيمة القسط</dt><dd>{fmt(receipt.installment.amount)}</dd></div><div><dt>المتبقي من القسط</dt><dd>{fmt(receipt.remaining)}</dd></div></dl><footer><span>توقيع المستلم<br /><br />........................</span><span>ختم المؤسسة<br /><br />التاجر برو</span></footer><small>تصميم وتنفيذ: {STORE.developer} — الدعم الفني {STORE.phone}</small></article>;
}

function ContractDocument({ contract }: { contract: InstallmentContract }) {
  const total = contract.installments.reduce((sum, row) => sum + row.amount, 0);
  return <article className="contract-document"><h1>{STORE.shopName}</h1><h2>عقد بيع بالتقسيط وجدول استحقاق</h2><section><b>طرف أول البائع:</b> {STORE.shopName}<br /><b>طرف ثانٍ المشتري:</b> {contract.customerName}<br /><b>الضامن:</b> {contract.guarantorName} — رقم قومي {contract.guarantorNationalId} — هاتف {contract.guarantorPhone}</section><p>تم الاتفاق على سداد قيمة الفاتورة {contract.invoiceNumber} وإجماليها {fmt(contract.total)} ج.م، بمقدم {fmt(contract.downPayment)} ج.م، والباقي بنسبة مرابحة {contract.interestRate}% على {contract.months} قسطاً وفق الجدول التالي:</p><table><thead><tr><th>م</th><th>تاريخ الاستحقاق</th><th>قيمة القسط</th><th>المسدد</th><th>المتبقي</th></tr></thead><tbody>{contract.installments.map((row) => <tr key={row.id}><td>{row.number}</td><td>{row.dueDate}</td><td>{fmt(row.amount)}</td><td>{fmt(row.paidAmount)}</td><td>{fmt(row.amount - row.paidAmount)}</td></tr>)}</tbody><tfoot><tr><td colSpan={2}>الإجمالي</td><td>{fmt(total)}</td><td>{fmt(contract.installments.reduce((sum, row) => sum + row.paidAmount, 0))}</td><td>{fmt(contract.installments.reduce((sum, row) => sum + row.amount - row.paidAmount, 0))}</td></tr></tfoot></table><p>يقر الطرف الثاني بالاطلاع على الجدول والالتزام بالسداد في المواعيد المحددة. يحتفظ الطرف الأول بحق متابعة السداد وفق الاتفاق والقوانين المعمول بها.</p><footer>توقيع المشتري: ........................<br />توقيع الضامن: ........................<br />توقيع البائع: ........................</footer></article>;
}
