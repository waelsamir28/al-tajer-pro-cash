using System.Windows;

namespace AlTajerPro;

public partial class App : Application
{
    protected override async void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);
        Database.Initialize();
        SettingsManager.Load();
        var main = new MainWindow(); MainWindow = main;
        var splash = new Views.SplashWindow(); splash.Show();
        await Task.Delay(5000);
        splash.Close();
        var license = Licensing.LicenseManager.Check();
        if (license.IsExpired)
        {
            var activation = new Licensing.ActivationWindow { Owner = main };
            if (activation.ShowDialog() != true) { Shutdown(); return; }
        }
        main.Show();
    }

    protected override void OnExit(ExitEventArgs e)
    {
        try { Database.BackupNow(true); }
        catch (Exception ex) { MessageBox.Show($"تم إغلاق البرنامج، لكن تعذر النسخ التلقائي:\n{ex.Message}", "التاجر برو", MessageBoxButton.OK, MessageBoxImage.Warning); }
        base.OnExit(e);
    }
}
