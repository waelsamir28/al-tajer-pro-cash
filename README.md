# AL-TAJER PRO | التاجر برو

Commercial store management, installments and POS system for Windows 10/11. The repository contains the **real native WPF/.NET 8 application** and a fully functional RTL web operations preview backed by PostgreSQL/Drizzle. The desktop application is completely offline and uses embedded SQLite; it does not depend on the web application or on a database server.

**Developer and technical support:** م/ وائل الجمال — **01222355769**  
**Version:** 1.0.0

## Windows installer (EXE)

**Download / تحميل مباشر:** <https://github.com/waelsamir28/al-tajer-pro-cash/releases/download/v1.0.0/AlTajerPro-Setup-1.0.0.exe>
**All releases / كل الإصدارات:** <https://github.com/waelsamir28/al-tajer-pro-cash/releases>

`AlTajerPro-Setup-1.0.0.exe` is a single Inno Setup installer that contains the whole self-contained WPF application, so no .NET runtime, no database server and no internet connection are required.

- **Embedded database:** SQLite ships inside the executable (`Microsoft.Data.Sqlite` + WAL). The schema, indexes and the 50 seeded demo items are created on first launch, usually in well under a second.
- **Fast install:** LZMA2 solid compression, no welcome page, no component selection, default per-user install (no UAC). "Install for all users" is still offered through the privileges dialog.
- **Fast start:** the splash screen now closes as soon as SQLite is ready instead of waiting a fixed 5 seconds; schema work runs off the UI thread and the executable is ReadyToRun.
- **Startup hardening:** the data folder falls back to `%LocalAppData%\AlTajerPro\Data` when the app is installed in `Program Files`, `quick_check` runs before use, a damaged file is archived and the newest backup is restored automatically, unhandled exceptions are logged to `Data\Logs\error.log` instead of closing the app, and a second launch is blocked with a clear message.
- **Repair shortcut:** Start menu → «إصلاح قاعدة البيانات (Repair)» (or `AlTajerPro.exe --repair`) verifies the database, restores the newest backup when needed and rebuilds missing schema objects.
- **Uninstall keeps data:** the database, backups and documents are never deleted by the uninstaller.
- **SmartScreen:** the installer is not code-signed yet, so the first run may show "More info → Run anyway".

Build the installer locally on Windows with Inno Setup 6:

```powershell
dotnet publish ./AlTajerPro/AlTajerPro.csproj -c Release -r win-x64 --self-contained true `
  -p:PublishSingleFile=true -p:PublishReadyToRun=true -p:EnableCompressionInSingleFile=false -o ./artifacts/AlTajerPro
& "C:\Program Files (x86)\Inno Setup 6\ISCC.exe" .\Installer\AlTajerPro.iss
```

CI (`.github/workflows/build-windows-exe.yml`) builds both the portable `AlTajerPro.exe` and the installer, publishes them as artifacts and attaches them to the `v1.0.0` GitHub release.

## Native Windows application

Project: `AlTajerPro/AlTajerPro.csproj`

- .NET 8 WPF, strict right-to-left layout, embedded Cairo font and classic high-density ERP colors.
- `Microsoft.Data.Sqlite` + Dapper. Database: `Data/AlTajerPro.db` beside a portable executable, or `%LocalAppData%\AlTajerPro\Data` when installed read-only; an existing `Data` folder next to the EXE always takes priority.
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
- Native backups use the configurable backup directory, timestamped `Backup_yyyy-MM-dd_HH-mm-ss.db` names and automatic 30-file retention. The native splash screen closes as soon as SQLite is ready (background initialization), while the web preview keeps its branded five-second intro.

## High-speed invoice and eight-tab customization update

- Invoice commands include 50-state undo, invoice-number lookup, original-invoice returns, reason-required safe deletion with JSON snapshots, activity logs, live time, F10 printing, real Arabic PDF download and WhatsApp details.
- USB global scanning distinguishes fast scanner input from normal form editing. EAN-13 scale barcodes support weight and embedded-price quantities. A temporary QR-paired phone session provides real camera scans through `/scanner/{session}`; unsupported browsers receive an explicit manual fallback.
- F1 price inquiry, F2 new invoice, F3 item explorer, F4 customer search, F7 preview, F8 quick item, F9 save, F10 print and Ctrl+D hold. New invoices autosave as held drafts every 20 seconds without stock posting.
- Eight live settings tabs now provide nine themes, eleven fonts, 70–130% scaling, table colors, five button presets and eight hover effects, Windows 11 menu styling, store identity, full invoice editor with QR/watermark, backgrounds, POS visibility and first-invoice welcome messages.
- The web PDF is generated as a real downloadable document from the Arabic invoice layout. Native WPF also includes draft autosave, core invoice shortcuts, undo snapshots and SQLite safe-delete/activity records.
