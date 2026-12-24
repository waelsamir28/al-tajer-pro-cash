"use client";

import { useState } from "react";
import { Check, ImagePlus, Palette, ReceiptText, RotateCcw, Save, Settings2, ShoppingCart, Store, Upload } from "lucide-react";
import { ClassicButton, Field } from "./Ui";
import { defaultSettings, type AmountStyle, type InvoiceTemplate, type ProgramSettings, type ThemeId } from "@/lib/settings";
import { fmt } from "@/lib/erp-utils";

interface Props { value: ProgramSettings; onPreview: (settings: ProgramSettings) => void; onSaved: () => Promise<void>; notify: (message: string, type?: "success" | "error" | "info") => void }
type Tab = "store" | "appearance" | "pos" | "invoice";
const themes: { id: ThemeId; name: string; description: string; colors: string[] }[] = [
  { id: "default", name: "التاجر الافتراضي", description: "Petrol Blue الكلاسيكي", colors: ["#1A6B8A", "#F4F6F8", "#B2EBF2"] },
  { id: "midnight", name: "Midnight Blue", description: "ليلي أزرق منخفض الإجهاد", colors: ["#14213D", "#08111F", "#4B9FFF"] },
  { id: "light", name: "Clean Light", description: "نهاري نقي عالي الوضوح", colors: ["#3973AC", "#FFFFFF", "#DCEEFF"] },
  { id: "emerald", name: "Emerald Dark", description: "زمردي داكن احترافي", colors: ["#107C5A", "#071A15", "#55D6A9"] },
  { id: "slate", name: "Slate Modern", description: "رمادي عصري متزن", colors: ["#526579", "#E8EDF2", "#B8C7D6"] },
];
const fonts = ["Cairo", "Tajawal", "Almarai", "IBM Plex Sans Arabic", "Changa", "Amiri"];
const amountLabels = { total: "الإجمالي", net: "الصافي", paid: "المدفوع", remaining: "المتبقي", previous: "الرصيد السابق" } as const;
const templates: { id: InvoiceTemplate; name: string; description: string }[] = [
  { id: "thermal", name: "حراري 80mm", description: "رول كاشير سريع" }, { id: "a5", name: "مقاس A5", description: "نصف صفحة اقتصادي" },
  { id: "a4", name: "مقاس A4", description: "فاتورة تفصيلية كاملة" }, { id: "modern", name: "قالب مودرن", description: "رأس ملون وبطاقات مبالغ" },
  { id: "classic", name: "قالب كلاسيك", description: "جدول محاسبي تقليدي" },
];

