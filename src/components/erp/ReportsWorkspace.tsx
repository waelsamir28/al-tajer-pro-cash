"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Banknote, BarChart3, CalendarDays, Download, LineChart, PackageSearch, Printer, TrendingUp, WalletCards } from "lucide-react";
import { ClassicButton, PrintPreview } from "./Ui";
import { downloadCsv, fmt, money, today } from "@/lib/erp-utils";
import type { AppState } from "@/lib/types";
import { STORE } from "@/lib/seed-data";

interface Props { state: AppState; notify: (message: string, type?: "success" | "error" | "info") => void; initialReport?: Report }
type Report = "cash" | "profit" | "stock" | "installments";
const monthStart = () => `${today().slice(0, 8)}01`;

export default function ReportsWorkspace({ state, notify, initialReport = "cash" }: Props) {
  const [report, setReport] = useState<Report>(initialReport);
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(today());
  const [printOpen, setPrintOpen] = useState(false);
  const inRange = (date: string) => date >= from && date <= to;
  const sales = state.invoices.filter((invoice) => invoice.kind === "sale" && invoice.status === "posted" && inRange(invoice.invoiceDate));
  const vouchers = state.vouchers.filter((voucher) => inRange(voucher.voucherDate));
  const cashInvoices = sales.filter((invoice) => invoice.paid > 0);
  const cashIn = cashInvoices.reduce((sum, invoice) => sum + invoice.paid, 0) + vouchers.filter((row) => row.type === "receipt").reduce((sum, row) => sum + row.amount, 0);
  const cashOut = vouchers.filter((row) => row.type !== "receipt").reduce((sum, row) => sum + row.amount, 0);
  const grossSales = sales.reduce((sum, invoice) => sum + invoice.grandTotal, 0);
  const costOfSales = sales.reduce((sum, invoice) => sum + invoice.lines.reduce((lineSum, line) => {
    const item = state.items.find((row) => row.id === line.itemId);
    return lineSum + (line.cost || item?.purchasePrice || 0) * line.qty * line.unitFactor;
  }, 0), 0);
  const expenses = vouchers.filter((row) => row.type === "expense").reduce((sum, row) => sum + row.amount, 0);
  const netProfit = grossSales - costOfSales - expenses;
  const lowStock = state.items.filter((item) => item.stock <= item.minStock).sort((a, b) => a.stock / Math.max(1, a.minStock) - b.stock / Math.max(1, b.minStock));
  const due = state.contracts.flatMap((contract) => contract.installments.filter((row) => row.amount > row.paidAmount && row.dueDate <= to).map((row) => ({ contract, row, remaining: row.amount - row.paidAmount }))).sort((a, b) => a.row.dueDate.localeCompare(b.row.dueDate));

  const chart = useMemo(() => {
    const dates = [...new Set(state.invoices.filter((invoice) => invoice.kind === "sale" && invoice.status === "posted").map((invoice) => invoice.invoiceDate))].sort().slice(-7);
    return dates.map((date) => {
      const daySales = state.invoices.filter((invoice) => invoice.kind === "sale" && invoice.status === "posted" && invoice.invoiceDate === date);
      const value = daySales.reduce((sum, invoice) => sum + invoice.grandTotal, 0);
      const cost = daySales.reduce((sum, invoice) => sum + invoice.lines.reduce((s, line) => s + (line.cost || 0) * line.qty * line.unitFactor, 0), 0);
      return { date, value, profit: value - cost };
    });
  }, [state.invoices]);
  const chartMax = Math.max(1, ...chart.map((row) => row.value));

  const exportReport = () => {
    if (report === "cash") downloadCsv("daily-cash.csv", ["التاريخ", "المرجع", "البيان", "قبض", "صرف"], [
      ...cashInvoices.map((invoice) => [invoice.invoiceDate, invoice.number, `تحصيل فاتورة — ${invoice.partyName}`, invoice.paid, 0] as (string | number)[]),
      ...vouchers.map((voucher) => [voucher.voucherDate, voucher.number, `${voucher.partyName} — ${voucher.notes}`, voucher.type === "receipt" ? voucher.amount : 0, voucher.type === "receipt" ? 0 : voucher.amount] as (string | number)[]),
    ]);
    if (report === "profit") downloadCsv("net-profit.csv", ["رقم الفاتورة", "التاريخ", "العميل", "صافي البيع", "التكلفة", "مجمل الربح"], sales.map((invoice) => [invoice.number, invoice.invoiceDate, invoice.partyName, invoice.grandTotal, invoice.lines.reduce((sum, line) => sum + line.cost * line.qty * line.unitFactor, 0), invoice.grandTotal - invoice.lines.reduce((sum, line) => sum + line.cost * line.qty * line.unitFactor, 0)]));
    if (report === "stock") downloadCsv("low-stock.csv", ["الكود", "الصنف", "الرصيد", "حد الطلب", "الكمية المقترحة", "سعر الشراء"], lowStock.map((item) => [item.code, item.name, item.stock, item.minStock, Math.max(item.minStock * 2 - item.stock, item.minStock), item.purchasePrice]));
    if (report === "installments") downloadCsv("installments-due.csv", ["العقد", "العميل", "القسط", "الاستحقاق", "القيمة", "المتبقي"], due.map(({ contract, row, remaining }) => [contract.id, contract.customerName, row.number, row.dueDate, row.amount, remaining]));
    notify("تم إنشاء ملف CSV بترميز عربي وفتح التنزيل", "success");
  };

  const changeReport = (next: Report) => {
    setReport(next);
    if (next === "profit") setFrom(monthStart()); else setFrom(today());
    if (next === "installments") { setFrom(today()); const future = new Date(); future.setDate(future.getDate() + 30); setTo(future.toISOString().slice(0, 10)); } else setTo(today());
  };
  const title = report === "cash" ? "حركة الصندوق اليومية" : report === "profit" ? "تقرير الأرباح الحقيقية" : report === "stock" ? "تقرير النواقص وإعادة الطلب" : "تقرير الأقساط المستحقة";
  return <div className="module-page reports-page">
    <div className="module-heading"><div><span className="module-icon"><BarChart3 size={20} /></span><div><h2>مركز التقارير</h2><p>تقارير محاسبية ومخزنية محسوبة من المستندات المرحلة لحظياً</p></div></div><div className="report-actions"><ClassicButton onClick={exportReport}><Download size={14} /> تصدير CSV</ClassicButton><ClassicButton onClick={() => setPrintOpen(true)}><Printer size={14} /> طباعة التقرير</ClassicButton></div></div>
    <div className="report-tabs">{([{ key: "cash", label: "حركة الصندوق", icon: <Banknote size={17} /> }, { key: "profit", label: "الأرباح الحقيقية", icon: <TrendingUp size={17} /> }, { key: "stock", label: "النواقص", icon: <PackageSearch size={17} /> }, { key: "installments", label: "الأقساط المستحقة", icon: <WalletCards size={17} /> }] as const).map((row) => <button className={report === row.key ? "active" : ""} key={row.key} onClick={() => changeReport(row.key)}>{row.icon}<span>{row.label}</span></button>)}</div>
    <div className="report-filter"><CalendarDays size={16} /><b>الفترة:</b><label>من <input type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} /></label><label>إلى <input type="date" value={to} min={from} onChange={(event) => setTo(event.target.value)} /></label><button onClick={() => { setFrom(today()); setTo(today()); }}>اليوم</button><button onClick={() => { setFrom(monthStart()); setTo(today()); }}>الشهر الحالي</button><span>{title}</span></div>

    {report === "cash" && <><div className="metric-cards three"><div><span className="metric-icon green"><Banknote size={20} /></span><span>إجمالي القبض<small>مبيعات محصلة + سندات قبض</small></span><b>{fmt(cashIn)} <small>ج.م</small></b></div><div><span className="metric-icon red"><Banknote size={20} /></span><span>إجمالي الصرف<small>سندات صرف ومصروفات</small></span><b>{fmt(cashOut)} <small>ج.م</small></b></div><div><span className="metric-icon blue"><LineChart size={20} /></span><span>صافي حركة الفترة<small>القبض ناقص الصرف</small></span><b>{fmt(cashIn - cashOut)} <small>ج.م</small></b></div></div><CashTable state={state} from={from} to={to} /></>}
    {report === "profit" && <><div className="profit-summary"><div><span>صافي المبيعات</span><b>{fmt(grossSales)}</b></div><span>−</span><div><span>تكلفة البضاعة المباعة</span><b>{fmt(costOfSales)}</b></div><span>−</span><div><span>مصروفات الفترة</span><b>{fmt(expenses)}</b></div><span>=</span><div className={netProfit >= 0 ? "net-positive" : "net-negative"}><span>صافي الربح الحقيقي</span><b>{fmt(netProfit)}</b><small>هامش {grossSales ? fmt(netProfit / grossSales * 100) : "0.00"}%</small></div></div><div className="profit-layout"><section className="classic-panel"><div className="panel-caption">اتجاه المبيعات والربح — آخر 7 أيام نشطة</div><div className="profit-chart">{chart.map((row) => <div key={row.date}><span className="chart-value">{fmt(row.value)}</span><div className="chart-bars"><i style={{ height: `${row.value / chartMax * 100}%` }} title={`مبيعات ${fmt(row.value)}`} /><em style={{ height: `${Math.max(0, row.profit) / chartMax * 100}%` }} title={`ربح ${fmt(row.profit)}`} /></div><small>{row.date.slice(5)}</small></div>)}{!chart.length && <p>لا توجد مبيعات مرحلة بعد.</p>}</div><div className="chart-legend"><span><i /> المبيعات</span><span><i /> مجمل الربح</span></div></section><section className="classic-panel"><div className="panel-caption">الربحية حسب الفاتورة</div><div className="data-grid-scroll"><table className="data-grid"><thead><tr><th>الفاتورة</th><th>العميل</th><th>البيع</th><th>التكلفة</th><th>الربح</th><th>الهامش</th></tr></thead><tbody>{sales.map((invoice) => { const cost = invoice.lines.reduce((sum, line) => sum + line.cost * line.qty * line.unitFactor, 0); const profit = invoice.grandTotal - cost; return <tr key={invoice.id}><td>{invoice.number}</td><td>{invoice.partyName}</td><td>{fmt(invoice.grandTotal)}</td><td>{fmt(cost)}</td><td className={profit >= 0 ? "stock-ok" : "stock-low"}>{fmt(profit)}</td><td>{invoice.grandTotal ? fmt(profit / invoice.grandTotal * 100) : 0}%</td></tr>; })}</tbody></table></div></section></div></>}
    {report === "stock" && <><div className="report-callout warning"><AlertTriangle size={20} /><div><b>{lowStock.length} أصناف وصلت إلى حد إعادة الطلب</b><p>الكمية المقترحة ترفع الرصيد إلى ضعف حد الطلب. راجع المورد والصلاحية قبل إنشاء أمر الشراء.</p></div><strong>تكلفة تقديرية: {fmt(lowStock.reduce((sum, item) => sum + Math.max(item.minStock * 2 - item.stock, item.minStock) * item.purchasePrice, 0))} ج.م</strong></div><div className="data-grid-scroll module-grid"><table className="data-grid"><thead><tr><th>الكود</th><th>الصنف</th><th>المجموعة</th><th>الرصيد الحالي</th><th>حد الطلب</th><th>نسبة المخزون</th><th>الكمية المقترحة</th><th>تكلفة الطلب</th><th>الصلاحية</th></tr></thead><tbody>{lowStock.map((item) => { const order = Math.max(item.minStock * 2 - item.stock, item.minStock); return <tr key={item.id} className="low-stock-row"><td>{item.code}</td><td><b>{item.name}</b></td><td>{item.category}</td><td className="stock-low"><b>{item.stock}</b></td><td>{item.minStock}</td><td><div className="stock-meter"><i style={{ width: `${Math.min(100, item.stock / Math.max(1, item.minStock) * 100)}%` }} /></div></td><td><b>{money(order)}</b></td><td>{fmt(order * item.purchasePrice)}</td><td>{item.expiryDate || "بدون"}</td></tr>; })}</tbody></table></div></>}
    {report === "installments" && <><div className="metric-cards three"><div><span className="metric-icon blue"><WalletCards size={20} /></span><span>أقساط مستحقة حتى التاريخ<small>تشمل المتأخرات غير المسددة</small></span><b>{due.length} <small>قسط</small></b></div><div><span className="metric-icon red"><AlertTriangle size={20} /></span><span>إجمالي المطلوب تحصيله<small>بعد خصم الدفعات الجزئية</small></span><b>{fmt(due.reduce((sum, row) => sum + row.remaining, 0))} <small>ج.م</small></b></div><div><span className="metric-icon amber"><CalendarDays size={20} /></span><span>عقود متأثرة<small>عملاء يحتاجون متابعة</small></span><b>{new Set(due.map((row) => row.contract.id)).size} <small>عقد</small></b></div></div><div className="data-grid-scroll module-grid"><table className="data-grid"><thead><tr><th>العقد</th><th>العميل</th><th>الضامن</th><th>القسط</th><th>الاستحقاق</th><th>أيام التأخير</th><th>القيمة</th><th>المسدد</th><th>المتبقي</th></tr></thead><tbody>{due.map(({ contract, row, remaining }) => <tr key={row.id} className={row.dueDate < today() ? "late-row" : "due-row"}><td>#{contract.id} / {contract.invoiceNumber}</td><td><b>{contract.customerName}</b></td><td>{contract.guarantorName}<small dir="ltr">{contract.guarantorPhone}</small></td><td>{row.number} من {contract.months}</td><td>{row.dueDate}</td><td>{row.dueDate < today() ? Math.floor((new Date(`${today()}T00:00:00`).getTime() - new Date(`${row.dueDate}T00:00:00`).getTime()) / 86400000) : 0}</td><td>{fmt(row.amount)}</td><td>{fmt(row.paidAmount)}</td><td><b>{fmt(remaining)}</b></td></tr>)}</tbody></table></div></>}
    {printOpen && <PrintPreview title={`طباعة ${title}`} onClose={() => setPrintOpen(false)}><article className="generic-report-document"><h1>{STORE.shopName}</h1><h2>{title}</h2><p>الفترة من {from} إلى {to} — تاريخ الإصدار {today()}</p>{report === "profit" ? <><h3>صافي المبيعات: {fmt(grossSales)} | التكلفة: {fmt(costOfSales)} | المصروفات: {fmt(expenses)}</h3><h2>صافي الربح الحقيقي: {fmt(netProfit)} ج.م</h2></> : report === "stock" ? <><h3>عدد النواقص: {lowStock.length} أصناف</h3><table className="shortage-print-table"><thead><tr><th>الكود</th><th>الصنف</th><th>الرصيد</th><th>حد الطلب</th><th>الكمية المقترحة</th><th>تكلفة تقديرية</th></tr></thead><tbody>{lowStock.map((item) => <tr key={item.id}><td>{item.code}</td><td>{item.name}</td><td>{item.stock}</td><td>{item.minStock}</td><td>{Math.max(item.minStock * 2 - item.stock, item.minStock)}</td><td>{fmt(Math.max(item.minStock * 2 - item.stock, item.minStock) * item.purchasePrice)}</td></tr>)}</tbody></table></> : report === "installments" ? <h3>إجمالي المتبقي: {fmt(due.reduce((sum, row) => sum + row.remaining, 0))} ج.م</h3> : <h3>القبض: {fmt(cashIn)} — الصرف: {fmt(cashOut)} — الصافي: {fmt(cashIn - cashOut)} ج.م</h3>}<p>التفاصيل مطابقة للسجلات المعروضة في شاشة التقرير. صادر آلياً من AL-TAJER PRO.</p><footer>المحاسب: ........................ &nbsp;&nbsp; المدير: ........................</footer></article></PrintPreview>}
  </div>;
}

function CashTable({ state, from, to }: { state: AppState; from: string; to: string }) {
  const rows = [
    ...state.invoices.filter((invoice) => invoice.kind === "sale" && invoice.status === "posted" && invoice.paid > 0 && invoice.invoiceDate >= from && invoice.invoiceDate <= to).map((invoice) => ({ date: invoice.invoiceDate, ref: invoice.number, account: invoice.cashAccount, description: `تحصيل ${invoice.paymentMethod === "installment" ? "مقدم تقسيط" : "فاتورة مبيعات"} — ${invoice.partyName}`, in: invoice.paid, out: 0 })),
    ...state.vouchers.filter((voucher) => voucher.voucherDate >= from && voucher.voucherDate <= to).map((voucher) => ({ date: voucher.voucherDate, ref: voucher.number, account: voucher.account, description: `${voucher.partyName} — ${voucher.notes}`, in: voucher.type === "receipt" ? voucher.amount : 0, out: voucher.type === "receipt" ? 0 : voucher.amount })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  return <div className="data-grid-scroll module-grid"><table className="data-grid"><thead><tr><th>التاريخ</th><th>المرجع</th><th>الحساب</th><th>البيان</th><th>قبض</th><th>صرف</th><th>الرصيد المتحرك</th></tr></thead><tbody>{rows.map((row, index) => <tr key={`${row.ref}-${index}`}><td>{row.date}</td><td>{row.ref}</td><td>{row.account}</td><td>{row.description}</td><td className="credit">{row.in ? fmt(row.in) : "—"}</td><td className="debit">{row.out ? fmt(row.out) : "—"}</td><td><b>{fmt(rows.slice(0, index + 1).reduce((sum, item) => sum + item.in - item.out, 0))}</b></td></tr>)}</tbody></table>{!rows.length && <div className="empty-state"><Banknote size={30} /><strong>لا توجد حركة في هذه الفترة</strong><p>غيّر الفترة أو سجل فاتورة أو سنداً جديداً.</p></div>}</div>;
}
