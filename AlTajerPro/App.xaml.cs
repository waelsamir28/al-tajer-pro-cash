using System.IO;
using System.Threading;
using System.Windows;
using System.Windows.Threading;

namespace AlTajerPro;

public partial class App : Application
{
    private const string SingleInstanceName = @"Local\AlTajerPro.SingleInstance.7D2F";
    private Mutex? _instanceMutex;

    protected override async void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);
        DispatcherUnhandledException += OnDispatcherUnhandledException;
        AppDomain.CurrentDomain.UnhandledException += (_, args) => LogFatal(args.ExceptionObject as Exception);

        if (!AcquireSingleInstance())
        {
            MessageBox.Show("التاجر برو مفتوح بالفعل على هذا الجهاز. ابحث عن نافذته في شريط المهام.", "التاجر برو",
                MessageBoxButton.OK, MessageBoxImage.Information);
            Shutdown();
            return;
        }

        if (e.Args.Any(arg => string.Equals(arg, "--self-test", StringComparison.OrdinalIgnoreCase)))
        {
            var exitCode = 3;
            string result;
            try
            {
                result = Database.SelfTest();
                exitCode = result.Contains("Result: PASS", StringComparison.Ordinal) ? 0 : 2;
            }
            catch (Exception ex)
            {
                LogFatal(ex);
                result = "Result: FAIL" + Environment.NewLine + ex;
            }
            try
            {
                Directory.CreateDirectory(Database.DataFolder);
                File.WriteAllText(Path.Combine(Database.DataFolder, "selftest.txt"), result);
            }
            catch { }
            Shutdown(exitCode);
            return;
        }

        if (e.Args.Any(arg => string.Equals(arg, "--repair", StringComparison.OrdinalIgnoreCase)))
        {
            string report;
            try { report = Database.Repair(); }
            catch (Exception ex) { report = "تعذر إصلاح قاعدة البيانات:\n" + ex.Message + "\n\n" + LogPath; }
            MessageBox.Show(report, "التاجر برو — إصلاح قاعدة البيانات", MessageBoxButton.OK, MessageBoxImage.Information);
        }

        var splash = new Views.SplashWindow();
        splash.Show();
        var minimumDisplay = Task.Delay(700);
        try
        {
            // SQLite creation/seeding runs off the UI thread; WPF resources stay on it.
            await Task.Run(Database.Initialize);
            SettingsManager.Load();
        }
        catch (Exception ex)
        {
            splash.CloseSmoothly();
            ShowStartupFailure(ex);
            Shutdown();
            return;
        }
        await minimumDisplay;
        splash.CloseSmoothly();

        var main = new MainWindow();
        MainWindow = main;
        main.Show();
    }

    private bool AcquireSingleInstance()
    {
        try
        {
            _instanceMutex = new Mutex(true, SingleInstanceName, out var created);
            if (!created) { _instanceMutex.Dispose(); _instanceMutex = null; }
            return created;
        }
        catch
        {
            return true; // never block startup because of mutex restrictions
        }
    }

    private void OnDispatcherUnhandledException(object sender, DispatcherUnhandledExceptionEventArgs e)
    {
        LogFatal(e.Exception);
        MessageBox.Show($"حدث خطأ غير متوقع وتم تسجيله في ملف السجل، والبرنامج سيكمل العمل:\n{e.Exception.Message}\n\n{LogPath}",
            "التاجر برو", MessageBoxButton.OK, MessageBoxImage.Warning);
        e.Handled = true;
    }

    private static string LogPath => Path.Combine(Database.DataFolder, "Logs", "error.log");

    internal static void LogFatal(Exception? ex)
    {
        if (ex is null) return;
        try
        {
            var folder = Path.GetDirectoryName(LogPath)!;
            Directory.CreateDirectory(folder);
            File.AppendAllText(LogPath, $"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] {ex}{Environment.NewLine}{Environment.NewLine}");
        }
        catch { /* logging must never break the app */ }
    }

    private static void ShowStartupFailure(Exception ex)
    {
        LogFatal(ex);
        var dataPath = Database.DataFolder;
        var writable = IsWritable(dataPath);
        MessageBox.Show(
            $"تعذر تشغيل قاعدة البيانات المدمجة.\n\n{ex.Message}\n\n" +
            $"مجلد البيانات: {dataPath}\n{(writable ? "المجلد قابل للكتابة." : "تحذير: المجلد غير قابل للكتابة، شغّل البرنامج كمسؤول أو ثبته في مجلد آخر.")}\n\n" +
            $"تم تسجيل التفاصيل في:\n{LogPath}\n\nللحل السريع: أغلق البرنامج، احتفظ بنسخة من ملف AlTajerPro.db، ثم أعد التشغيل أو استخدم \"إصلاح\" من قائمة ابدأ.",
            "التاجر برو — تعذر بدء التشغيل", MessageBoxButton.OK, MessageBoxImage.Error);
    }

    private static bool IsWritable(string folder)
    {
        try
        {
            Directory.CreateDirectory(folder);
            var probe = Path.Combine(folder, ".write-test");
            File.WriteAllText(probe, "ok");
            File.Delete(probe);
            return true;
        }
        catch { return false; }
    }

    protected override void OnExit(ExitEventArgs e)
    {
        try
        {
            // Automatic backup on exit stays silent and never blocks closing.
            if (File.Exists(Database.DatabasePath)) Database.BackupNow(true);
        }
        catch { /* a failed exit backup must not interrupt shutdown */ }
        try { _instanceMutex?.ReleaseMutex(); } catch { }
        _instanceMutex?.Dispose();
        base.OnExit(e);
    }
}
