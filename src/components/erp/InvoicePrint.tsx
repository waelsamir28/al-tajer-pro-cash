import { useEffect, useState } from "react";
import { BarcodeSvg } from "./Ui";
import { fmt } from "@/lib/erp-utils";
import { STORE } from "@/lib/seed-data";
import type { Invoice, InvoiceCharge, InvoiceLine } from "@/lib/types";
import { defaultSettings, type ProgramSettings } from "@/lib/settings";

export function InvoiceDocument({ invoice, lines, charges, settings = defaultSettings }: { invoice: Partial<Invoice> & { number: string; invoiceDate: string; partyName: string }; lines: InvoiceLine[]; charges: InvoiceCharge[]; settings?: ProgramSettings }) {
  const valid = lines.filter((line) => line.itemId);
  const subtotal = valid.reduce((sum, line) => sum + line.qty * line.unitPrice, 0);
  const discounts = valid.reduce((sum, line) => sum + line.discountValue, 0);
  const additions = charges.reduce((sum, row) => sum + row.addition + subtotal * row.additionPercent / 100, 0);
  const deductions = charges.reduce((sum, row) => sum + row.deduction + subtotal * row.deductionPercent / 100, 0);
  const total = subtotal - discounts + additions - deductions;
  return (
    <article className={`invoice-document template-${settings.invoiceTemplate}`} dir="rtl" style={{ "--invoice-header": settings.invoiceHeaderColor, "--invoice-table": settings.invoiceTableColor, padding: `${settings.invoiceMargin}mm`, fontSize: `${settings.invoiceFontSize}pt` } as React.CSSProperties}>
      <header><div>{settings.invoiceShowLogo && settings.logoVisible && (settings.logoData ? <img className="invoice-logo" src={settings.logoData} alt="شعار المحل" /> : <span className="invoice-logo-fallback">AT</span>)}<h1>{settings.storeName}</h1><p>{[settings.address, settings.branchName, settings.phone && `هاتف ${settings.phone}`, settings.secondaryPhone].filter(Boolean).join(" — ")}</p>{settings.invoiceShowTax && <p>رقم ضريبي: {settings.taxNumber}</p>}{settings.invoiceShowRegister && <p>سجل تجاري: {settings.commercialRegister}</p>}</div><div className="document-brand"><b>AL-TAJER PRO</b><span>{invoice.kind === "purchase" ? "فاتورة مشتريات" : invoice.kind === "sale_return" ? "مرتجع مبيعات" : "فاتورة مبيعات"}</span></div></header>
      <section className="document-meta"><span>رقم: <b>{invoice.number}</b></span><span>التاريخ: <b>{invoice.invoiceDate}</b></span><span>العميل: <b>{invoice.partyName}</b></span><span>طريقة الدفع: <b>{invoice.paymentMethod === "cash" ? "نقدي" : invoice.paymentMethod === "credit" ? "آجل" : invoice.paymentMethod === "installment" ? "تقسيط" : invoice.paymentMethod === "wallet" ? "محفظة إلكترونية" : invoice.paymentMethod === "card" ? "بطاقة بنكية" : invoice.paymentMethod === "check" ? "شيك" : "تحويل بنكي"}</b></span><span>الكاشير: <b>{settings.cashierName}</b></span>{settings.repName && <span>المندوب: <b>{settings.repName}</b></span>}</section>
      <table><thead><tr><th>م</th><th>الصنف</th><th>الكمية</th><th>الوحدة</th><th>السعر</th><th>الخصم</th><th>الصافي</th></tr></thead><tbody>{valid.map((line, index) => <tr key={index}><td>{index + 1}</td><td>{line.itemName}<small>{line.barcode}</small></td><td>{line.qty}</td><td>{line.unit}</td><td>{fmt(line.unitPrice)}</td><td>{fmt(line.discountValue)}</td><td>{fmt(line.net)}</td></tr>)}</tbody></table>
      <footer><div className="document-notes">{settings.visibility.notes && <>ملاحظات: {invoice.notes || "لا يوجد"}<br /></>}{settings.invoiceShowFooter && <>{settings.footerMessage}<br /></>}تصميم وتنفيذ: {STORE.developer}</div><dl><div><dt>المجموع</dt><dd>{fmt(subtotal)}</dd></div><div><dt>الحسميات</dt><dd>{fmt(discounts + deductions)}</dd></div><div><dt>الإضافات</dt><dd>{fmt(additions)}</dd></div><div className="grand"><dt>النهائي</dt><dd>{fmt(total)} {settings.currency}</dd></div></dl></footer>
      {settings.invoiceWatermark && <span className="invoice-print-watermark">{settings.invoiceWatermark}</span>}<div className="document-sign"><span>توقيع المستلم</span><span>توقيع المحاسب</span><BarcodeSvg value="6221001000019" height={28} />{settings.invoiceShowQr && <InvoiceQr value={`${settings.storeName}|${invoice.number}|${invoice.invoiceDate}|${total.toFixed(2)}|${settings.taxNumber}`} />}</div>
    </article>
  );
}

function InvoiceQr({ value }: { value: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => { let active = true; void import("qrcode").then((QR) => QR.toDataURL(value, { width: 90, margin: 0 })).then((url) => { if (active) setSrc(url); }); return () => { active = false; }; }, [value]);
  return src ? <img className="invoice-qr" src={src} alt="رمز الفاتورة الإلكترونية" /> : null;
}
