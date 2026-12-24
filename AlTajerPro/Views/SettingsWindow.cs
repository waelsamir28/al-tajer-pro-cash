using Microsoft.Win32;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Media;

namespace AlTajerPro.Views;

public sealed class SettingsWindow : Window
{
    private NativeSettings _settings = SettingsManager.Current;
    private readonly Dictionary<string,TextBox> _fields = new(); private readonly ComboBox _fonts=new(),_weights=new(),_template=new();
    private readonly Slider _fontSize=new(){Minimum=12,Maximum=20,TickFrequency=1,IsSnapToTickEnabled=true,Width=280};
    public SettingsWindow()
    {
        Title="إعدادات البرنامج — معاينة حية";Width=900;Height=720;WindowStartupLocation=WindowStartupLocation.CenterOwner;
        var root=new DockPanel();var heading=ViewUi.Header("إعدادات البرنامج","كل ثيم أو خط أو حجم يتم تطبيقه لحظياً — الحفظ يثبت الاختيار");root.Children.Add(heading);
        var actions=new WrapPanel();actions.Children.Add(ViewUi.Button("حفظ الإعدادات",(_,_)=>{Capture();SettingsManager.Save();MessageBox.Show("تم حفظ الإعدادات وتثبيتها على البرنامج");},true));actions.Children.Add(ViewUi.Button("استعادة الافتراضي",(_,_)=>{_settings=new NativeSettings();SettingsManager.Apply(_settings);FillControls();}));DockPanel.SetDock(actions,Dock.Bottom);root.Children.Add(actions);
        var tabs=new TabControl();tabs.Items.Add(new TabItem{Header="بيانات المحل",Content=StoreTab()});tabs.Items.Add(new TabItem{Header="المظهر والخطوط",Content=AppearanceTab()});tabs.Items.Add(new TabItem{Header="تخصيص المبيعات",Content=PosTab()});tabs.Items.Add(new TabItem{Header="قوالب الفاتورة",Content=InvoiceTab()});root.Children.Add(tabs);Content=root;FillControls();
    }
    private ScrollViewer Scroll(FrameworkElement content)=>new(){Content=content,VerticalScrollBarVisibility=ScrollBarVisibility.Auto,Padding=new Thickness(12)};
    private FrameworkElement StoreTab()
    {
        var panel=new WrapPanel();foreach(var (key,label) in new[]{("StoreName","اسم المحل"),("Manager","الإدارة / اسم المدير"),("Phone","رقم التليفون"),("Address","العنوان بالتفصيل"),("TaxNumber","الرقم الضريبي"),("CommercialRegister","رقم السجل التجاري"),("BackupPath","مسار النسخ الاحتياطي")}){var box=ViewUi.Input();box.Width=310;_fields[key]=box;box.TextChanged+=(_,_)=>{var prop=typeof(NativeSettings).GetProperty(key);prop?.SetValue(_settings,box.Text);SettingsManager.Apply(_settings);};panel.Children.Add(ViewUi.Field(label,box));}
        panel.Children.Add(ViewUi.Button("اختيار شعار المحل",(_,_)=>{var dialog=new OpenFileDialog{Filter="الصور|*.png;*.jpg;*.jpeg;*.webp"};if(dialog.ShowDialog()==true){_settings.LogoPath=dialog.FileName;SettingsManager.Apply(_settings);MessageBox.Show("تم ربط الشعار وسيظهر في الفواتير");}}));return Scroll(panel);
    }
    private FrameworkElement AppearanceTab()
    {
        var panel=new StackPanel();panel.Children.Add(ViewUi.Label("الثيمات الخمسة — تطبيق فوري",true));var themes=new WrapPanel();foreach(var (id,name) in new[]{("default","الافتراضي"),("midnight","Midnight Blue"),("light","Clean Light"),("emerald","Emerald Dark"),("slate","Slate Modern")})themes.Children.Add(ViewUi.Button(name,(_,_)=>{_settings.Theme=id;SettingsManager.Apply(_settings);}));panel.Children.Add(themes);
        _fonts.ItemsSource=new[]{"Cairo","Tajawal","Almarai","IBM Plex Sans Arabic","Changa","Amiri"};_fonts.SelectionChanged+=(_,_)=>{if(_fonts.SelectedItem is string font){_settings.FontFamily=font;SettingsManager.Apply(_settings);}};panel.Children.Add(ViewUi.Field("مكتبة الخطوط العربية",_fonts));
        _fontSize.ValueChanged+=(_,_)=>{_settings.FontSize=_fontSize.Value;SettingsManager.Apply(_settings);};panel.Children.Add(ViewUi.Field("حجم الخط 12 — 20px (تحديث أثناء السحب)",_fontSize));
        _weights.ItemsSource=new[]{300,500,700};_weights.SelectionChanged+=(_,_)=>{if(_weights.SelectedItem is int weight){_settings.FontWeight=weight;SettingsManager.Apply(_settings);}};panel.Children.Add(ViewUi.Field("سُمك الخط — رفيع / متوسط / عريض",_weights));return Scroll(panel);
    }
    private FrameworkElement PosTab()
    {
        var panel=new WrapPanel();foreach(var (key,label) in new[]{("TotalBackground","خلفية الإجمالي"),("TotalForeground","نص الإجمالي"),("NetBackground","خلفية الصافي"),("NetForeground","نص الصافي"),("PaidForeground","لون المدفوع"),("RemainingForeground","لون المتبقي"),("PreviousForeground","لون الرصيد السابق")}){var box=ViewUi.Input();box.Width=170;_fields[key]=box;box.TextChanged+=(_,_)=>{var prop=typeof(NativeSettings).GetProperty(key);prop?.SetValue(_settings,box.Text);SettingsManager.Apply(_settings);};panel.Children.Add(ViewUi.Field(label+" HEX",box));}
        foreach(var (key,label) in new[]{("ShowPreviousBalance","الرصيد السابق"),("ShowQuickItems","شبكة الأصناف السريعة"),("ShowTax","الضريبة"),("ShowDiscount","الخصم"),("ShowNotes","ملاحظات الفاتورة"),("ShowShortcuts","شريط الاختصارات")})panel.Children.Add(Check(key,label));return Scroll(panel);
    }
    private FrameworkElement InvoiceTab()
    {
        var panel=new WrapPanel();_template.ItemsSource=new[]{("thermal","فاتورة حرارية 80mm"),("a5","مقاس A5"),("a4","مقاس A4"),("modern","قالب مودرن"),("classic","قالب كلاسيك")};_template.DisplayMemberPath="Item2";_template.SelectedValuePath="Item1";_template.SelectionChanged+=(_,_)=>{if(_template.SelectedValue is string value){_settings.InvoiceTemplate=value;SettingsManager.Apply(_settings);}};panel.Children.Add(ViewUi.Field("قالب الطباعة الافتراضي",_template));
        foreach(var (key,label) in new[]{("InvoiceHeaderColor","لون رأس الفاتورة"),("InvoiceTableColor","لون رأس الجداول"),("FooterMessage","رسالة التذييل")}){var box=ViewUi.Input();box.Width=260;_fields[key]=box;box.TextChanged+=(_,_)=>{typeof(NativeSettings).GetProperty(key)?.SetValue(_settings,box.Text);SettingsManager.Apply(_settings);};panel.Children.Add(ViewUi.Field(label,box));}
        foreach(var (key,label) in new[]{("InvoiceShowLogo","إظهار اللوجو"),("InvoiceShowTax","الرقم الضريبي"),("InvoiceShowRegister","السجل التجاري"),("InvoiceShowFooter","رسالة التذييل")})panel.Children.Add(Check(key,label));return Scroll(panel);
    }
    private CheckBox Check(string key,string label){var check=new CheckBox{Content=label,Tag=key,Margin=new Thickness(8),VerticalAlignment=VerticalAlignment.Center};check.Checked+=(_,_)=>{typeof(NativeSettings).GetProperty(key)?.SetValue(_settings,true);SettingsManager.Apply(_settings);};check.Unchecked+=(_,_)=>{typeof(NativeSettings).GetProperty(key)?.SetValue(_settings,false);SettingsManager.Apply(_settings);};return check;}
    private void FillControls()
    {
        foreach(var pair in _fields)pair.Value.Text=typeof(NativeSettings).GetProperty(pair.Key)?.GetValue(_settings)?.ToString()??"";_fonts.SelectedItem=_settings.FontFamily;_fontSize.Value=_settings.FontSize;_weights.SelectedItem=_settings.FontWeight;_template.SelectedValue=_settings.InvoiceTemplate;
        foreach(var check in this.LogicalChildren<CheckBox>()){var prop=typeof(NativeSettings).GetProperty(check.Tag?.ToString()??"");if(prop is not null)check.IsChecked=(bool)(prop.GetValue(_settings)??false);}
    }
    private static string GetArabicLabel(string key)=>key switch{"ShowPreviousBalance"=>"الرصيد السابق","ShowQuickItems"=>"شبكة الأصناف","ShowTax"=>"الضريبة","ShowDiscount"=>"الخصم","ShowNotes"=>"ملاحظات","ShowShortcuts"=>"الاختصارات","InvoiceShowLogo"=>"اللوجو","InvoiceShowTax"=>"الرقم الضريبي","InvoiceShowRegister"=>"السجل","InvoiceShowFooter"=>"التذييل",_=>key};
    private void Capture()=>SettingsManager.Apply(_settings);
}
internal static class LogicalTreeExtensions{public static IEnumerable<T> LogicalChildren<T>(this DependencyObject parent) where T:DependencyObject{foreach(var child in LogicalTreeHelper.GetChildren(parent).OfType<DependencyObject>()){if(child is T found)yield return found;foreach(var nested in child.LogicalChildren<T>())yield return nested;}}}
