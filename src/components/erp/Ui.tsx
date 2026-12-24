"use client";

import type { ReactNode } from "react";
import { X, Printer, LoaderCircle } from "lucide-react";
import { eanBits, fmt } from "@/lib/erp-utils";

export function Modal({ title, children, onClose, wide = false, className = "" }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean; className?: string }) {
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className={`modal-window ${wide ? "modal-wide" : ""} ${className}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-title"><span>{title}</span><button className="icon-plain" onClick={onClose} aria-label="إغلاق"><X size={16} /></button></header>
        <div className="modal-body">{children}</div>
      </section>
    </div>
  );
}

export function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return <label className={`field ${className}`}><span>{label}</span>{children}</label>;
}

export function ClassicButton({ children, onClick, variant = "default", disabled = false, type = "button", title }: { children: ReactNode; onClick?: () => void; variant?: "default" | "primary" | "danger" | "success"; disabled?: boolean; type?: "button" | "submit"; title?: string }) {
  return <button type={type} title={title} className={`classic-button ${variant}`} onClick={onClick} disabled={disabled}>{disabled && <LoaderCircle size={14} className="spin" />}{children}</button>;
}

export function EmptyState({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return <div className="empty-state"><div>{icon}</div><strong>{title}</strong><p>{text}</p></div>;
}

export function BarcodeSvg({ value, height = 48 }: { value: string; height?: number }) {
  const bits = eanBits(value);
  if (!bits) return <div className="invalid-barcode">باركود EAN-13 غير صالح</div>;
  const width = bits.length + 12;
  return (
    <svg className="barcode-svg" viewBox={`0 0 ${width} ${height + 16}`} role="img" aria-label={`باركود ${value}`} preserveAspectRatio="none">
      <rect width={width} height={height + 16} fill="white" />
      {bits.split("").map((bit, index) => bit === "1" ? <rect key={index} x={index + 6} y="1" width="1" height={height} fill="#111" /> : null)}
      <text x={width / 2} y={height + 12} textAnchor="middle" fontSize="8" fontFamily="monospace" fill="#111" direction="ltr">{value}</text>
    </svg>
  );
}

export function BarcodeLabel({ storeName, itemName, barcode, price, size }: { storeName: string; itemName: string; barcode: string; price: number; size: "38x25" | "50x25" }) {
  return (
    <div className={`barcode-label label-${size}`}>
      <strong>{storeName}</strong>
      <span className="label-item-name">{itemName}</span>
      <BarcodeSvg value={barcode} height={size === "38x25" ? 35 : 40} />
      <b>{fmt(price)} ج.م</b>
    </div>
  );
}

export function PrintPreview({ title, children, onClose, onPrint, paper = "a4" }: { title: string; children: ReactNode; onClose: () => void; onPrint?: () => void; paper?: "a4" | "a5" | "thermal" | "label38" | "label50" }) {
  const print = () => {
    document.body.dataset.printPaper = paper;
    document.getElementById("dynamic-print-size")?.remove();
    const style = document.createElement("style");
    style.id = "dynamic-print-size";
    const size = paper === "a5" ? "A5 portrait" : paper === "thermal" ? "80mm 297mm" : paper === "label38" ? "38mm 25mm" : paper === "label50" ? "50mm 25mm" : "A4 portrait";
    style.textContent = `@page { size: ${size}; margin: ${paper.startsWith("label") ? "0" : paper === "thermal" ? "3mm" : "9mm"}; }`;
    document.head.appendChild(style);
    window.print();
  };
  return (
    <Modal title={title} onClose={onClose} wide className="print-modal">
      <div className="print-toolbar"><span>مقاس الورق: {paper === "a4" ? "A4" : paper === "a5" ? "A5" : paper === "thermal" ? "80 مم" : paper === "label38" ? "38×25 مم" : "50×25 مم"}</span><ClassicButton variant="primary" onClick={onPrint ?? print}><Printer size={15} /> طباعة الآن</ClassicButton></div>
      <div id="print-root" className={`print-sheet paper-${paper}`}>{children}</div>
    </Modal>
  );
}
