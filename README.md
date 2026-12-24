# AL-TAJER PRO | التاجر برو

Commercial store management, installments and POS system for Windows 10/11. The repository contains the **real native WPF/.NET 8 application** and a fully functional RTL web operations preview backed by PostgreSQL/Drizzle. The desktop application is completely offline and uses embedded SQLite; it does not depend on the web application or on a database server.

**Developer and technical support:** م/ وائل الجمال — **01222355769**  
**Version:** 1.0.0

## Native Windows application

Project: `AlTajerPro/AlTajerPro.csproj`

- .NET 8 WPF, strict right-to-left layout, embedded Cairo font and classic high-density ERP colors.
- `Microsoft.Data.Sqlite` + Dapper. Database: `Data/AlTajerPro.db` beside the executable.
- Automatic schema/index creation, WAL journaling, `synchronous=NORMAL`, foreign keys and busy timeout.
- Sales/purchase documents with live item/barcode lookup, unit conversion, price tiers, line and document discounts, additions, stock validation, hold/resume, edit, delete, attachments and invoice navigation.
- A4, A5 and 80 mm FlowDocument printing with native Windows print preview/direct print.
- EAN-13 check digit generation and actual bar rendering; 38×25 mm and 50×25 mm labels containing store, item, barcode, number and price.
- Installment calculator with down payment, markup, 1–60 installments, first due date and guarantor data. Last-installment rounding reconciliation, partial collection, receipt vouchers and official installment receipts.
- Fast POS, item card, stocktake, damaged stock, customers/suppliers and statements, vouchers/expenses, cash/profit/low-stock/installment reports.
- Automatic SQLite backup on exit, manual backup/restore and diagnostics. Documents are stored under `Data/Documents`; backups under `Data/Backups`.
- Offline machine-locked licensing, 15-day trial, lifetime and annual licenses.

### Local native build

Use a Windows x64 machine with the .NET 8 SDK:

```powershell
cd AlTajerPro/Fonts
pwsh ./Get-CairoFont.ps1
cd ../..
dotnet restore ./AlTajerPro/AlTajerPro.csproj --runtime win-x64
dotnet publish ./AlTajerPro/AlTajerPro.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:PublishReadyToRun=true -p:PublishTrimmed=false -o ./artifacts
```

The output is `artifacts/AlTajerPro.exe`, self-contained and ReadyToRun; a separate .NET Desktop Runtime installation is not required. Actual cold-start timing depends on Windows Defender, disk speed and hardware, so the project enables startup optimizations rather than claiming a guaranteed benchmark.

### Automatic Windows build

`.github/workflows/build-windows-exe.yml` runs on pushes to `main` and on `workflow_dispatch`. It uses `windows-latest`, installs .NET `8.0.x`, downloads the official Cairo resource and its SIL OFL license, publishes win-x64 single-file ReadyToRun output, verifies the executable and uploads it as a GitHub Actions artifact. The developer-only key generator is packaged as a separate HTML file, not compiled into the executable.

## Offline activation

The native machine code is SHA-256 over CPU Processor ID, motherboard serial and fixed-disk serial, formatted as 16 uppercase hexadecimal characters in four groups. The web preview clearly labels its code as a **web instance identifier** because browsers cannot read this hardware information.

Shared algorithm in C#, the web preview and the standalone key generator:

1. Normalize the machine code to 16 uppercase hex characters.
2. Marker `L` for lifetime or `Y` for annual.
3. Compute HMAC-SHA256 using secret salt `ALTAJER_PRO_WAEL_2026` over UTF-8 text `{normalizedMachine}|{marker}`.
4. Take the first 20 uppercase hexadecimal characters and format `{marker}-XXXX-XXXX-XXXX-XXXX-XXXX`.

The 15-day native trial is protected using DPAPI CurrentUser values duplicated across SQLite, AppData and HKCU registry. The latest valid seen timestamp detects clock rollback; annual validity starts on the activation date and lasts 365 days.

Standalone developer tool: **`Keygen/AlTajerPro_Keygen.html`**. It uses only HTML and vanilla JavaScript/Web Crypto, works without a server, generates immediately, copies/downloads keys and keeps a local issue history. It must not be distributed to customers.

## Web operations preview

Run with the supplied `DATABASE_URL`:

```bash
npm install
npx drizzle-kit push
npm run build
npm run start
```

The preview uses the same commercial rules and real persisted invoices, lines, stock changes, parties, installment contracts, partial payments, vouchers, attachments and reports. Backup/restore uses a complete JSON document. CSV exports contain a UTF-8 BOM for Arabic Excel compatibility. Browser printing dynamically sets A4, A5, 80 mm or thermal-label page sizes.

The web preview is an honest companion/demonstration path; the requested zero-dependency offline product is the native WPF executable.

## 2026 productivity update

- Fifty authored school, office, haberdashery and toy items are seeded with valid `200…` EAN-13 barcodes, opening stock, purchase/retail/dozen pricing and reorder thresholds. Existing catalogs are preserved and missing defaults are added without overwriting edited items.
- Item cards include dozen price, pieces per dozen and a quick/no-physical-barcode flag. Sales supports piece/dozen selection, in-row conversion, F2 item explorer, live two-price autocomplete and quick-item buttons.
- Four live settings tabs cover store identity/logo, five themes, six embedded Arabic fonts, 12–20 px font sizing, weights, POS amount colors/visibility and five print templates. Web changes preview instantly and persist only after Save; native dynamic resources apply the same settings.
- Overpayment can be returned in cash, posted as a receipt against the previous balance, or added as customer credit. Shortage reports print the complete reorder list.
- Native backups use the configurable backup directory, timestamped `Backup_yyyy-MM-dd_HH-mm-ss.db` names and automatic 30-file retention. Native and web launch experiences run for five seconds before revealing the workspace.

## High-speed invoice and eight-tab customization update

- Invoice commands include 50-state undo, invoice-number lookup, original-invoice returns, reason-required safe deletion with JSON snapshots, activity logs, live time, F10 printing, real Arabic PDF download and WhatsApp details.
- USB global scanning distinguishes fast scanner input from normal form editing. EAN-13 scale barcodes support weight and embedded-price quantities. A temporary QR-paired phone session provides real camera scans through `/scanner/{session}`; unsupported browsers receive an explicit manual fallback.
- F1 price inquiry, F2 new invoice, F3 item explorer, F4 customer search, F7 preview, F8 quick item, F9 save, F10 print and Ctrl+D hold. New invoices autosave as held drafts every 20 seconds without stock posting.
- Eight live settings tabs now provide nine themes, eleven fonts, 70–130% scaling, table colors, five button presets and eight hover effects, Windows 11 menu styling, store identity, full invoice editor with QR/watermark, backgrounds, POS visibility and first-invoice welcome messages.
- The web PDF is generated as a real downloadable document from the Arabic invoice layout. Native WPF also includes draft autosave, core invoice shortcuts, undo snapshots and SQLite safe-delete/activity records.
