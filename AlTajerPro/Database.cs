using Dapper;
using Microsoft.Data.Sqlite;
using System.Data;
using System.IO;

namespace AlTajerPro;

public static class Database
{
    public static string DataFolder { get; } = ResolveDataFolder();
    public static string DatabasePath { get; } = Path.Combine(DataFolder, "AlTajerPro.db");

    // Data location strategy:
    // 1) An existing "Data" folder next to the EXE always wins (portable mode, backward compatible).
    // 2) When installed under Program Files / Windows, the database lives in
    //    %LocalAppData%\AlTajerPro\Data so the app works without administrator rights.
    // 3) Otherwise (dev run, USB, Desktop) the database stays next to the EXE.
    private static string ResolveDataFolder()
    {
        var besideExe = Path.Combine(AppContext.BaseDirectory, "Data");
        if (Directory.Exists(besideExe)) return besideExe;
        var baseDir = AppContext.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
        var installed = IsUnder(baseDir, Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles))
            || IsUnder(baseDir, Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86))
            || IsUnder(baseDir, Environment.GetFolderPath(Environment.SpecialFolder.Windows));
        if (!installed) return besideExe;
        var local = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "AlTajerPro", "Data");
        MigrateLegacyDatabase(besideExe, local);
        return local;
    }

    private static bool IsUnder(string path, string parent)
    {
        if (string.IsNullOrWhiteSpace(parent)) return false;
        var p = path.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar) + Path.DirectorySeparatorChar;
        var par = parent.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar) + Path.DirectorySeparatorChar;
        return p.StartsWith(par, StringComparison.OrdinalIgnoreCase);
    }

    private static void MigrateLegacyDatabase(string legacyFolder, string targetFolder)
    {
        try
        {
            var legacyDb = Path.Combine(legacyFolder, "AlTajerPro.db");
            var targetDb = Path.Combine(targetFolder, "AlTajerPro.db");
            if (!File.Exists(legacyDb) || File.Exists(targetDb)) return;
            Directory.CreateDirectory(targetFolder);
            File.Copy(legacyDb, targetDb, false);
            foreach (var suffix in new[] { "-wal", "-shm" })
            {
                var src = legacyDb + suffix;
                if (File.Exists(src)) File.Copy(src, targetDb + suffix, false);
            }
        }
        catch { /* best-effort migration; a fresh database is created otherwise */ }
    }

    // If the SQLite file is damaged, keep a copy of it, restore the newest backup when
    // available and let Initialize() rebuild the schema on a clean file.
    private static void RecoverIfCorrupt()
    {
        if (!File.Exists(DatabasePath)) return;
        if (IsHealthy()) return;
        QuarantineAndRestore(out _);
    }

    private static bool IsHealthy()
    {
        try
        {
            using var db = Open();
            var result = db.ExecuteScalar<string>("PRAGMA quick_check;");
            return string.Equals(result?.Trim(), "ok", StringComparison.OrdinalIgnoreCase);
        }
        catch { return false; }
    }

    // Archives the damaged file beside the database and restores the newest backup if one exists.
    private static bool QuarantineAndRestore(out string? restoredFrom)
    {
        restoredFrom = null;
        try
        {
            SqliteConnection.ClearAllPools();
            var stamp = DateTime.Now.ToString("yyyyMMdd-HHmmss");
            if (File.Exists(DatabasePath))
                File.Move(DatabasePath, Path.Combine(DataFolder, $"AlTajerPro.corrupt-{stamp}.db"), true);
            foreach (var suffix in new[] { "-wal", "-shm" })
            {
                var sidecar = DatabasePath + suffix;
                if (File.Exists(sidecar)) File.Delete(sidecar);
            }
            var backupFolder = Path.Combine(DataFolder, "Backups");
            var latest = Directory.Exists(backupFolder)
                ? new DirectoryInfo(backupFolder).GetFiles("Backup_*.db").OrderByDescending(f => f.CreationTimeUtc).FirstOrDefault()
                : null;
            if (latest is null) return false;
            File.Copy(latest.FullName, DatabasePath, true);
            restoredFrom = latest.FullName;
            return true;
        }
        catch { return false; }
    }

    // Manual repair (AlTajerPro.exe --repair) used by the Start-menu repair shortcut:
    // verifies the file, restores the newest backup when needed and rebuilds the schema.
    public static string Repair()
    {
        var report = new List<string>();
        Directory.CreateDirectory(DataFolder);
        Directory.CreateDirectory(Path.Combine(DataFolder, "Backups"));
        Directory.CreateDirectory(Path.Combine(DataFolder, "Logs"));
        report.Add($"مجلد البيانات: {DataFolder}");
        if (!File.Exists(DatabasePath)) report.Add("لا توجد قاعدة بيانات سابقة — سيتم إنشاء قاعدة جديدة سليمة.");
        else if (IsHealthy()) report.Add("قاعدة البيانات الحالية سليمة (quick_check = ok).");
        else
        {
            report.Add("تم اكتشاف تلف في قاعدة البيانات — جارٍ الاحتفاظ بنسخة من الملف التالف ومحاولة الاستعادة.");
            report.Add(QuarantineAndRestore(out var restored)
                ? $"تمت استعادة أحدث نسخة احتياطية: {restored}"
                : "لا توجد نسخة احتياطية صالحة — سيتم إنشاء قاعدة بيانات جديدة (الملف التالف محفوظ بجانبها).");
        }
        Initialize();
        report.Add(IsHealthy() ? "الفحص النهائي: قاعدة البيانات تعمل بشكل سليم ✓" : "الفحص النهائي: ما زالت هناك مشكلة، تواصل مع الدعم الفني 01222355769.");
        return string.Join(Environment.NewLine, report);
    }

    private static string ConnectionString => new SqliteConnectionStringBuilder { DataSource = DatabasePath, Mode = SqliteOpenMode.ReadWriteCreate, Cache = SqliteCacheMode.Shared, Pooling = true }.ToString();

    private static SqliteConnection Open()
    {
        var connection = new SqliteConnection(ConnectionString);
        connection.Open();
        connection.Execute("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;");
        return connection;
    }

    public static void Initialize()
    {
        Directory.CreateDirectory(DataFolder);
        Directory.CreateDirectory(Path.Combine(DataFolder, "Backups"));
        RecoverIfCorrupt();
        using var db = Open();
        db.Execute("PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;");
        db.Execute(@"
            CREATE TABLE IF NOT EXISTS Items(
              Id INTEGER PRIMARY KEY AUTOINCREMENT, Code TEXT NOT NULL UNIQUE, Barcode TEXT NOT NULL UNIQUE,
              Name TEXT NOT NULL, Category TEXT NOT NULL DEFAULT 'عام', PurchasePrice REAL NOT NULL DEFAULT 0,
              RetailPrice REAL NOT NULL DEFAULT 0, WholesalePrice REAL NOT NULL DEFAULT 0, HalfWholesalePrice REAL NOT NULL DEFAULT 0,
              DozenPrice REAL NOT NULL DEFAULT 0, PiecesPerDozen INTEGER NOT NULL DEFAULT 12, QuickItem INTEGER NOT NULL DEFAULT 0,
              Stock REAL NOT NULL DEFAULT 0, MinStock REAL NOT NULL DEFAULT 0, Unit TEXT NOT NULL DEFAULT 'قطعة',
              ExpiryDate TEXT NULL, Damaged REAL NOT NULL DEFAULT 0);
            CREATE TABLE IF NOT EXISTS Parties(
              Id INTEGER PRIMARY KEY AUTOINCREMENT, Code TEXT NOT NULL UNIQUE, Name TEXT NOT NULL, Type TEXT NOT NULL,
              Phone TEXT NOT NULL DEFAULT '', Address TEXT NOT NULL DEFAULT '', OpeningBalance REAL NOT NULL DEFAULT 0, CreditLimit REAL NOT NULL DEFAULT 0);
            CREATE TABLE IF NOT EXISTS Invoices(
              Id INTEGER PRIMARY KEY AUTOINCREMENT, Number TEXT NOT NULL UNIQUE, Kind TEXT NOT NULL, PartyId INTEGER NULL,
              PartyName TEXT NOT NULL, PriceTier TEXT NOT NULL DEFAULT 'retail', PaymentMethod TEXT NOT NULL DEFAULT 'cash', Status TEXT NOT NULL DEFAULT 'posted',
              Subtotal REAL NOT NULL DEFAULT 0, LineDiscounts REAL NOT NULL DEFAULT 0, Additions REAL NOT NULL DEFAULT 0, Deductions REAL NOT NULL DEFAULT 0,
              GrandTotal REAL NOT NULL DEFAULT 0, Paid REAL NOT NULL DEFAULT 0, Notes TEXT NOT NULL DEFAULT '', Salesperson TEXT NOT NULL DEFAULT 'أحمد محمد',
              CashAccount TEXT NOT NULL DEFAULT '131-الصندوق', Warehouse TEXT NOT NULL DEFAULT 'المخزن الرئيسي', InvoiceDate TEXT NOT NULL,
              CreatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(PartyId) REFERENCES Parties(Id));
            CREATE TABLE IF NOT EXISTS InvoiceLines(
              Id INTEGER PRIMARY KEY AUTOINCREMENT, InvoiceId INTEGER NOT NULL, ItemId INTEGER NULL, ItemName TEXT NOT NULL, Barcode TEXT NOT NULL DEFAULT '',
              Qty REAL NOT NULL, Unit TEXT NOT NULL, UnitFactor REAL NOT NULL DEFAULT 1, UnitPrice REAL NOT NULL,
              DiscountPercent REAL NOT NULL DEFAULT 0, DiscountValue REAL NOT NULL DEFAULT 0, Cost REAL NOT NULL DEFAULT 0,
              FOREIGN KEY(InvoiceId) REFERENCES Invoices(Id) ON DELETE CASCADE, FOREIGN KEY(ItemId) REFERENCES Items(Id));
            CREATE TABLE IF NOT EXISTS InvoiceCharges(
              Id INTEGER PRIMARY KEY AUTOINCREMENT, InvoiceId INTEGER NOT NULL, Account TEXT NOT NULL, Addition REAL NOT NULL DEFAULT 0,
              Deduction REAL NOT NULL DEFAULT 0, AdditionPercent REAL NOT NULL DEFAULT 0, DeductionPercent REAL NOT NULL DEFAULT 0,
              Notes TEXT NOT NULL DEFAULT '', FOREIGN KEY(InvoiceId) REFERENCES Invoices(Id) ON DELETE CASCADE);
            CREATE TABLE IF NOT EXISTS InstallmentContracts(
              Id INTEGER PRIMARY KEY AUTOINCREMENT, InvoiceId INTEGER NOT NULL UNIQUE, CustomerName TEXT NOT NULL,
              DownPayment REAL NOT NULL, InterestRate REAL NOT NULL, Months INTEGER NOT NULL, FirstDueDate TEXT NOT NULL,
              GuarantorName TEXT NOT NULL, GuarantorNationalId TEXT NOT NULL DEFAULT '', GuarantorPhone TEXT NOT NULL DEFAULT '', Total REAL NOT NULL,
              FOREIGN KEY(InvoiceId) REFERENCES Invoices(Id) ON DELETE CASCADE);
            CREATE TABLE IF NOT EXISTS Installments(
              Id INTEGER PRIMARY KEY AUTOINCREMENT, ContractId INTEGER NOT NULL, Number INTEGER NOT NULL, DueDate TEXT NOT NULL,
              Amount REAL NOT NULL, PaidAmount REAL NOT NULL DEFAULT 0, PaidAt TEXT NULL,
              FOREIGN KEY(ContractId) REFERENCES InstallmentContracts(Id) ON DELETE CASCADE);
            CREATE TABLE IF NOT EXISTS Vouchers(
              Id INTEGER PRIMARY KEY AUTOINCREMENT, Number TEXT NOT NULL UNIQUE, Type TEXT NOT NULL, PartyName TEXT NOT NULL,
              Amount REAL NOT NULL, Account TEXT NOT NULL, Notes TEXT NOT NULL DEFAULT '', VoucherDate TEXT NOT NULL, CreatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
            CREATE TABLE IF NOT EXISTS StockMovements(
              Id INTEGER PRIMARY KEY AUTOINCREMENT, ItemId INTEGER NOT NULL, Type TEXT NOT NULL, Qty REAL NOT NULL,
              Reason TEXT NOT NULL DEFAULT '', MovementDate TEXT NOT NULL, CreatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
              FOREIGN KEY(ItemId) REFERENCES Items(Id));
            CREATE TABLE IF NOT EXISTS Attachments(
              Id INTEGER PRIMARY KEY AUTOINCREMENT, InvoiceId INTEGER NOT NULL, Name TEXT NOT NULL, FilePath TEXT NOT NULL,
              FOREIGN KEY(InvoiceId) REFERENCES Invoices(Id) ON DELETE CASCADE);
            CREATE TABLE IF NOT EXISTS DeletedInvoices(Id INTEGER PRIMARY KEY AUTOINCREMENT,InvoiceId INTEGER NOT NULL,Number TEXT NOT NULL,Reason TEXT NOT NULL,PayloadJson TEXT NOT NULL,DeletedBy TEXT NOT NULL,DeletedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
            CREATE TABLE IF NOT EXISTS ActivityLog(Id INTEGER PRIMARY KEY AUTOINCREMENT,Action TEXT NOT NULL,Entity TEXT NOT NULL,Reference TEXT NOT NULL,Details TEXT NOT NULL DEFAULT '',Actor TEXT NOT NULL DEFAULT 'أحمد محمد',CreatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
            CREATE TABLE IF NOT EXISTS Settings(Key TEXT PRIMARY KEY, Value TEXT NOT NULL);
            CREATE INDEX IF NOT EXISTS IX_Invoices_Date ON Invoices(InvoiceDate, Kind, Status);
            CREATE INDEX IF NOT EXISTS IX_Lines_Invoice ON InvoiceLines(InvoiceId);
            CREATE INDEX IF NOT EXISTS IX_Installments_Due ON Installments(DueDate, PaidAmount);
            ");
        EnsureColumn(db, "Items", "DozenPrice", "REAL NOT NULL DEFAULT 0");
        EnsureColumn(db, "Items", "PiecesPerDozen", "INTEGER NOT NULL DEFAULT 12");
        EnsureColumn(db, "Items", "QuickItem", "INTEGER NOT NULL DEFAULT 0");
        db.Execute("UPDATE Items SET DozenPrice=ROUND(RetailPrice*PiecesPerDozen*0.92,2) WHERE DozenPrice<=0");
        Seed(db);
    }

    private static void EnsureColumn(IDbConnection db, string table, string column, string definition)
    {
        var exists = db.Query($"PRAGMA table_info({table})").Any(row => string.Equals((string)row.name, column, StringComparison.OrdinalIgnoreCase));
        if (!exists) db.Execute($"ALTER TABLE {table} ADD COLUMN {column} {definition}");
    }

    private static void Seed(IDbConnection db)
    {
        if (db.ExecuteScalar<int>("SELECT COUNT(*) FROM Items") > 0) return;
        var items = new[]
        {
            new { Code="GRO-001", Barcode="6221001000019", Name="أرز مصري فاخر 5 كجم", Category="بقالة", PurchasePrice=168m, RetailPrice=195m, WholesalePrice=181m, HalfWholesalePrice=187m, Stock=46m, MinStock=12m, Unit="كيس", ExpiryDate="2027-04-18" },
            new { Code="GRO-002", Barcode="6221001000026", Name="سكر نقي معبأ 1 كجم", Category="بقالة", PurchasePrice=32m, RetailPrice=38m, WholesalePrice=35m, HalfWholesalePrice=36m, Stock=118m, MinStock=30m, Unit="كيس", ExpiryDate="2028-01-01" },
            new { Code="GRO-003", Barcode="6221001000033", Name="زيت عباد الشمس 1 لتر", Category="زيوت وسمن", PurchasePrice=72m, RetailPrice=84m, WholesalePrice=78m, HalfWholesalePrice=80m, Stock=9m, MinStock=18m, Unit="زجاجة", ExpiryDate="2027-02-12" },
            new { Code="GRO-004", Barcode="6221001000040", Name="شاي العروسة فتلة 250 جم", Category="مشروبات", PurchasePrice=61m, RetailPrice=73m, WholesalePrice=67m, HalfWholesalePrice=69m, Stock=34m, MinStock=10m, Unit="علبة", ExpiryDate="2027-08-22" },
            new { Code="GRO-005", Barcode="6221001000057", Name="قهوة مصرية سريعة التحضير", Category="مشروبات", PurchasePrice=104m, RetailPrice=125m, WholesalePrice=114m, HalfWholesalePrice=119m, Stock=21m, MinStock=8m, Unit="برطمان", ExpiryDate="2027-11-03" },
            new { Code="GRO-006", Barcode="6221001000064", Name="مكرونة قلم 400 جم", Category="بقالة", PurchasePrice=13.5m, RetailPrice=18m, WholesalePrice=15.5m, HalfWholesalePrice=16.5m, Stock=164m, MinStock=40m, Unit="كيس", ExpiryDate="2028-06-10" },
            new { Code="GRO-007", Barcode="6221001000071", Name="صلصة طماطم 320 جم", Category="معلبات", PurchasePrice=17m, RetailPrice=23m, WholesalePrice=20m, HalfWholesalePrice=21m, Stock=57m, MinStock=20m, Unit="برطمان", ExpiryDate="2027-05-16" },
            new { Code="GRO-008", Barcode="6221001000088", Name="تونة قطع بالزيت 185 جم", Category="معلبات", PurchasePrice=58m, RetailPrice=72m, WholesalePrice=65m, HalfWholesalePrice=68m, Stock=7m, MinStock=15m, Unit="علبة", ExpiryDate="2028-03-09" },
            new { Code="GRO-009", Barcode="6221001000095", Name="جبنة رومي قديمة 250 جم", Category="ألبان", PurchasePrice=92m, RetailPrice=112m, WholesalePrice=101m, HalfWholesalePrice=106m, Stock=26m, MinStock=10m, Unit="علبة", ExpiryDate="2026-08-14" },
            new { Code="CLN-010", Barcode="6221001000101", Name="منظف أطباق ليمون 750 مل", Category="منظفات", PurchasePrice=48m, RetailPrice=60m, WholesalePrice=54m, HalfWholesalePrice=56m, Stock=29m, MinStock=12m, Unit="زجاجة", ExpiryDate="2028-02-01" },
            new { Code="CLN-011", Barcode="6221001000118", Name="مسحوق غسيل أوتوماتيك 3 كجم", Category="منظفات", PurchasePrice=178m, RetailPrice=215m, WholesalePrice=195m, HalfWholesalePrice=203m, Stock=5m, MinStock=10m, Unit="كيس", ExpiryDate=(string?)null },
            new { Code="PER-012", Barcode="6221001000125", Name="شامبو مغذي للشعر 400 مل", Category="عناية شخصية", PurchasePrice=96m, RetailPrice=120m, WholesalePrice=108m, HalfWholesalePrice=113m, Stock=18m, MinStock=8m, Unit="زجاجة", ExpiryDate="2028-09-30" }
        };
        const string itemSql = "INSERT INTO Items(Code,Barcode,Name,Category,PurchasePrice,RetailPrice,WholesalePrice,HalfWholesalePrice,DozenPrice,PiecesPerDozen,QuickItem,Stock,MinStock,Unit,ExpiryDate) VALUES(@Code,@Barcode,@Name,@Category,@PurchasePrice,@RetailPrice,@WholesalePrice,@HalfWholesalePrice,@DozenPrice,@PiecesPerDozen,@QuickItem,@Stock,@MinStock,@Unit,@ExpiryDate)";
        db.Execute(itemSql, NativeCatalog.Items);
        db.Execute("INSERT INTO Parties(Code,Name,Type,Phone,Address,OpeningBalance,CreditLimit) VALUES(@Code,@Name,@Type,@Phone,@Address,@OpeningBalance,@CreditLimit)", new[]
        {
            new { Code="CUS-001", Name="عميل نقدي", Type="customer", Phone="", Address="القاهرة", OpeningBalance=0m, CreditLimit=0m },
            new { Code="CUS-002", Name="محلات النور للتموينات", Type="customer", Phone="01012345678", Address="مدينة نصر - القاهرة", OpeningBalance=2500m, CreditLimit=25000m },
            new { Code="CUS-003", Name="سوبر ماركت الأمانة", Type="customer", Phone="01123456789", Address="الجيزة", OpeningBalance=0m, CreditLimit=40000m },
            new { Code="CUS-004", Name="بقالة البركة", Type="customer", Phone="01234567890", Address="إمبابة", OpeningBalance=850m, CreditLimit=12000m },
            new { Code="SUP-001", Name="شركة الدلتا للتوزيع", Type="supplier", Phone="0223456789", Address="العبور", OpeningBalance=-7000m, CreditLimit=100000m }
        });
        db.Execute("INSERT INTO Settings(Key,Value) VALUES('storeName','مؤسسة التاجر للتوريدات التجارية'),('fiscalYear','2026')");
    }

    public static List<Item> GetItems(string? search = null)
    {
        using var db = Open();
        return db.Query<Item>("SELECT * FROM Items WHERE @search='' OR Name LIKE '%'||@search||'%' OR Code LIKE '%'||@search||'%' OR Barcode=@search ORDER BY Code", new { search = search?.Trim() ?? "" }).AsList();
    }
    public static Item? FindItem(string code) { using var db = Open(); return db.QuerySingleOrDefault<Item>("SELECT * FROM Items WHERE Barcode=@code OR Code=@code LIMIT 1", new { code = code.Trim() }); }
    public static List<Party> GetParties() { using var db = Open(); return db.Query<Party>("SELECT * FROM Parties ORDER BY Type,Code").AsList(); }
    public static void SaveParty(Party party)
    {
        using var db = Open();
        db.Execute(@"INSERT INTO Parties(Code,Name,Type,Phone,Address,OpeningBalance,CreditLimit) VALUES(@Code,@Name,@Type,@Phone,@Address,@OpeningBalance,@CreditLimit)
            ON CONFLICT(Code) DO UPDATE SET Name=excluded.Name,Type=excluded.Type,Phone=excluded.Phone,Address=excluded.Address,OpeningBalance=excluded.OpeningBalance,CreditLimit=excluded.CreditLimit", party);
    }
    public static List<InvoiceRecord> GetInvoices(string kind = "sale") { using var db = Open(); return db.Query<InvoiceRecord>("SELECT * FROM Invoices WHERE Kind=@kind ORDER BY Id DESC LIMIT 500", new { kind }).AsList(); }
    public static List<InvoiceLine> GetLines(int invoiceId) { using var db = Open(); return db.Query<InvoiceLine>("SELECT l.*,i.Stock AvailableStock FROM InvoiceLines l LEFT JOIN Items i ON i.Id=l.ItemId WHERE InvoiceId=@invoiceId ORDER BY l.Id", new { invoiceId }).AsList(); }
    public static List<InvoiceCharge> GetCharges(int invoiceId) { using var db = Open(); return db.Query<InvoiceCharge>("SELECT * FROM InvoiceCharges WHERE InvoiceId=@invoiceId ORDER BY Id", new { invoiceId }).AsList(); }
    public static InstallmentPlan? GetPlan(int invoiceId) { using var db = Open(); return db.QuerySingleOrDefault<InstallmentPlan>("SELECT DownPayment,InterestRate,Months,FirstDueDate,GuarantorName,GuarantorNationalId,GuarantorPhone FROM InstallmentContracts WHERE InvoiceId=@invoiceId", new { invoiceId }); }
    public static string NextNumber(string kind)
    {
        using var db = Open(); var prefix = kind == "sale" ? "S" : "P"; var year = DateTime.Now.Year;
        // Parse the trailing segment so the sequence keeps working across year rollover
        // and for numbers imported from older releases.
        var numbers = db.Query<string>("SELECT Number FROM Invoices WHERE Kind=@kind AND Number LIKE @pattern", new { kind, pattern = $"{prefix}-{year}-%" });
        var last = numbers.Select(n => int.TryParse(n.Split('-').LastOrDefault(), out var value) ? value : 0).DefaultIfEmpty(0).Max();
        var next = Math.Max(last, kind == "sale" ? 999 : 0) + 1;
        return $"{prefix}-{year}-{next:000000}";
    }
    public static string Setting(string key, string fallback = "") { using var db = Open(); return db.ExecuteScalar<string?>("SELECT Value FROM Settings WHERE Key=@key", new { key }) ?? fallback; }
    public static void SetSetting(string key, string value) { using var db = Open(); db.Execute("INSERT INTO Settings(Key,Value) VALUES(@key,@value) ON CONFLICT(Key) DO UPDATE SET Value=excluded.Value", new { key, value }); }

    public static void SaveItem(Item item)
    {
        using var db = Open();
        db.Execute(@"
            INSERT INTO Items(Code,Barcode,Name,Category,PurchasePrice,RetailPrice,WholesalePrice,HalfWholesalePrice,DozenPrice,PiecesPerDozen,QuickItem,Stock,MinStock,Unit,ExpiryDate)
            VALUES(@Code,@Barcode,@Name,@Category,@PurchasePrice,@RetailPrice,@WholesalePrice,@HalfWholesalePrice,@DozenPrice,@PiecesPerDozen,@QuickItem,@Stock,@MinStock,@Unit,@ExpiryDate)
            ON CONFLICT(Code) DO UPDATE SET Barcode=excluded.Barcode,Name=excluded.Name,Category=excluded.Category,PurchasePrice=excluded.PurchasePrice,
            RetailPrice=excluded.RetailPrice,WholesalePrice=excluded.WholesalePrice,HalfWholesalePrice=excluded.HalfWholesalePrice,
            DozenPrice=excluded.DozenPrice,PiecesPerDozen=excluded.PiecesPerDozen,QuickItem=excluded.QuickItem,MinStock=excluded.MinStock,Unit=excluded.Unit,ExpiryDate=excluded.ExpiryDate
            ", item);
    }

    public static int SaveInvoice(InvoiceRecord invoice, IEnumerable<InvoiceLine> sourceLines, IEnumerable<InvoiceCharge> sourceCharges, InstallmentPlan? plan = null)
    {
        var lines = sourceLines.Where(l => l.ItemId.HasValue && l.Qty > 0).ToList();
        if (lines.Count == 0) throw new InvalidOperationException("أضف صنفاً واحداً على الأقل بكمية صحيحة");
        if (invoice.PaymentMethod == "installment" && invoice.Status == "posted" && plan is null) throw new InvalidOperationException("جدول التقسيط وبيانات الضامن مطلوبة");
        using var db = Open(); using var tx = db.BeginTransaction();
        try
        {
            var previous = invoice.Id > 0 ? db.QuerySingleOrDefault<InvoiceRecord>("SELECT * FROM Invoices WHERE Id=@Id", invoice, tx) : null;
            var oldLines = previous is null ? new List<InvoiceLine>() : db.Query<InvoiceLine>("SELECT * FROM InvoiceLines WHERE InvoiceId=@Id", invoice, tx).AsList();
            if (previous?.Status == "posted") foreach (var line in oldLines.Where(l => l.ItemId.HasValue))
            {
                var reverse = (previous.Kind == "sale" ? 1 : -1) * line.Qty * line.UnitFactor;
                db.Execute("UPDATE Items SET Stock=Stock+@reverse WHERE Id=@ItemId", new { reverse, line.ItemId }, tx);
            }
            invoice.Subtotal = Math.Round(lines.Sum(l => l.Gross), 2);
            invoice.LineDiscounts = Math.Round(lines.Sum(l => l.DiscountValue), 2);
            var charges = sourceCharges.Where(c => !string.IsNullOrWhiteSpace(c.Account)).Select(c => new InvoiceCharge { Account=c.Account, Addition=Math.Round(c.Addition,2), Deduction=Math.Round(c.Deduction,2), AdditionPercent=c.AdditionPercent, DeductionPercent=c.DeductionPercent, Notes=c.Notes }).ToList();
            invoice.Additions = Math.Round(charges.Sum(c => c.Addition + invoice.Subtotal * c.AdditionPercent / 100), 2); invoice.Deductions = Math.Round(charges.Sum(c => c.Deduction + invoice.Subtotal * c.DeductionPercent / 100), 2);
            invoice.GrandTotal = Math.Max(0, invoice.Subtotal - invoice.LineDiscounts + invoice.Additions - invoice.Deductions);
            if (invoice.Status != "posted") invoice.Paid = 0;
            else if (invoice.PaymentMethod is "cash" or "transfer") invoice.Paid = invoice.GrandTotal;
            else if (invoice.PaymentMethod == "installment") invoice.Paid = plan!.DownPayment;
            if (invoice.Status == "posted") foreach (var line in lines)
            {
                var effect = (invoice.Kind == "sale" ? -1 : 1) * line.Qty * line.UnitFactor;
                var changed = db.Execute("UPDATE Items SET Stock=Stock+@effect WHERE Id=@ItemId AND Stock+@effect>=0", new { effect, line.ItemId }, tx);
                if (changed != 1) throw new InvalidOperationException($"الرصيد لا يسمح بصرف الصنف: {line.ItemName}");
            }
            if (previous is null)
            {
                invoice.Id = db.ExecuteScalar<int>(@"INSERT INTO Invoices(Number,Kind,PartyId,PartyName,PriceTier,PaymentMethod,Status,Subtotal,LineDiscounts,Additions,Deductions,GrandTotal,Paid,Notes,Salesperson,CashAccount,Warehouse,InvoiceDate)
                    VALUES(@Number,@Kind,@PartyId,@PartyName,@PriceTier,@PaymentMethod,@Status,@Subtotal,@LineDiscounts,@Additions,@Deductions,@GrandTotal,@Paid,@Notes,@Salesperson,@CashAccount,@Warehouse,@InvoiceDate); SELECT last_insert_rowid();", invoice, tx);
            }
            else
            {
                if (db.ExecuteScalar<int>("SELECT COUNT(*) FROM Installments s JOIN InstallmentContracts c ON c.Id=s.ContractId WHERE c.InvoiceId=@Id AND s.PaidAmount>0", invoice, tx) > 0) throw new InvalidOperationException("لا يمكن إعادة بناء جدول تقسيط عليه تحصيلات؛ أنشئ تسوية بدلاً من تعديل العقد");
                db.Execute(@"UPDATE Invoices SET Number=@Number,PartyId=@PartyId,PartyName=@PartyName,PriceTier=@PriceTier,PaymentMethod=@PaymentMethod,Status=@Status,
                    Subtotal=@Subtotal,LineDiscounts=@LineDiscounts,Additions=@Additions,Deductions=@Deductions,GrandTotal=@GrandTotal,Paid=@Paid,Notes=@Notes,
                    Salesperson=@Salesperson,CashAccount=@CashAccount,Warehouse=@Warehouse,InvoiceDate=@InvoiceDate WHERE Id=@Id", invoice, tx);
                db.Execute("DELETE FROM InvoiceLines WHERE InvoiceId=@Id; DELETE FROM InvoiceCharges WHERE InvoiceId=@Id; DELETE FROM InstallmentContracts WHERE InvoiceId=@Id", invoice, tx);
            }
            foreach (var line in lines) db.Execute(@"INSERT INTO InvoiceLines(InvoiceId,ItemId,ItemName,Barcode,Qty,Unit,UnitFactor,UnitPrice,DiscountPercent,DiscountValue,Cost)
                VALUES(@InvoiceId,@ItemId,@ItemName,@Barcode,@Qty,@Unit,@UnitFactor,@UnitPrice,@DiscountPercent,@DiscountValue,@Cost)", new { InvoiceId=invoice.Id, line.ItemId, line.ItemName, line.Barcode, line.Qty, line.Unit, line.UnitFactor, line.UnitPrice, line.DiscountPercent, line.DiscountValue, line.Cost }, tx);
            foreach (var charge in charges) db.Execute("INSERT INTO InvoiceCharges(InvoiceId,Account,Addition,Deduction,AdditionPercent,DeductionPercent,Notes) VALUES(@InvoiceId,@Account,@Addition,@Deduction,@AdditionPercent,@DeductionPercent,@Notes)", new { InvoiceId=invoice.Id, charge.Account, charge.Addition, charge.Deduction, charge.AdditionPercent, charge.DeductionPercent, charge.Notes }, tx);
            if (invoice.PaymentMethod == "installment" && invoice.Status == "posted") CreateInstallments(db, tx, invoice, plan!);
            tx.Commit(); return invoice.Id;
        }
        catch { tx.Rollback(); throw; }
    }

    private static void CreateInstallments(IDbConnection db, IDbTransaction tx, InvoiceRecord invoice, InstallmentPlan plan)
    {
        if (string.IsNullOrWhiteSpace(plan.GuarantorName)) throw new InvalidOperationException("اسم الضامن مطلوب");
        if (plan.Months is < 1 or > 60) throw new InvalidOperationException("عدد الأقساط يجب أن يكون بين 1 و60");
        var contractId = db.ExecuteScalar<int>(@"INSERT INTO InstallmentContracts(InvoiceId,CustomerName,DownPayment,InterestRate,Months,FirstDueDate,GuarantorName,GuarantorNationalId,GuarantorPhone,Total)
            VALUES(@InvoiceId,@CustomerName,@DownPayment,@InterestRate,@Months,@FirstDueDate,@GuarantorName,@GuarantorNationalId,@GuarantorPhone,@Total);SELECT last_insert_rowid();",
            new { InvoiceId=invoice.Id, CustomerName=invoice.PartyName, plan.DownPayment, plan.InterestRate, plan.Months, FirstDueDate=plan.FirstDueDate.ToString("yyyy-MM-dd"), plan.GuarantorName, plan.GuarantorNationalId, plan.GuarantorPhone, Total=invoice.GrandTotal }, tx);
        var financed = Math.Round((invoice.GrandTotal - plan.DownPayment) * (1 + plan.InterestRate / 100), 2);
        var regular = Math.Round(financed / plan.Months, 2);
        for (var i = 1; i <= plan.Months; i++)
        {
            var amount = i == plan.Months ? financed - regular * (plan.Months - 1) : regular;
            db.Execute("INSERT INTO Installments(ContractId,Number,DueDate,Amount) VALUES(@contractId,@i,@due,@amount)", new { contractId, i, due=plan.FirstDueDate.AddMonths(i-1).ToString("yyyy-MM-dd"), amount }, tx);
        }
    }

    public static void DeleteInvoice(int id, string reason)
    {
        if (string.IsNullOrWhiteSpace(reason) || reason.Trim().Length < 3) throw new InvalidOperationException("سبب الحذف مطلوب");
        using var db = Open(); using var tx = db.BeginTransaction();
        var invoice = db.QuerySingle<InvoiceRecord>("SELECT * FROM Invoices WHERE Id=@id", new { id }, tx);
        if (db.ExecuteScalar<int>("SELECT COUNT(*) FROM Installments s JOIN InstallmentContracts c ON c.Id=s.ContractId WHERE c.InvoiceId=@id AND s.PaidAmount>0", new { id }, tx) > 0) throw new InvalidOperationException("لا يمكن حذف فاتورة تقسيط عليها تحصيلات؛ راجع سندات القبض أولاً");
        if (invoice.Status == "posted") foreach (var line in db.Query<InvoiceLine>("SELECT * FROM InvoiceLines WHERE InvoiceId=@id", new { id }, tx).Where(l => l.ItemId.HasValue))
            db.Execute("UPDATE Items SET Stock=Stock+@delta WHERE Id=@ItemId", new { delta=(invoice.Kind=="sale"?1:-1)*line.Qty*line.UnitFactor, line.ItemId }, tx);
        var snapshot = System.Text.Json.JsonSerializer.Serialize(new { invoice, lines = db.Query<InvoiceLine>("SELECT * FROM InvoiceLines WHERE InvoiceId=@id", new { id }, tx).ToList() });
        db.Execute("INSERT INTO DeletedInvoices(InvoiceId,Number,Reason,PayloadJson,DeletedBy) VALUES(@id,@Number,@reason,@snapshot,'أحمد محمد')", new { id, invoice.Number, reason = reason.Trim(), snapshot }, tx);
        db.Execute("INSERT INTO ActivityLog(Action,Entity,Reference,Details) VALUES('حذف آمن','invoice',@Number,@reason)", new { invoice.Number, reason = reason.Trim() }, tx);
        db.Execute("DELETE FROM Invoices WHERE Id=@id", new { id }, tx); tx.Commit();
    }

    public static List<InstallmentRow> DueInstallments()
    {
        using var db = Open();
        return db.Query<InstallmentRow>(@"SELECT s.*,c.CustomerName,i.Number InvoiceNumber FROM Installments s
            JOIN InstallmentContracts c ON c.Id=s.ContractId JOIN Invoices i ON i.Id=c.InvoiceId ORDER BY s.DueDate,s.ContractId").AsList();
    }
    public static string PayInstallment(int id, decimal amount)
    {
        using var db = Open(); using var tx = db.BeginTransaction();
        var row = db.QuerySingle<InstallmentRow>("SELECT s.*,c.CustomerName FROM Installments s JOIN InstallmentContracts c ON c.Id=s.ContractId WHERE s.Id=@id", new { id }, tx);
        if (amount <= 0 || row.Remaining <= 0) throw new InvalidOperationException("مبلغ التحصيل غير صالح أو القسط مسدد");
        var paid = Math.Min(amount, row.Remaining); var receipt = $"RV-{DateTime.Now:yyyyMMddHHmmss}";
        db.Execute("UPDATE Installments SET PaidAmount=PaidAmount+@paid,PaidAt=@date WHERE Id=@id", new { paid, date=DateTime.Today.ToString("yyyy-MM-dd"), id }, tx);
        db.Execute("INSERT INTO Vouchers(Number,Type,PartyName,Amount,Account,Notes,VoucherDate) VALUES(@receipt,'receipt',@CustomerName,@paid,'131-الصندوق',@notes,@date)", new { receipt, row.CustomerName, paid, notes=$"إيصال سداد القسط {row.Number}", date=DateTime.Today.ToString("yyyy-MM-dd") }, tx);
        tx.Commit(); return receipt;
    }

    public static void AdjustStock(int itemId, string type, decimal qty, string reason)
    {
        using var db = Open(); using var tx = db.BeginTransaction();
        var changed = type == "stocktake" ? db.Execute("UPDATE Items SET Stock=@qty WHERE Id=@itemId", new { qty, itemId }, tx) : db.Execute("UPDATE Items SET Stock=Stock-@qty,Damaged=Damaged+@qty WHERE Id=@itemId AND Stock>=@qty", new { qty, itemId }, tx);
        if (changed != 1) throw new InvalidOperationException("رصيد الصنف لا يسمح بالحركة");
        db.Execute("INSERT INTO StockMovements(ItemId,Type,Qty,Reason,MovementDate) VALUES(@itemId,@type,@qty,@reason,@date)", new { itemId, type, qty, reason, date=DateTime.Today.ToString("yyyy-MM-dd") }, tx); tx.Commit();
    }
    public static List<Voucher> GetVouchers() { using var db = Open(); return db.Query<Voucher>("SELECT * FROM Vouchers ORDER BY Id DESC LIMIT 500").AsList(); }
    public static void SaveVoucher(Voucher voucher)
    {
        if (voucher.Amount <= 0) throw new InvalidOperationException("قيمة السند يجب أن تكون أكبر من صفر");
        voucher.Number = $"{(voucher.Type=="receipt"?"RV":voucher.Type=="payment"?"PV":"EX")}-{DateTime.Now:yyyyMMddHHmmss}";
        using var db = Open(); db.Execute("INSERT INTO Vouchers(Number,Type,PartyName,Amount,Account,Notes,VoucherDate) VALUES(@Number,@Type,@PartyName,@Amount,@Account,@Notes,@VoucherDate)", voucher);
    }
    public static int LowStockCount() { using var db = Open(); return db.ExecuteScalar<int>("SELECT COUNT(*) FROM Items WHERE Stock<=MinStock"); }
    public static int DueTodayCount() { using var db = Open(); return db.ExecuteScalar<int>("SELECT COUNT(*) FROM Installments WHERE DueDate=@today AND PaidAmount<Amount", new { today=DateTime.Today.ToString("yyyy-MM-dd") }); }

    public static string BackupNow(bool automatic = false)
    {
        if (!File.Exists(DatabasePath)) throw new FileNotFoundException("لا توجد قاعدة بيانات بعد", DatabasePath);
        Directory.CreateDirectory(DataFolder); using (var db = Open()) db.Execute("PRAGMA wal_checkpoint(FULL);");
        var configured = Setting("backupPath", "").Trim();
        if (string.IsNullOrWhiteSpace(configured)) configured = Path.Combine(DataFolder, "Backups");
        var folder = Path.IsPathRooted(configured) ? configured : Path.Combine(AppContext.BaseDirectory, configured);
        try { Directory.CreateDirectory(folder); }
        catch { folder = Path.Combine(DataFolder, "Backups"); Directory.CreateDirectory(folder); }
        var path = Path.Combine(folder, $"Backup_{DateTime.Now:yyyy-MM-dd_HH-mm-ss}.db");
        using (var source = Open()) using (var target = new SqliteConnection($"Data Source={path}")) { target.Open(); source.BackupDatabase(target); }
        foreach (var old in new DirectoryInfo(folder).GetFiles("Backup_*.db").OrderByDescending(file => file.CreationTimeUtc).Skip(30)) old.Delete();
        return path;
    }
    public static void Restore(string backupPath)
    {
        if (!File.Exists(backupPath)) throw new FileNotFoundException("ملف النسخة الاحتياطية غير موجود", backupPath);
        using (var db = Open()) db.Execute("PRAGMA wal_checkpoint(TRUNCATE);");
        SqliteConnection.ClearAllPools();
        File.Copy(backupPath, DatabasePath, true); Initialize();
    }
    public static void Attach(int invoiceId, string file)
    {
        var folder = Path.Combine(DataFolder, "Documents"); Directory.CreateDirectory(folder);
        var copy = Path.Combine(folder, $"{invoiceId}-{Guid.NewGuid():N}{Path.GetExtension(file)}"); File.Copy(file, copy, true);
        using var db = Open(); db.Execute("INSERT INTO Attachments(InvoiceId,Name,FilePath) VALUES(@invoiceId,@Name,@copy)", new { invoiceId, Name=Path.GetFileName(file), copy });
    }
}
