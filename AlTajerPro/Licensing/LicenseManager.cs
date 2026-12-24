using Microsoft.Win32;
using System.Management;
using System.Security.Cryptography;
using System.Text;
using System.IO;

namespace AlTajerPro.Licensing;

public sealed record LicenseState(bool IsActivated, bool IsExpired, int DaysRemaining, string Type, string Message);

public static class LicenseManager
{
    public const string SecretSalt = "ALTAJER_PRO_WAEL_2026";
    private static readonly byte[] Entropy = Encoding.UTF8.GetBytes("ALTAJER_PRO_WAEL_2026|LOCAL_TRIAL");
    private static string SecureFolder => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "AlTajerPro", "License");
    public static string MachineCode { get; } = BuildMachineCode();

    private static string ReadHardware(string query, string property)
    {
        try
        {
            using var searcher = new ManagementObjectSearcher(query);
            foreach (ManagementObject item in searcher.Get()) return Convert.ToString(item[property])?.Trim() ?? "";
        }
        catch { /* restricted WMI: remaining hardware values still provide entropy */ }
        return "";
    }
    private static string BuildMachineCode()
    {
        var cpu = ReadHardware("SELECT ProcessorId FROM Win32_Processor", "ProcessorId");
        var board = ReadHardware("SELECT SerialNumber FROM Win32_BaseBoard", "SerialNumber");
        var disk = ReadHardware("SELECT SerialNumber FROM Win32_DiskDrive WHERE MediaType='Fixed hard disk media'", "SerialNumber");
        var raw = $"{cpu}|{board}|{disk}|ALTAJER-PRO".ToUpperInvariant();
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(raw));
        var hex = Convert.ToHexString(hash)[..16];
        return string.Join('-', Enumerable.Range(0, 4).Select(i => hex.Substring(i * 4, 4)));
    }
    public static string NormalizeMachine(string value) => new(value.ToUpperInvariant().Where(c => c is >= '0' and <= '9' or >= 'A' and <= 'F').Take(16).ToArray());
    public static string GenerateKey(string machineCode, string duration)
    {
        var normalized = NormalizeMachine(machineCode);
        if (normalized.Length != 16) throw new ArgumentException("كود الجهاز يجب أن يتكون من 16 خانة");
        var marker = duration == "lifetime" ? "L" : "Y";
        using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(SecretSalt));
        var hash = hmac.ComputeHash(Encoding.UTF8.GetBytes($"{normalized}|{marker}"));
        var chars = Convert.ToHexString(hash)[..20];
        return $"{marker}-{string.Join('-', Enumerable.Range(0, 5).Select(i => chars.Substring(i * 4, 4)))}";
    }
    public static string? ValidateKey(string machineCode, string key)
    {
        var clean = key.Trim().ToUpperInvariant();
        if (clean == GenerateKey(machineCode, "lifetime")) return "lifetime";
        if (clean == GenerateKey(machineCode, "year")) return "year";
        return null;
    }

    private static string Protect(DateTime value) => Convert.ToBase64String(ProtectedData.Protect(Encoding.UTF8.GetBytes(value.ToUniversalTime().ToString("O")), Entropy, DataProtectionScope.CurrentUser));
    private static DateTime? Unprotect(string? value)
    {
        try { return value is null ? null : DateTime.Parse(Encoding.UTF8.GetString(ProtectedData.Unprotect(Convert.FromBase64String(value), Entropy, DataProtectionScope.CurrentUser)), null, System.Globalization.DateTimeStyles.RoundtripKind).ToUniversalTime(); }
        catch { return null; }
    }
    private static void WriteSecure(string name, DateTime value)
    {
        var protectedValue = Protect(value);
        Database.SetSetting($"secure_{name}", protectedValue);
        Directory.CreateDirectory(SecureFolder); File.WriteAllText(Path.Combine(SecureFolder, name), protectedValue);
        using var registry = Registry.CurrentUser.CreateSubKey(@"Software\AlTajerPro\License"); registry?.SetValue(name, protectedValue, RegistryValueKind.String);
    }
    private static List<DateTime> ReadSecure(string name)
    {
        var values = new List<DateTime>();
        void Add(string? raw) { var parsed = Unprotect(raw); if (parsed.HasValue) values.Add(parsed.Value); }
        Add(Database.Setting($"secure_{name}", ""));
        try { var file = Path.Combine(SecureFolder, name); if (File.Exists(file)) Add(File.ReadAllText(file)); } catch { }
        try { using var registry = Registry.CurrentUser.OpenSubKey(@"Software\AlTajerPro\License"); Add(registry?.GetValue(name) as string); } catch { }
        return values;
    }

    public static LicenseState Check()
    {
        var type = Database.Setting("LicenseType");
        var storedKey = Database.Setting("LicenseKey");
        if (!string.IsNullOrEmpty(type) && ValidateKey(MachineCode, storedKey) == type)
        {
            if (type == "lifetime") return new LicenseState(true, false, 0, type, "نسخة مفعلة مدى الحياة");
            var activatedText = Database.Setting("ActivatedAt");
            if (DateTime.TryParse(activatedText, null, System.Globalization.DateTimeStyles.RoundtripKind, out var activated))
            {
                var expires = activated.ToUniversalTime().AddDays(365);
                if (DateTime.UtcNow <= expires) return new LicenseState(true, false, Math.Max(0, (expires - DateTime.UtcNow).Days), type, $"اشتراك سنوي — متبقي {(expires - DateTime.UtcNow).Days} يوم");
                return new LicenseState(false, true, 0, type, "انتهى الاشتراك السنوي");
            }
        }
        var now = DateTime.UtcNow;
        var starts = ReadSecure("TrialStart"); var lastSeen = ReadSecure("LastSeen");
        var start = starts.Count > 0 ? starts.Min() : now;
        var last = lastSeen.Count > 0 ? lastSeen.Max() : now;
        if (starts.Count == 0) WriteSecure("TrialStart", start);
        if (now + TimeSpan.FromMinutes(5) < last) return new LicenseState(false, true, 0, "trial", "تم رصد تغيير ساعة Windows. تواصل مع الدعم الفني");
        WriteSecure("LastSeen", now > last ? now : last);
        var remaining = Math.Max(0, (int)Math.Ceiling(15 - (now - start).TotalDays));
        return new LicenseState(false, remaining <= 0, remaining, "trial", remaining > 0 ? $"تجريبية: متبقي {remaining} يوم" : "انتهت الفترة التجريبية — يلزم التفعيل");
    }
    public static LicenseState Activate(string key)
    {
        var type = ValidateKey(MachineCode, key) ?? throw new InvalidOperationException("كود التفعيل غير مطابق لهذا الجهاز أو نوع الرخصة");
        Database.SetSetting("LicenseKey", key.Trim().ToUpperInvariant()); Database.SetSetting("LicenseType", type); Database.SetSetting("ActivatedAt", DateTime.UtcNow.ToString("O"));
        return Check();
    }
}
