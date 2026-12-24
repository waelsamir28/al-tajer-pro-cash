"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Check, Flashlight, Keyboard, ScanBarcode, Square, Wifi } from "lucide-react";

interface DetectorResult { rawValue: string }
interface Detector { detect(video: HTMLVideoElement): Promise<DetectorResult[]> }
type DetectorConstructor = new (options: { formats: string[] }) => Detector;

export default function PhoneScanner({ session }: { session: string }) {
  const video = useRef<HTMLVideoElement>(null); const stream = useRef<MediaStream | null>(null); const active = useRef(false); const lastCode = useRef("");
  const [status, setStatus] = useState("جارٍ ربط الهاتف بالفاتورة..."); const [running, setRunning] = useState(false);
  const [code, setCode] = useState(""); const [sent, setSent] = useState<string[]>([]); const [torch, setTorch] = useState(false);
  const send = async (value: string) => {
    const clean = value.trim(); if (!clean) return;
    const response = await fetch(`/api/scanner/${session}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: clean }) });
    if (!response.ok) { setStatus("تعذر إرسال القراءة؛ تحقق من الشبكة"); return; }
    setSent((current) => [clean, ...current.filter((row) => row !== clean)].slice(0, 6)); setStatus(`تم إرسال ${clean} إلى الفاتورة`); setCode("");
    try { const context = new AudioContext(); const oscillator = context.createOscillator(); oscillator.frequency.value = 880; oscillator.connect(context.destination); oscillator.start(); oscillator.stop(context.currentTime + .08); } catch { /* audio feedback is optional */ }
  };
  useEffect(() => {
    void fetch(`/api/scanner/${session}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "pair" }) }).then(() => setStatus("الهاتف متصل — ابدأ الكاميرا أو أدخل الباركود يدوياً"));
    return () => { active.current = false; stream.current?.getTracks().forEach((track) => track.stop()); };
  }, [session]);
  const start = async () => {
    const DetectorClass = (window as unknown as { BarcodeDetector?: DetectorConstructor }).BarcodeDetector;
    if (!DetectorClass) { setStatus("هذا المتصفح لا يدعم BarcodeDetector. استخدم Chrome على Android أو الإدخال اليدوي."); return; }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false });
      if (!video.current) return; video.current.srcObject = stream.current; await video.current.play();
      const detector = new DetectorClass({ formats: ["ean_13", "code_128", "qr_code"] }); active.current = true; setRunning(true); setStatus("وجّه الكاميرا نحو الباركود");
      const loop = async () => {
        if (!active.current || !video.current) return;
        try { const found = await detector.detect(video.current); const value = found[0]?.rawValue; if (value && (value !== lastCode.current || Date.now() % 2000 < 500)) { lastCode.current = value; await send(value); } } catch { /* frame can be unavailable during camera startup */ }
        if (active.current) window.setTimeout(() => void loop(), 420);
      }; void loop();
    } catch { setStatus("تعذر فتح الكاميرا. امنح الإذن واستخدم HTTPS أو الإدخال اليدوي."); }
  };
  const stop = () => { active.current = false; setRunning(false); stream.current?.getTracks().forEach((track) => track.stop()); setStatus("الكاميرا متوقفة — الاتصال بالفاتورة ما زال نشطاً"); };
  const toggleTorch = async () => { const track = stream.current?.getVideoTracks()[0]; const capabilities = track ? (track as unknown as { getCapabilities: () => { torch?: boolean } }).getCapabilities() : {}; if (!capabilities.torch || !track) { setStatus("الفلاش غير مدعوم على هذا الهاتف"); return; } await track.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }); setTorch(!torch); };
  return <main className="phone-scanner" dir="rtl"><header><ScanBarcode size={28} /><div><h1>قارئ التاجر برو</h1><p>هاتفك الآن قارئ باركود لاسلكي للفاتورة</p></div><Wifi size={20} /></header><section className="phone-video"><video ref={video} muted playsInline /><div className="scan-frame" />{!running && <button onClick={() => void start()}><Camera size={24} /> تشغيل الكاميرا</button>}</section><p className="phone-status" aria-live="polite">{status}</p><div className="phone-camera-actions">{running && <button onClick={stop}><Square size={16} /> إيقاف</button>}<button onClick={() => void toggleTorch()}><Flashlight size={16} /> الفلاش</button></div><form onSubmit={(event) => { event.preventDefault(); void send(code); }}><label><Keyboard size={16} /> إدخال يدوي احتياطي</label><div><input autoFocus inputMode="numeric" value={code} onChange={(event) => setCode(event.target.value)} placeholder="الباركود أو كود الصنف" /><button disabled={!code.trim()}><Check size={17} /> إرسال</button></div></form><section className="phone-sent"><h2>آخر القراءات</h2>{sent.map((row) => <span key={row}><Check size={13} /> <b dir="ltr">{row}</b></span>)}{!sent.length && <p>لم تُرسل قراءات بعد.</p>}</section><footer>تصميم وتنفيذ: م/ وائل الجمال — 01222355769</footer></main>;
}
