using AlTajerPro.Licensing;
using Microsoft.Win32;
using System.Diagnostics;
using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

namespace AlTajerPro.Views;

public sealed class SupportWindow : Window
{
    private readonly TextBlock _diagnostic = new() { TextWrapping = TextWrapping.Wrap, Margin = new Thickness(5) };
    public SupportWindow()
    {
        Title = "الدعم الفني والتفعيل — التاجر برو"; Width = 680; Height = 650; WindowStartupLocation = WindowStartupLocation.CenterOwner;
        var scroll = new ScrollViewer { VerticalScrollBarVisibility = ScrollBarVisibility.Auto }; var panel = new StackPanel { Margin = new Thickness(18) }; scroll.Content = panel; Content = scroll;
        panel.Children.Add(new Border { Background = new SolidColorBrush(Color.FromRgb(26,107,138)), Padding = new Thickness(15), Child = new StackPanel { Children = { new TextBlock { Text="تصميم وتنفيذ: م/ وائل الجمال",Foreground=Brushes.White,FontSize=23,FontWeight=FontWeights.Bold,HorizontalAlignment=HorizontalAlignment.Center },new TextBlock{Text="الدعم الفني: 01222355769",Foreground=Brushes.White,FontSize=17,HorizontalAlignment=HorizontalAlignment.Center,Margin=new Thickness(0,6,0,0)},new TextBlock{Text="AL-TAJER PRO 1.0.0 — Windows 10/11 — .NET 8 / SQLite WAL",Foreground=new SolidColorBrush(Color.FromRgb(200,229,239)),HorizontalAlignment=HorizontalAlignment.Center} } } });
        panel.Children.Add(ViewUi.Button("واتساب الدعم الفني", (_,_) => Process.Start(new ProcessStartInfo("https://wa.me/201222355769") { UseShellExecute=true }), true));
        panel.Children.Add(ViewUi.Button("صفحة التفعيل وكود الجهاز", (_,_) => { new ActivationWindow { Owner=this }.ShowDialog(); }));
        panel.Children.Add(ViewUi.Label("النسخ الاحتياطي والاستعادة", true));
        panel.Children.Add(ViewUi.Button("إنشاء نسخة احتياطية الآن", Backup, true)); panel.Children.Add(ViewUi.Button("استعادة ملف AlTajerPro.db", Restore));
        panel.Children.Add(ViewUi.Label("تشخيص النظام", true)); panel.Children.Add(ViewUi.Button("تشغيل الفحص", (_,_) => Diagnostics())); panel.Children.Add(_diagnostic); Diagnostics();
        panel.Children.Add(new TextBlock { Text=$"كود العتاد الحالي:\n{LicenseManager.MachineCode}\n\nقاعدة البيانات:\n{Database.DatabasePath}\n\nيتم إنشاء نسخة تلقائية داخل Data/Backups عند الخروج، ويستخدم SQLite وضع WAL مع فهارس للفواتير والأقساط.",TextWrapping=TextWrapping.Wrap,Background=new SolidColorBrush(Color.FromRgb(230,240,244)),Padding=new Thickness(10),Margin=new Thickness(2,12,2,2) });
    }
    private void Backup(object sender,RoutedEventArgs e){try{var path=Database.BackupNow();Clipboard.SetText(path);MessageBox.Show($"تم إنشاء النسخة الاحتياطية ونسخ مسارها:\n{path}","نسخ احتياطي");}catch(Exception ex){MessageBox.Show(ex.Message);}}
    private void Restore(object sender,RoutedEventArgs e)
    {
        var dialog=new OpenFileDialog{Filter="قاعدة التاجر برو|*.db",Title="اختر نسخة AlTajerPro.db"};if(dialog.ShowDialog()!=true)return;
        if(MessageBox.Show("سيتم استبدال قاعدة البيانات الحالية بالنسخة المختارة. يفضل إنشاء نسخة حالية أولاً. متابعة؟","استعادة",MessageBoxButton.YesNo,MessageBoxImage.Warning)!=MessageBoxResult.Yes)return;
        try{Database.BackupNow();Database.Restore(dialog.FileName);MessageBox.Show("تمت الاستعادة بنجاح. أعد تشغيل البرنامج لتحديث جميع النوافذ.");}catch(Exception ex){MessageBox.Show(ex.Message);}
    }
    private void Diagnostics()
    {
        var info=new FileInfo(Database.DatabasePath);var items=Database.GetItems().Count;var invoices=Database.GetInvoices().Count+Database.GetInvoices("purchase").Count;var due=Database.DueInstallments().Count;
        _diagnostic.Text=$"✓ SQLite متصلة — WAL\n✓ الملف: {info.Name} — {info.Length/1024.0:N1} KB\n✓ الأصناف: {items} — الفواتير: {invoices} — الأقساط: {due}\n✓ مجلد النسخ: {Path.Combine(Database.DataFolder,"Backups")}\n✓ التفعيل: {LicenseManager.Check().Message}\n✓ وقت الفحص: {DateTime.Now:yyyy-MM-dd HH:mm:ss}";
    }
}
