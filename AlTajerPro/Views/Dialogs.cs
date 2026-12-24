using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;

namespace AlTajerPro.Views;

public static class PromptWindow
{
    public static string Show(string title, string value, Window? owner)
    {
        var window = new Window { Title = title, Width = 360, Height = 165, ResizeMode = ResizeMode.NoResize, WindowStartupLocation = WindowStartupLocation.CenterOwner, Owner = owner };
        var panel = new StackPanel { Margin = new Thickness(15) }; var input = new TextBox { Text = value, FontSize = 16, Margin = new Thickness(2,5,2,10) };
        var ok = new Button { Content = "اعتماد", Background = System.Windows.Media.Brushes.Teal, Foreground = System.Windows.Media.Brushes.White, IsDefault = true };
        ok.Click += (_, _) => { window.DialogResult = true; window.Close(); }; panel.Children.Add(new TextBlock { Text = title }); panel.Children.Add(input); panel.Children.Add(ok); window.Content = panel;
        return window.ShowDialog() == true ? input.Text : value;
    }
}
public static class UnitChoiceWindow
{
    public static bool? Show(Item item, Window? owner)
    {
        var window=new Window{Title="اختر وحدة البيع",Width=430,Height=250,ResizeMode=ResizeMode.NoResize,WindowStartupLocation=WindowStartupLocation.CenterOwner,Owner=owner};bool? dozen=null;
        var panel=new StackPanel{Margin=new Thickness(18)};panel.Children.Add(new TextBlock{Text=item.Name,FontWeight=FontWeights.Bold,FontSize=16,HorizontalAlignment=HorizontalAlignment.Center});panel.Children.Add(new TextBlock{Text=$"الرصيد {item.Stock} — الدستة {item.PiecesPerDozen} قطعة",HorizontalAlignment=HorizontalAlignment.Center,Margin=new Thickness(0,6,0,12)});
        var row=new UniformGrid{Columns=2};var piece=new Button{Content=$"1 — بيع بالقطعة\n{item.RetailPrice:N2} ج.م",Padding=new Thickness(12),IsDefault=true};var pack=new Button{Content=$"2 — بيع بالدستة\n{item.DozenPrice:N2} ج.م",Padding=new Thickness(12)};row.Children.Add(piece);row.Children.Add(pack);panel.Children.Add(row);window.Content=panel;
        piece.Click+=(_,_)=>{dozen=false;window.DialogResult=true;};pack.Click+=(_,_)=>{dozen=true;window.DialogResult=true;};window.PreviewKeyDown+=(_,e)=>{if(e.Key==System.Windows.Input.Key.D1||e.Key==System.Windows.Input.Key.NumPad1)piece.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));if(e.Key==System.Windows.Input.Key.D2||e.Key==System.Windows.Input.Key.NumPad2)pack.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));};
        window.ShowDialog();return dozen;
    }
}

public static class OverpaymentWindow
{
    public static string? Show(decimal excess, Window? owner)
    {
        var window=new Window{Title="المبلغ الزائد عن صافي الفاتورة",Width=460,Height=340,ResizeMode=ResizeMode.NoResize,WindowStartupLocation=WindowStartupLocation.CenterOwner,Owner=owner};string? choice=null;
        var panel=new StackPanel{Margin=new Thickness(18)};panel.Children.Add(new TextBlock{Text=$"الباقي للعميل: {excess:N2} ج.م",FontSize=22,FontWeight=FontWeights.Bold,Foreground=System.Windows.Media.Brushes.Firebrick,HorizontalAlignment=HorizontalAlignment.Center,Margin=new Thickness(0,0,0,12)});
        foreach(var (id,text) in new[]{("cash","تسليم الباقي للعميل نقدي"),("previous","تنزيل الباقي من حساب العميل السابق"),("credit","إضافة الباقي كرصيد دائن للعميل")}){var button=new Button{Content=text,Padding=new Thickness(10),Margin=new Thickness(2,4,2,4)};button.Click+=(_,_)=>{choice=id;window.DialogResult=true;};panel.Children.Add(button);}window.Content=panel;window.ShowDialog();return choice;
    }
}

public static class RecordSelectionWindow
{
    public static T? Select<T>(IEnumerable<T> records, Func<T,string> display, Window? owner) where T : class
    {
        var window = new Window { Title = "اختر السجل", Width = 560, Height = 420, WindowStartupLocation = WindowStartupLocation.CenterOwner, Owner = owner };
        var dock = new DockPanel { Margin = new Thickness(10) }; var open = new Button { Content = "فتح السجل", IsDefault = true, Margin = new Thickness(2,7,2,2) };
        var list = new ListBox { ItemsSource = records.Select(r => new Record<T>(r, display(r))).ToList(), DisplayMemberPath = "Text" }; DockPanel.SetDock(open, Dock.Bottom); dock.Children.Add(open); dock.Children.Add(list); window.Content = dock;
        open.Click += (_, _) => { if (list.SelectedItem is not null) { window.DialogResult = true; window.Close(); } };
        list.MouseDoubleClick += (_, _) => open.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
        return window.ShowDialog() == true && list.SelectedItem is Record<T> selected ? selected.Value : null;
    }
    private sealed record Record<T>(T Value, string Text) where T : class;
}