export default function SettingsWorkspace({ value, onPreview, onSaved, notify }: Props) {
  const [tab, setTab] = useState<Tab>("store");
  const [busy, setBusy] = useState(false);
  const update = <K extends keyof ProgramSettings>(key: K, next: ProgramSettings[K]) => onPreview({ ...value, [key]: next });
  const updateAmount = (key: keyof ProgramSettings["amountStyles"], part: keyof AmountStyle, color: string) => onPreview({ ...value, amountStyles: { ...value.amountStyles, [key]: { ...value.amountStyles[key], [part]: color } } });
  const toggleVisibility = (key: keyof ProgramSettings["visibility"]) => onPreview({ ...value, visibility: { ...value.visibility, [key]: !value.visibility[key] } });
  const save = async () => {
    setBusy(true);
    try {
      const response = await fetch("/api/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(value) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error);
      await onSaved(); notify("تم حفظ الإعدادات وتثبيت المظهر والقوالب على البرنامج", "success");
    } catch (error) { notify(error instanceof Error ? error.message : "تعذر حفظ الإعدادات", "error"); }
    finally { setBusy(false); }
  };
  const readLogo = (file?: File) => {
    if (!file) return;
    if (file.size > 600_000) { notify("حجم الشعار يجب ألا يتجاوز 600KB", "error"); return; }
    const reader = new FileReader(); reader.onload = () => update("logoData", String(reader.result)); reader.readAsDataURL(file);
  };

  return <div className="module-page settings-page">
    <div className="module-heading"><div><span className="module-icon"><Settings2 size={20} /></span><div><h2>إعدادات البرنامج</h2><p>التغييرات تظهر لحظياً — استخدم حفظ الإعدادات لتثبيتها</p></div></div><div className="settings-save-actions"><ClassicButton onClick={() => onPreview(structuredClone(defaultSettings))}><RotateCcw size={14} /> استعادة الافتراضي</ClassicButton><ClassicButton variant="primary" disabled={busy} onClick={() => void save()}><Save size={14} /> حفظ الإعدادات</ClassicButton></div></div>
    <div className="settings-tabs">{([{ id: "store", label: "بيانات المحل", icon: <Store size={16} /> }, { id: "appearance", label: "المظهر والخطوط", icon: <Palette size={16} /> }, { id: "pos", label: "تخصيص المبيعات", icon: <ShoppingCart size={16} /> }, { id: "invoice", label: "قوالب الفاتورة", icon: <ReceiptText size={16} /> }] as const).map((row) => <button key={row.id} className={tab === row.id ? "active" : ""} onClick={() => setTab(row.id)}>{row.icon}{row.label}</button>)}</div>

    {tab === "store" && <div className="settings-content store-settings"><section className="classic-panel"><div className="panel-caption">بيانات المنشأة والتسجيل</div><div className="form-grid two padded-form"><Field label="اسم المحل"><input value={value.storeName} onChange={(event) => update("storeName", event.target.value)} /></Field><Field label="الإدارة / اسم المدير"><input value={value.manager} onChange={(event) => update("manager", event.target.value)} /></Field><Field label="رقم التليفون"><input dir="ltr" value={value.phone} onChange={(event) => update("phone", event.target.value)} /></Field><Field label="الرقم الضريبي"><input dir="ltr" value={value.taxNumber} onChange={(event) => update("taxNumber", event.target.value)} /></Field><Field label="رقم السجل التجاري"><input dir="ltr" value={value.commercialRegister} onChange={(event) => update("commercialRegister", event.target.value)} /></Field><Field label="مسار النسخ الاحتياطي في Windows"><input dir="ltr" value={value.backupPath} onChange={(event) => update("backupPath", event.target.value)} /><small>الاحتفاظ التلقائي بآخر 30 نسخة. المعاينة على الويب تنزّل الملف عبر المتصفح.</small></Field><Field label="العنوان بالتفصيل" className="span-two"><textarea value={value.address} onChange={(event) => update("address", event.target.value)} /></Field></div></section><section className="classic-panel logo-settings"><div className="panel-caption">شعار المحل</div><div className="logo-preview">{value.logoData ? <img src={value.logoData} alt="شعار المحل" /> : <span>AT</span>}</div><label className="classic-button primary"><Upload size={15} /> اختيار ورفع الشعار<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => readLogo(event.target.files?.[0])} /></label>{value.logoData && <ClassicButton onClick={() => update("logoData", "")}>إزالة الشعار</ClassicButton>}<p>PNG أو JPG أو WEBP حتى 600KB. يظهر فوراً في الواجهة والفواتير حسب إعداد القالب.</p></section></div>}

    {tab === "appearance" && <div className="settings-content appearance-settings"><section className="settings-section"><h3>الثيمات الجاهزة</h3><div className="theme-grid">{themes.map((theme) => <button className={value.theme === theme.id ? "active" : ""} key={theme.id} onClick={() => update("theme", theme.id)}><span>{theme.colors.map((color) => <i key={color} style={{ background: color }} />)}</span><b>{theme.name}</b><small>{theme.description}</small>{value.theme === theme.id && <Check size={15} />}</button>)}</div></section><div className="appearance-columns"><section className="settings-section"><h3>مكتبة الخطوط العربية</h3><div className="font-library">{fonts.map((font) => <button key={font} className={value.fontFamily === font ? "active" : ""} style={{ fontFamily: font }} onClick={() => update("fontFamily", font)}><span style={{ fontFamily: font }}>{font}</span><small>التاجر برو — ١٢٣٤٥٦٧٨٩٠</small></button>)}</div></section><section className="settings-section"><h3>الحجم والسُمك</h3><div className="font-size-control"><div><span>حجم خط البرنامج</span><b>{value.fontSize}px</b></div><input type="range" min="12" max="20" step="1" value={value.fontSize} onChange={(event) => update("fontSize", Number(event.target.value))} /><div className="range-labels"><span>12px</span><span>16px</span><span>20px</span></div></div><div className="weight-picker">{([{ weight: 300, label: "رفيع Light" }, { weight: 500, label: "متوسط Medium" }, { weight: 700, label: "عريض Bold" }] as const).map((row) => <button className={value.fontWeight === row.weight ? "active" : ""} key={row.weight} style={{ fontWeight: row.weight }} onClick={() => update("fontWeight", row.weight)}>{row.label}</button>)}</div><div className="live-type-preview" style={{ fontFamily: value.fontFamily, fontSize: value.fontSize, fontWeight: value.fontWeight }}><small>معاينة لحظية</small><b>فاتورة مبيعات رقم S-2026-001245</b><span>الإجمالي 1,250.00 ج.م — الرصيد متاح</span></div></section></div></div>}

    {tab === "pos" && <div className="settings-content pos-settings"><section className="settings-section"><h3>ألوان خانات المبالغ</h3><div className="amount-style-grid">{(Object.keys(amountLabels) as (keyof typeof amountLabels)[]).map((key) => <div key={key} style={{ background: value.amountStyles[key].background, color: value.amountStyles[key].color }}><b>{amountLabels[key]}</b><strong>{fmt(key === "previous" ? 850 : key === "remaining" ? 300 : 1250)}</strong><label>الخلفية <input type="color" value={value.amountStyles[key].background} onChange={(event) => updateAmount(key, "background", event.target.value)} /></label><label>النص <input type="color" value={value.amountStyles[key].color} onChange={(event) => updateAmount(key, "color", event.target.value)} /></label></div>)}</div></section><section className="settings-section"><h3>إظهار وإخفاء عناصر شاشة المبيعات</h3><div className="toggle-grid">{([{ key: "previousBalance", label: "الرصيد السابق للعميل", hint: "تحديثه مع اختيار العميل وبعد الفاتورة" }, { key: "quickItems", label: "شبكة الأصناف السريعة", hint: "أزرار الأصناف بدون باركود" }, { key: "tax", label: "الضريبة", hint: "سطر إضافة ضريبة على الفاتورة" }, { key: "discount", label: "الخصم", hint: "عمودا النسبة والقيمة" }, { key: "notes", label: "ملاحظات الفاتورة", hint: "حقل الملاحظات والطباعة" }, { key: "shortcuts", label: "شريط الاختصارات", hint: "مفاتيح F2 وF4 وF5 أسفل البرنامج" }] as const).map((row) => <Toggle key={row.key} checked={value.visibility[row.key]} onChange={() => toggleVisibility(row.key)} label={row.label} hint={row.hint} />)}</div></section></div>}

    {tab === "invoice" && <div className="settings-content invoice-settings"><section className="settings-section"><h3>القالب الافتراضي للطباعة</h3><div className="template-grid">{templates.map((template) => <button className={value.invoiceTemplate === template.id ? "active" : ""} key={template.id} onClick={() => update("invoiceTemplate", template.id)}><ReceiptText size={23} /><b>{template.name}</b><small>{template.description}</small></button>)}</div><div className="invoice-color-controls"><ColorField label="لون رأس الفاتورة" value={value.invoiceHeaderColor} onChange={(color) => update("invoiceHeaderColor", color)} /><ColorField label="لون رأس الجداول" value={value.invoiceTableColor} onChange={(color) => update("invoiceTableColor", color)} /></div><div className="toggle-grid compact">{([{ key: "logo", label: "إظهار الشعار", checked: value.invoiceShowLogo, change: () => update("invoiceShowLogo", !value.invoiceShowLogo) }, { key: "tax", label: "الرقم الضريبي", checked: value.invoiceShowTax, change: () => update("invoiceShowTax", !value.invoiceShowTax) }, { key: "reg", label: "السجل التجاري", checked: value.invoiceShowRegister, change: () => update("invoiceShowRegister", !value.invoiceShowRegister) }, { key: "footer", label: "رسالة التذييل", checked: value.invoiceShowFooter, change: () => update("invoiceShowFooter", !value.invoiceShowFooter) }]).map((row) => <Toggle key={row.key} checked={row.checked} onChange={row.change} label={row.label} />)}</div><Field label="رسالة تذييل الفاتورة"><textarea value={value.footerMessage} onChange={(event) => update("footerMessage", event.target.value)} /></Field></section><section className="invoice-live-preview"><div className="preview-paper" style={{ borderTopColor: value.invoiceHeaderColor }}><header style={{ background: value.invoiceHeaderColor }}>{value.invoiceShowLogo && (value.logoData ? <img src={value.logoData} alt="" /> : <span>AT</span>)}<b>{value.storeName}</b><small>فاتورة مبيعات</small></header><div className="preview-customer">عميل نقدي <span>S-2026-001245</span></div><table><thead style={{ background: value.invoiceTableColor }}><tr><th>الصنف</th><th>الكمية</th><th>السعر</th></tr></thead><tbody><tr><td>كراسة سلك 40 ورقة</td><td>2</td><td>44.00</td></tr><tr><td>قلم جاف أزرق</td><td>3</td><td>21.00</td></tr></tbody></table><strong>النهائي: 65.00 ج.م</strong>{value.invoiceShowFooter && <p>{value.footerMessage}</p>}</div></section></div>}
  </div>;
}

function Toggle({ checked, onChange, label, hint = "" }: { checked: boolean; onChange: () => void; label: string; hint?: string }) {
  return <button className={`settings-toggle ${checked ? "on" : ""}`} role="switch" aria-checked={checked} onClick={onChange}><span className="switch-track"><i /></span><span><b>{label}</b>{hint && <small>{hint}</small>}</span></button>;
}
function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="color-field"><span>{label}</span><input type="color" value={value} onChange={(event) => onChange(event.target.value)} /><code dir="ltr">{value}</code></label>;
}
