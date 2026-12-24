using System.Diagnostics;
using System.Windows;

namespace AlTajerPro.Licensing;

public partial class ActivationWindow : Window
{
    public ActivationWindow()
    {
        InitializeComponent(); MachineText.Text = LicenseManager.MachineCode;
        MessageText.Text = LicenseManager.Check().Message;
    }
    private void Copy_Click(object sender, RoutedEventArgs e) { Clipboard.SetText(LicenseManager.MachineCode); MessageText.Foreground = System.Windows.Media.Brushes.Green; MessageText.Text = "تم نسخ كود الجهاز"; }
    private void WhatsApp_Click(object sender, RoutedEventArgs e)
    {
        var text = Uri.EscapeDataString($"طلب تفعيل AL-TAJER PRO\nكود الجهاز: {LicenseManager.MachineCode}\nنوع الرخصة المطلوبة: ");
        Process.Start(new ProcessStartInfo($"https://wa.me/201222355769?text={text}") { UseShellExecute = true });
    }
    private void Activate_Click(object sender, RoutedEventArgs e)
    {
        try { var state = LicenseManager.Activate(KeyText.Text); MessageBox.Show(state.Message, "تم التفعيل", MessageBoxButton.OK, MessageBoxImage.Information); DialogResult = true; Close(); }
        catch (Exception ex) { MessageText.Text = ex.Message; KeyText.Focus(); KeyText.SelectAll(); }
    }
}
