"use client";

import { useEffect, useState } from "react";
import { Activity, Check, Clipboard, CloudDownload, CloudUpload, Code2, Copy, Database, FileCheck2, HardDrive, Headphones, KeyRound, Laptop, MessageCircle, Phone, RefreshCw, ShieldCheck, Smartphone, Wifi } from "lucide-react";
import { ClassicButton, Field, Modal } from "./Ui";
import { deriveMachineCode } from "@/lib/licensing";
import { downloadJson, today } from "@/lib/erp-utils";
import type { AppState } from "@/lib/types";
import { STORE } from "@/lib/seed-data";

interface Props { state: AppState; onRefresh: () => Promise<void>; notify: (message: string, type?: "success" | "error" | "info") => void; activationOnly?: boolean }
interface Diagnostic { database: string; latency: number; records: number; storage: string; time: string }

export default function SupportWorkspace({ state, onRefresh, notify, activationOnly = false }: Props) {
  const [machineCode, setMachineCode] = useState("---- ---- ---- ----");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [diagnostic, setDiagnostic] = useState<Diagnostic | null>(null);
  const [checking, setChecking] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<{ product: string; state: AppState } | null>(null);
  const licensed = state.settings.licenseStatus === "lifetime" || state.settings.licenseStatus === "year";

  useEffect(() => {
    let seed = localStorage.getItem("altajer-web-device");
    if (!seed) { seed = `${globalThis.crypto.randomUUID()}|${navigator.userAgent}`; localStorage.setItem("altajer-web-device", seed); }
    void deriveMachineCode(seed).then(setMachineCode);
  }, []);

  const copy = async (value: string, message = "تم نسخ الكود") => {
    try { await navigator.clipboard.writeText(value); notify(message, "success"); }
    catch { notify("تعذر النسخ التلقائي؛ حدد الكود وانسخه يدوياً", "error"); }
  };
  const activate = async () => {
    setBusy(true);
    try {
      const response = await fetch("/api/activation", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ machineCode, activationKey: key }) });
      const result = await response.json() as { duration?: string; error?: string };
      if (!response.ok) throw new Error(result.error);
      await onRefresh(); setKey(""); notify(result.duration === "lifetime" ? "تم تفعيل النسخة مدى الحياة بنجاح" : "تم تفعيل الاشتراك السنوي بنجاح", "success");
    } catch (error) { notify(error instanceof Error ? error.message : "كود غير صالح", "error"); }
    finally { setBusy(false); }
  };
  const runDiagnostics = async () => {
    setChecking(true); const start = performance.now();
    try {
      const health = await fetch("/api/health", { cache: "no-store" });
      if (!health.ok) throw new Error("health check failed");
      const latest = await fetch("/api/state", { cache: "no-store" });
      const data = await latest.json() as AppState;
      setDiagnostic({ database: "PostgreSQL / متصل", latency: Math.round(performance.now() - start), records: data.items.length + data.invoices.length + data.contracts.length + data.vouchers.length, storage: localStorage.getItem("altajer-web-device") ? "التخزين المحلي متاح" : "غير متاح", time: new Date().toLocaleTimeString("ar-EG") });
      notify("اكتمل فحص النظام وقاعدة البيانات", "success");
    } catch { setDiagnostic({ database: "فشل الاتصال", latency: Math.round(performance.now() - start), records: 0, storage: "غير معروف", time: new Date().toLocaleTimeString("ar-EG") }); notify("فشل فحص الاتصال بالخادم", "error"); }
    finally { setChecking(false); }
  };
  const backup = () => {
    downloadJson(`AlTajerPro-Web-Backup-${today()}.json`, { product: "AL-TAJER PRO", version: STORE.version, createdAt: new Date().toISOString(), state });
    notify("تم إنشاء نسخة احتياطية كاملة وتنزيلها", "success");
  };
  const readBackup = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try { const parsed = JSON.parse(String(reader.result)) as { product: string; state: AppState }; if (parsed.product !== "AL-TAJER PRO" || !parsed.state) throw new Error(); setPendingRestore(parsed); }
      catch { notify("ملف النسخة الاحتياطية غير صالح", "error"); }
    };
    reader.readAsText(file);
  };
  const restore = async () => {
    if (!pendingRestore) return;
    setBusy(true);
    try {
      const response = await fetch("/api/restore", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(pendingRestore) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error);
      await onRefresh(); setPendingRestore(null); notify("تمت استعادة جميع البيانات والجداول بنجاح", "success");
    } catch (error) { notify(error instanceof Error ? error.message : "فشلت الاستعادة", "error"); }
    finally { setBusy(false); }
  };

  return <div className="module-page support-page">
    <div className="module-heading"><div><span className="module-icon"><Headphones size={20} /></span><div><h2>{activationOnly ? "تفعيل التاجر برو" : "الدعم الفني والتفعيل"}</h2><p>ترخيص دون اتصال، نسخ احتياطي وتشخيص مباشر لحالة النظام</p></div></div><span className={`support-license ${licensed ? "licensed" : "trial"}`}><ShieldCheck size={16} />{licensed ? state.settings.licenseStatus === "year" ? "اشتراك سنوي مفعل" : "نسخة مفعلة مدى الحياة" : "النسخة التجريبية — 15 يوم"}</span></div>
    <div className="support-layout">
      <section className="activation-card"><div className="activation-hero"><span><KeyRound size={27} /></span><div><h3>تفعيل البرنامج دون اتصال</h3><p>كود التفعيل مرتبط بكود هذا الجهاز ونوع الرخصة. لا تتم مشاركة أي بيانات تجارية.</p></div></div><Field label="كود الجهاز"><div className="machine-code"><code dir="ltr">{machineCode}</code><button onClick={() => void copy(machineCode, "تم نسخ كود الجهاز")}><Copy size={16} /> نسخ الكود</button></div></Field><div className="machine-note"><Laptop size={15} /><span>هذا معرّف <b>نسخة الويب</b>. تطبيق Windows يستخدم Processor ID + Motherboard + Disk Serial لتوليد كود العتاد الفعلي.</span></div><Field label="كود التفعيل"><input className="activation-input" dir="ltr" value={key} onChange={(event) => setKey(event.target.value.toUpperCase())} placeholder="L-XXXX-XXXX-XXXX-XXXX-XXXX أو Y-..." /></Field><div className="activation-actions"><ClassicButton variant="primary" disabled={busy || key.length < 20} onClick={() => void activate()}><KeyRound size={15} /> تفعيل البرنامج الآن</ClassicButton><ClassicButton variant="success" onClick={() => window.open(`https://wa.me/201222355769?text=${encodeURIComponent(`طلب تفعيل AL-TAJER PRO\nكود الجهاز: ${machineCode}\nنوع الرخصة المطلوبة: `)}`, "_blank", "noopener,noreferrer")}><MessageCircle size={15} /> إرسال الكود واتساب</ClassicButton></div><div className="license-types"><span><ShieldCheck size={16} /><b>تفعيل دائم</b><small>Lifetime License — بادئة L</small></span><span><RefreshCw size={16} /><b>اشتراك سنوي</b><small>365 يوم — بادئة Y</small></span></div></section>
      {!activationOnly && <div className="support-side"><section className="developer-card"><span className="developer-mark">وج</span><small>تصميم وتنفيذ</small><h3>م/ وائل الجمال</h3><p>حلول أنظمة إدارة المتاجر ونقاط البيع</p><a href="tel:01222355769"><Phone size={18} /><span><small>الدعم الفني المباشر</small><b dir="ltr">01222355769</b></span></a><a className="whatsapp" href="https://wa.me/201222355769" target="_blank" rel="noreferrer"><MessageCircle size={18} /><span><small>تواصل سريع</small><b>واتساب الدعم الفني</b></span></a></section><section className="classic-panel diagnostics-panel"><div className="panel-caption"><Activity size={14} /> تشخيص النظام</div><dl><div><dt><Database size={14} /> قاعدة البيانات</dt><dd>{diagnostic?.database ?? "لم يتم الفحص"}</dd></div><div><dt><Wifi size={14} /> زمن الاستجابة</dt><dd>{diagnostic ? `${diagnostic.latency} ms` : "—"}</dd></div><div><dt><FileCheck2 size={14} /> السجلات المقروءة</dt><dd>{diagnostic?.records ?? "—"}</dd></div><div><dt><HardDrive size={14} /> التخزين المحلي</dt><dd>{diagnostic?.storage ?? "—"}</dd></div></dl><ClassicButton disabled={checking} onClick={() => void runDiagnostics()}><Activity size={14} /> {checking ? "جارٍ الفحص..." : "تشغيل الفحص الآن"}</ClassicButton></section></div>}
    </div>
    {!activationOnly && <><section className="backup-section"><div><span className="metric-icon blue"><Database size={22} /></span><div><h3>النسخ الاحتياطي والاستعادة</h3><p>ملف JSON كامل للأصناف والفواتير والبنود والعقود والأقساط والسندات والمرفقات والإعدادات.</p></div></div><div><ClassicButton variant="primary" onClick={backup}><CloudDownload size={16} /> تنزيل نسخة احتياطية</ClassicButton><label className="classic-button"><CloudUpload size={16} /> استعادة نسخة<input type="file" accept="application/json" onChange={(event) => readBackup(event.target.files?.[0])} /></label></div><small>تطبيق Windows يحفظ نسخة SQLite تلقائياً عند الخروج داخل Data/Backups، مع أدوات استعادة AlTajerPro.db.</small></section><section className="system-info-grid"><div><Code2 size={18} /><span>إصدار البرنامج<b>AL-TAJER PRO {STORE.version}</b></span></div><div><Database size={18} /><span>قاعدة تطبيق Windows<b dir="ltr">Data/AlTajerPro.db — WAL</b></span></div><div><Smartphone size={18} /><span>الدعم والتفعيل<b dir="ltr">wa.me/201222355769</b></span></div><div><Clipboard size={18} /><span>السنة المالية الحالية<b>{STORE.fiscalYear}</b></span></div></section></>}
    {pendingRestore && <Modal title="تأكيد استعادة النسخة الاحتياطية" onClose={() => setPendingRestore(null)}><div className="confirm-dialog"><CloudUpload size={34} /><p>سيتم استبدال البيانات الحالية بمحتوى النسخة: <b>{pendingRestore.state.items.length} صنف، {pendingRestore.state.invoices.length} فاتورة، {pendingRestore.state.contracts.length} عقد تقسيط</b>. نزّل نسخة حالية قبل المتابعة إن احتجتها.</p><div><ClassicButton variant="danger" disabled={busy} onClick={() => void restore()}>استبدال واستعادة الآن</ClassicButton><ClassicButton onClick={() => setPendingRestore(null)}>إلغاء</ClassicButton></div></div></Modal>}
  </div>;
}
