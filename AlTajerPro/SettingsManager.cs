using System.IO;
using System.Text.Json;
using System.Windows;
using System.Windows.Media;

namespace AlTajerPro;

public sealed class NativeSettings
{
    public string StoreName { get; set; } = "مؤسسة التاجر للتوريدات التجارية";
    public string Manager { get; set; } = "م/ وائل الجمال"; public string Phone { get; set; } = "01222355769";
    public string Address { get; set; } = "القاهرة - جمهورية مصر العربية"; public string TaxNumber { get; set; } = "100-482-771"; public string CommercialRegister { get; set; } = "112233";
    public string LogoPath { get; set; } = ""; public string Theme { get; set; } = "default"; public string FontFamily { get; set; } = "Cairo";
    public double FontSize { get; set; } = 12; public int FontWeight { get; set; } = 500;
    public string TotalBackground { get; set; } = "#FFFFFF"; public string TotalForeground { get; set; } = "#126180";
    public string NetBackground { get; set; } = "#E4F4F8"; public string NetForeground { get; set; } = "#10516D";
    public string PaidForeground { get; set; } = "#20845B"; public string RemainingForeground { get; set; } = "#BB3F45"; public string PreviousForeground { get; set; } = "#A95B16";
    public bool ShowPreviousBalance { get; set; } = true; public bool ShowQuickItems { get; set; } = true; public bool ShowTax { get; set; }
    public bool ShowDiscount { get; set; } = true; public bool ShowNotes { get; set; } = true; public bool ShowShortcuts { get; set; } = true;
    public string InvoiceTemplate { get; set; } = "a4"; public string InvoiceHeaderColor { get; set; } = "#1A6B8A"; public string InvoiceTableColor { get; set; } = "#1A6B8A";
    public bool InvoiceShowLogo { get; set; } = true; public bool InvoiceShowTax { get; set; } = true; public bool InvoiceShowRegister { get; set; } = true; public bool InvoiceShowFooter { get; set; } = true;
    public string FooterMessage { get; set; } = "شكراً لتعاملكم معنا"; public string BackupPath { get; set; } = "";
}

public static class SettingsManager
{
    public static NativeSettings Current { get; private set; } = new();
    public static void Load()
    {
        try { Current = JsonSerializer.Deserialize<NativeSettings>(Database.Setting("ProgramSettings")) ?? new NativeSettings(); } catch { Current = new NativeSettings(); }
        Apply(Current);
    }
    public static void Save()
    {
        if (string.IsNullOrWhiteSpace(Current.BackupPath)) Current.BackupPath = Path.Combine(Database.DataFolder, "Backups");
        Database.SetSetting("ProgramSettings", JsonSerializer.Serialize(Current));
        Database.SetSetting("backupPath", Current.BackupPath);
        Apply(Current);
    }
    public static Brush Brush(string color) { try { return new SolidColorBrush((Color)ColorConverter.ConvertFromString(color)); } catch { return Brushes.White; } }
    private static FontFamily EmbeddedFont(string name)
    {
        try
        {
            var (file, family) = name switch { "Tajawal" => ("Tajawal.ttf", "Tajawal"), "Almarai" => ("Almarai.ttf", "Almarai"), "IBM Plex Sans Arabic" => ("IBMPlexSansArabic.ttf", "IBM Plex Sans Arabic"), "Changa" => ("Changa.ttf", "Changa"), "Amiri" => ("Amiri.ttf", "Amiri"), _ => ("Cairo-Regular.ttf", "Cairo") };
            return new FontFamily(new Uri("pack://application:,,,/"), $"/AlTajerPro;component/Fonts/{file}#{family}");
        }
        catch { return new FontFamily(name); }
    }
    public static void Apply(NativeSettings settings)
    {
        Current = settings;
        var (accent, workspace, active) = settings.Theme switch
        {
            "midnight" => ("#4B9FFF", "#08111F", "#173B5B"), "light" => ("#3973AC", "#FFFFFF", "#DCEEFF"),
            "emerald" => ("#107C5A", "#071A15", "#164D3D"), "slate" => ("#526579", "#E8EDF2", "#CBD8E3"), _ => ("#1A6B8A", "#F4F6F8", "#B2EBF2")
        };
        Application.Current.Resources["CairoFont"] = EmbeddedFont(settings.FontFamily);
        Application.Current.Resources["AppFontSize"] = Math.Clamp(settings.FontSize, 12, 20);
        Application.Current.Resources["AppFontWeight"] = settings.FontWeight >= 700 ? FontWeights.Bold : settings.FontWeight >= 500 ? FontWeights.Medium : FontWeights.Light;
        Application.Current.Resources["Petrol"] = Brush(accent); Application.Current.Resources["Workspace"] = Brush(workspace); Application.Current.Resources["ActiveRow"] = Brush(active);
        foreach (Window window in Application.Current.Windows)
        {
            window.FontFamily = EmbeddedFont(settings.FontFamily); window.FontSize = settings.FontSize;
            window.FontWeight = settings.FontWeight >= 700 ? FontWeights.Bold : settings.FontWeight >= 500 ? FontWeights.Medium : FontWeights.Light;
            window.Background = Brush(workspace); window.FlowDirection = FlowDirection.RightToLeft;
        }
    }
}
