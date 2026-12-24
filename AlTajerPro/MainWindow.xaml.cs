using AlTajerPro.Licensing;
using AlTajerPro.Views;
using System.Diagnostics;
using System.Globalization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Threading;

namespace AlTajerPro;

public partial class MainWindow : Window
{
    private readonly DispatcherTimer _timer = new() { Interval = TimeSpan.FromSeconds(1) };
    public MainWindow()
    {
        InitializeComponent(); Loaded += MainWindow_Loaded; PreviewKeyDown += MainWindow_KeyDown;
        _timer.Tick += (_, _) => UpdateClock(); _timer.Start();
    }
    private void MainWindow_Loaded(object sender, RoutedEventArgs e)
    {
        UpdateClock(); RefreshLicense(); RefreshAlerts(); OpenModule("sales");
    }
    private void UpdateClock()
    {
        var now = DateTime.Now; ClockText.Text = now.ToString("HH:mm:ss"); GregorianText.Text = now.ToString("dddd، d MMMM yyyy", new CultureInfo("ar-EG"));
        try { var hijri = new UmAlQuraCalendar(); HijriText.Text = $"{hijri.GetDayOfMonth(now)} {hijri.GetMonth(now)} هـ — {hijri.GetYear(now)}"; } catch { HijriText.Text = "التقويم الهجري"; }
    }
    public void RefreshLicense()
    {
        var state = LicenseManager.Check(); LicenseText.Text = state.Message;
        LicenseBadge.Background = state.IsActivated ? System.Windows.Media.Brushes.ForestGreen : System.Windows.Media.Brushes.DarkGoldenrod;
    }
    public void RefreshAlerts() { try { LowStockText.Text = Database.LowStockCount().ToString(); DueTodayText.Text = Database.DueTodayCount().ToString(); } catch { } }
    private void Module_Click(object sender, RoutedEventArgs e) { if (sender is FrameworkElement element) OpenModule(element.Tag?.ToString() ?? "sales"); }
    private void OpenModule(string module)
    {
        if (module == "support") { new SupportWindow { Owner = this }.ShowDialog(); RefreshAlerts(); return; }
        if (module == "activation") { new ActivationWindow { Owner = this }.ShowDialog(); RefreshLicense(); return; }
        if (module == "settings") { new SettingsWindow { Owner = this }.ShowDialog(); return; }
        if (module == "calculator") { Calculator_Click(this, new RoutedEventArgs()); return; }
        var existing = Documents.Items.Cast<TabItem>().FirstOrDefault(t => t.Tag?.ToString() == module && module != "sales");
        if (existing is not null) { Documents.SelectedItem = existing; return; }
        UserControl content = module switch
        {
            "purchases" => new InvoiceView("purchase"), "pos" => new PosView(), "items" => new ItemsView(),
            "parties" => new PartiesView(), "installments" => new InstallmentsView(), "vouchers" => new VouchersView(),
            "reports" => new ReportsView(), _ => new InvoiceView("sale")
        };
        var key = module == "purchases" ? "purchases" : content is InvoiceView ? "sales" : module;
        var title = module switch { "purchases"=>"مشتريات", "pos"=>"نقطة بيع (كاشير)", "items"=>"الأصناف والباركود", "parties"=>"العملاء والموردون", "installments"=>"الأقساط المستحقة", "vouchers"=>"الصندوق والسندات", "reports"=>"التقارير", _=>$"مبيعات {Documents.Items.Count + 1}" };
        var header = new StackPanel { Orientation = Orientation.Horizontal };
        header.Children.Add(new TextBlock { Text = title, VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(0,0,8,0) });
        header.Children.Add(new Button { Content = "—", Padding = new Thickness(3,0,3,0), ToolTip = "تصغير" }.WithEvents((b) => b.Click += (_, _) => MinimizeTab(key)));
        header.Children.Add(new Button { Content = "□", Padding = new Thickness(3,0,3,0), ToolTip = "تكبير" }.WithEvents((b) => b.Click += (_, _) => { WindowState = WindowState == WindowState.Maximized ? WindowState.Normal : WindowState.Maximized; }));
        header.Children.Add(new Button { Content = "×", Padding = new Thickness(3,0,3,0), ToolTip = "إغلاق" }.WithEvents((b) => b.Click += (_, _) => CloseTab(key)));
        var tab = new TabItem { Header = header, Content = content, Tag = key }; Documents.Items.Add(tab); Documents.SelectedItem = tab;
    }
    private TabItem? Tab(string key) => Documents.Items.Cast<TabItem>().FirstOrDefault(t => t.Tag?.ToString() == key);
    private void CloseTab(string key) { var tab = Tab(key); if (tab is not null) Documents.Items.Remove(tab); if (Documents.Items.Count == 0) OpenModule("sales"); }
    private void MinimizeTab(string key) { var tab = Tab(key); if (tab is null) return; tab.Visibility = Visibility.Collapsed; if (Documents.Items.Cast<TabItem>().FirstOrDefault(t => t.Visibility == Visibility.Visible) is { } next) Documents.SelectedItem = next; else { tab.Visibility = Visibility.Visible; OpenModule("sales"); } }
    private void InvoiceCommand_Click(object sender, RoutedEventArgs e)
    {
        if (Documents.SelectedContent is not InvoiceView invoice) { MessageBox.Show("افتح شاشة فاتورة أولاً", "التاجر برو"); return; }
        switch ((sender as FrameworkElement)?.Tag?.ToString()) { case "save": invoice.Save(); break; case "hold": invoice.Hold(); break; case "resume": invoice.ShowHeld(); break; case "print": invoice.Print(); break; }
    }
    private void MainWindow_KeyDown(object sender, KeyEventArgs e)
    {
        if (Documents.SelectedContent is not InvoiceView invoice) return;
        if (e.Key == Key.F2) invoice.NewInvoice(); else if (e.Key == Key.F9 || e.Key == Key.F5) invoice.Save(); else if (e.Key == Key.F3) invoice.FocusSearch(); else if (e.Key == Key.F7) invoice.Preview(); else if (e.Key == Key.F10) invoice.Print(); else if (e.Key == Key.D && Keyboard.Modifiers == ModifierKeys.Control) invoice.Hold();
    }
    private void Calculator_Click(object sender, RoutedEventArgs e) => Process.Start(new ProcessStartInfo("calc.exe") { UseShellExecute = true });
    private void Minimize_Click(object sender, RoutedEventArgs e) => WindowState = WindowState.Minimized;
    private void Maximize_Click(object sender, RoutedEventArgs e) => WindowState = WindowState == WindowState.Maximized ? WindowState.Normal : WindowState.Maximized;
    private void Exit_Click(object sender, RoutedEventArgs e)
    {
        if (MessageBox.Show("سيتم إنشاء نسخة احتياطية تلقائياً عند الخروج. هل تريد المتابعة؟", "إنهاء التاجر برو", MessageBoxButton.YesNo, MessageBoxImage.Question) == MessageBoxResult.Yes) Close();
    }
    }

internal static class WindowControlExtensions
{
    internal static T WithEvents<T>(this T value, Action<T> setup) where T : FrameworkElement { setup(value); return value; }
}
