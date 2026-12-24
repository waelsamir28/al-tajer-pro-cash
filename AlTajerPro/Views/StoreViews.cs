using System.Diagnostics;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Data;
using System.Windows.Media;

namespace AlTajerPro.Views;

internal static class ViewUi
{
    public static TextBlock Label(string text, bool heading = false) => new() { Text = text, FontWeight = heading ? FontWeights.Bold : FontWeights.Normal, FontSize = heading ? 17 : 12, Foreground = heading ? new SolidColorBrush(Color.FromRgb(26,107,138)) : Brushes.Black, Margin = new Thickness(3) };
    public static TextBox Input(string value = "") => new() { Text = value };
    public static Button Button(string text, RoutedEventHandler click, bool primary = false) { var button = new Button { Content = text, Padding = new Thickness(10,5,10,5) }; if (primary) { button.Background = new SolidColorBrush(Color.FromRgb(26,107,138)); button.Foreground = Brushes.White; } button.Click += click; return button; }
    public static StackPanel Field(string label, Control input) { var panel = new StackPanel(); panel.Children.Add(Label(label)); panel.Children.Add(input); return panel; }
    public static DataGrid Grid() => new() { IsReadOnly = false, Margin = new Thickness(5), EnableRowVirtualization = true, EnableColumnVirtualization = true };
    public static void Column(DataGrid grid, string header, string binding, string width = "Auto", bool readOnly = true) => grid.Columns.Add(new DataGridTextColumn { Header = header, Binding = new Binding(binding), IsReadOnly = readOnly, Width = width == "*" ? new DataGridLength(1, DataGridLengthUnitType.Star) : DataGridLength.Auto });
    public static Border Header(string title, string subtitle) { var border = new Border { Background = new SolidColorBrush(Color.FromRgb(26,107,138)), Padding = new Thickness(12,8,12,8), Child = new StackPanel { Children = { new TextBlock { Text = title, Foreground = Brushes.White, FontSize = 18, FontWeight = FontWeights.Bold }, new TextBlock { Text = subtitle, Foreground = new SolidColorBrush(Color.FromRgb(208,233,242)), FontSize = 10 } } } }; DockPanel.SetDock(border, Dock.Top); return border; }
}

public sealed class ItemsView : UserControl
{
    private readonly DataGrid _grid = ViewUi.Grid(); private readonly TextBox _search = ViewUi.Input();
    private readonly TextBox _code = ViewUi.Input(), _barcode = ViewUi.Input(), _name = ViewUi.Input(), _category = ViewUi.Input("الأدوات المدرسية"), _purchase = ViewUi.Input("0"), _retail = ViewUi.Input("0"), _dozen = ViewUi.Input("0"), _pieces = ViewUi.Input("12"), _wholesale = ViewUi.Input("0"), _half = ViewUi.Input("0"), _stock = ViewUi.Input("0"), _minimum = ViewUi.Input("5"), _unit = ViewUi.Input("قطعة"), _expiry = ViewUi.Input();
    private readonly CheckBox _quick = new() { Content = "صنف سريع (بدون باركود) — إظهاره في شبكة البيع", Margin = new Thickness(5) };
    private List<Item> _items = new();
    public ItemsView()
    {
        var root = new Grid(); root.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto }); root.RowDefinitions.Add(new RowDefinition()); root.Children.Add(ViewUi.Header("الأصناف والمخازن — مولد الباركود", "بطاقة الصنف، الأسعار، الجرد والتوالف وملصقات 38×25 / 50×25 مم"));
        var body = new Grid { Margin = new Thickness(6) }; body.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(370) }); body.ColumnDefinitions.Add(new ColumnDefinition()); Grid.SetRow(body, 1); root.Children.Add(body);
        var editor = new StackPanel { Margin = new Thickness(3) }; editor.Children.Add(ViewUi.Label("بطاقة الصنف", true));
        foreach (var (label, input) in new (string,TextBox)[] { ("كود الصنف",_code),("اسم الصنف",_name),("المجموعة",_category),("الباركود EAN-13",_barcode),("سعر الشراء",_purchase),("سعر بيع القطعة",_retail),("سعر بيع الدستة",_dozen),("عدد القطع بالدستة",_pieces),("سعر الجملة",_wholesale),("نصف الجملة",_half),("الرصيد الافتتاحي",_stock),("حد الطلب",_minimum),("الوحدة",_unit),("الصلاحية yyyy-MM-dd",_expiry) }) editor.Children.Add(ViewUi.Field(label, input)); editor.Children.Add(_quick);
        var actions = new WrapPanel(); actions.Children.Add(ViewUi.Button("صنف جديد", (_,_) => Clear(), true)); actions.Children.Add(ViewUi.Button("توليد باركود", (_,_) => _barcode.Text = BarcodeService.Generate())); actions.Children.Add(ViewUi.Button("حفظ البطاقة", Save, true)); actions.Children.Add(ViewUi.Button("جرد", (_,_) => Adjust("stocktake"))); actions.Children.Add(ViewUi.Button("توالف", (_,_) => Adjust("damaged"))); actions.Children.Add(ViewUi.Button("طباعة ملصقات", PrintLabels)); editor.Children.Add(actions); body.Children.Add(editor);
        var list = new DockPanel(); var tools = new StackPanel { Orientation = Orientation.Horizontal }; tools.Children.Add(ViewUi.Label("بحث بالاسم / الكود / الباركود")); tools.Children.Add(_search); DockPanel.SetDock(tools, Dock.Top); list.Children.Add(tools); DockPanel.SetDock(_grid, Dock.Bottom); list.Children.Add(_grid); Grid.SetColumn(list, 1); body.Children.Add(list);
        foreach (var column in new[] { ("الكود","Code"),("الباركود","Barcode"),("الصنف","Name"),("المجموعة","Category"),("شراء","PurchasePrice"),("قطعة","RetailPrice"),("دستة","DozenPrice"),("جملة","WholesalePrice"),("الرصيد","Stock"),("حد الطلب","MinStock"),("الصلاحية","ExpiryDate") }) ViewUi.Column(_grid, column.Item1, column.Item2);
        _search.TextChanged += (_,_) => Refresh(_search.Text); _grid.SelectionChanged += (_,_) => { if (_grid.SelectedItem is Item item) Fill(item); }; Content = root; Loaded += (_,_) => Refresh();
    }
    private void Refresh(string search = "") { _items = Database.GetItems(search); _grid.ItemsSource = _items; }
    private void Clear() { _code.Text = $"ITM-{DateTime.Now:HHmmss}"; foreach (var box in new[] { _barcode,_name,_expiry }) box.Clear(); _barcode.Text = BarcodeService.Generate(); _dozen.Text = "0"; _pieces.Text = "12"; _quick.IsChecked = false; foreach (var box in new[] { _purchase,_retail,_wholesale,_half,_stock }) box.Text = "0"; _minimum.Text = "5"; _grid.SelectedItem = null; }
    private void Fill(Item item) { _code.Text=item.Code; _barcode.Text=item.Barcode; _name.Text=item.Name; _category.Text=item.Category; _purchase.Text=item.PurchasePrice.ToString(); _retail.Text=item.RetailPrice.ToString(); _dozen.Text=item.DozenPrice.ToString(); _pieces.Text=item.PiecesPerDozen.ToString(); _quick.IsChecked=item.QuickItem; _wholesale.Text=item.WholesalePrice.ToString(); _half.Text=item.HalfWholesalePrice.ToString(); _stock.Text=item.Stock.ToString(); _minimum.Text=item.MinStock.ToString(); _unit.Text=item.Unit; _expiry.Text=item.ExpiryDate; }
    private Item Read() => new() { Id=(_grid.SelectedItem as Item)?.Id ?? 0, Code=_code.Text.Trim(), Barcode=_barcode.Text.Trim(), Name=_name.Text.Trim(), Category=_category.Text, PurchasePrice=Dec(_purchase), RetailPrice=Dec(_retail), DozenPrice=Dec(_dozen)>0?Dec(_dozen):Math.Round(Dec(_retail)*Math.Max(1,(int)Dec(_pieces))*.92m,2), PiecesPerDozen=Math.Max(1,(int)Dec(_pieces)), QuickItem=_quick.IsChecked==true, WholesalePrice=Dec(_wholesale), HalfWholesalePrice=Dec(_half), Stock=Dec(_stock), MinStock=Dec(_minimum), Unit=_unit.Text, ExpiryDate=string.IsNullOrWhiteSpace(_expiry.Text)?null:_expiry.Text };
    private static decimal Dec(TextBox box) => decimal.TryParse(box.Text, out var value) ? value : 0;
    private void Save(object sender, RoutedEventArgs e) { try { var item=Read(); if(string.IsNullOrWhiteSpace(item.Name)||!BarcodeService.IsValid(item.Barcode)) throw new InvalidOperationException("اسم الصنف وباركود EAN-13 صالح مطلوبان"); Database.SaveItem(item); Refresh(); MessageBox.Show("تم حفظ بطاقة الصنف"); } catch(Exception ex) { MessageBox.Show(ex.Message); } }
    private void Adjust(string type)
    {
        if (_grid.SelectedItem is not Item item) { MessageBox.Show("اختر الصنف من القائمة أولاً"); return; }
        var value=PromptWindow.Show(type=="stocktake"?"الرصيد الفعلي بالجرد":"كمية التوالف",item.Stock.ToString(),Window.GetWindow(this)); if(!decimal.TryParse(value,out var qty))return;
        try { Database.AdjustStock(item.Id,type,qty,type=="stocktake"?"جرد المخزن الرئيسي":"صرف توالف"); Refresh(); MessageBox.Show("تم اعتماد الحركة وتسجيلها"); } catch(Exception ex) { MessageBox.Show(ex.Message); }
    }
    private void PrintLabels(object sender, RoutedEventArgs e)
    {
        if (_grid.SelectedItem is not Item item) { MessageBox.Show("اختر الصنف أولاً"); return; }
        if(!int.TryParse(PromptWindow.Show("عدد الملصقات","12",Window.GetWindow(this)),out var count))return;
        var size=PromptWindow.Show("مقاس الملصق: 38 أو 50 مم","38",Window.GetWindow(this)); BarcodeService.PrintLabels(item,Math.Clamp(count,1,100),size=="50"?50:38,25);
    }
}

public sealed class PartiesView : UserControl
{
    private readonly ListBox _parties = new() { DisplayMemberPath="Name", Margin=new Thickness(5) }; private readonly DataGrid _statement=ViewUi.Grid(); private readonly TextBlock _balance=ViewUi.Label("",true);
    public PartiesView()
    {
        var root=new Grid(); root.RowDefinitions.Add(new RowDefinition{Height=GridLength.Auto}); root.RowDefinitions.Add(new RowDefinition()); root.Children.Add(ViewUi.Header("العملاء والموردون","كشف حساب تفصيلي، أرصدة افتتاحية وحدود ائتمان ومشاركة واتساب"));
        var body=new Grid(); body.ColumnDefinitions.Add(new ColumnDefinition{Width=new GridLength(260)}); body.ColumnDefinitions.Add(new ColumnDefinition()); Grid.SetRow(body,1); root.Children.Add(body); body.Children.Add(_parties);
        var right=new DockPanel(); var bar=new StackPanel{Orientation=Orientation.Horizontal}; bar.Children.Add(_balance); bar.Children.Add(ViewUi.Button("حساب جديد",AddParty)); bar.Children.Add(ViewUi.Button("مشاركة واتساب",WhatsApp)); DockPanel.SetDock(bar,Dock.Top); right.Children.Add(bar); right.Children.Add(_statement); Grid.SetColumn(right,1); body.Children.Add(right);
        foreach(var c in new[]{("التاريخ","Date"),("المرجع","Ref"),("البيان","Description"),("مدين","Debit"),("دائن","Credit"),("الرصيد","Balance")})ViewUi.Column(_statement,c.Item1,c.Item2);
        _parties.ItemsSource=Database.GetParties(); _parties.SelectionChanged+=(_,_)=>LoadStatement(); _parties.SelectedIndex=0; Content=root;
    }
    private void LoadStatement()
    {
        if(_parties.SelectedItem is not Party party)return; decimal running=party.OpeningBalance; var rows=new List<StatementEntry>{new(){Date="2026-01-01",Ref="OPEN",Description="رصيد افتتاحي",Debit=Math.Max(0,running),Credit=Math.Max(0,-running),Balance=running}};
        foreach(var invoice in Database.GetInvoices(party.Type=="customer"?"sale":"purchase").Where(i=>i.PartyId==party.Id&&i.Status=="posted").OrderBy(i=>i.InvoiceDate)){var debit=invoice.Kind=="sale"?invoice.GrandTotal:invoice.Paid;var credit=invoice.Kind=="sale"?invoice.Paid:invoice.GrandTotal;running+=debit-credit;rows.Add(new(){Date=invoice.InvoiceDate,Ref=invoice.Number,Description=invoice.Kind=="sale"?"فاتورة مبيعات":"فاتورة مشتريات",Debit=debit,Credit=credit,Balance=running});}
        foreach(var voucher in Database.GetVouchers().Where(v=>v.PartyName==party.Name).OrderBy(v=>v.VoucherDate)){var debit=voucher.Type=="payment"?voucher.Amount:0;var credit=voucher.Type=="receipt"?voucher.Amount:0;running+=debit-credit;rows.Add(new(){Date=voucher.VoucherDate,Ref=voucher.Number,Description=voucher.Notes,Debit=debit,Credit=credit,Balance=running});}
        _statement.ItemsSource=rows; _balance.Text=$"{party.Name} — الرصيد {running:N2} ج.م — حد الائتمان {party.CreditLimit:N2}";
    }
    private void AddParty(object sender,RoutedEventArgs e){var current=_parties.SelectedItem as Party;var type=current?.Type??"customer";var name=PromptWindow.Show("اسم العميل / المورد","",Window.GetWindow(this));if(string.IsNullOrWhiteSpace(name))return;var phone=PromptWindow.Show("رقم الهاتف / واتساب","",Window.GetWindow(this));decimal.TryParse(PromptWindow.Show("الرصيد الافتتاحي — موجب مدين وسالب دائن","0",Window.GetWindow(this)),out var opening);decimal.TryParse(PromptWindow.Show("حد الائتمان","10000",Window.GetWindow(this)),out var limit);var party=new Party{Code=$"{(type=="customer"?"CUS":"SUP")}-{DateTime.Now:HHmmss}",Name=name.Trim(),Type=type,Phone=phone.Trim(),OpeningBalance=opening,CreditLimit=limit};Database.SaveParty(party);_parties.ItemsSource=Database.GetParties();_parties.SelectedItem=party;LoadStatement();}
    private void WhatsApp(object sender,RoutedEventArgs e){if(_parties.SelectedItem is not Party party||string.IsNullOrWhiteSpace(party.Phone)){MessageBox.Show("لا يوجد هاتف للعميل");return;}var text=Uri.EscapeDataString($"كشف حساب من مؤسسة التاجر\n{party.Name}\n{_balance.Text}");Process.Start(new ProcessStartInfo($"https://wa.me/{party.Phone.TrimStart('0').Insert(0,"20")}?text={text}"){UseShellExecute=true});}
    private sealed class StatementEntry{public string Date{get;set;}="";public string Ref{get;set;}="";public string Description{get;set;}="";public decimal Debit{get;set;}public decimal Credit{get;set;}public decimal Balance{get;set;}}
}

public sealed class VouchersView : UserControl
{
    private readonly DataGrid _grid=ViewUi.Grid(); private readonly ComboBox _type=new(); private readonly TextBox _party=ViewUi.Input(),_amount=ViewUi.Input("0"),_notes=ViewUi.Input(); private readonly DatePicker _date=new(){SelectedDate=DateTime.Today};
    public VouchersView()
    {
        foreach(var name in new[]{"receipt — سند قبض","payment — سند صرف","expense — مصروف محل"})_type.Items.Add(name);_type.SelectedIndex=0;
        var root=new DockPanel();root.Children.Add(ViewUi.Header("السندات والمصروفات","قبض وصرف ومصروفات المحل مرتبطة بحركة الصندوق"));var form=new WrapPanel{Background=Brushes.White};form.Children.Add(ViewUi.Field("نوع السند",_type));form.Children.Add(ViewUi.Field("الجهة / الحساب",_party));form.Children.Add(ViewUi.Field("القيمة",_amount));form.Children.Add(ViewUi.Field("التاريخ",_date));form.Children.Add(ViewUi.Field("البيان",_notes));form.Children.Add(ViewUi.Button("حفظ وترحيل السند",Save,true));DockPanel.SetDock(form,Dock.Top);root.Children.Add(form);root.Children.Add(_grid);
        foreach(var c in new[]{("رقم السند","Number"),("التاريخ","VoucherDate"),("النوع","Type"),("الجهة","PartyName"),("القيمة","Amount"),("الحساب","Account"),("البيان","Notes")})ViewUi.Column(_grid,c.Item1,c.Item2);Content=root;Refresh();
    }
    private void Refresh()=>_grid.ItemsSource=Database.GetVouchers();
    private void Save(object sender,RoutedEventArgs e){try{if(!decimal.TryParse(_amount.Text,out var amount))throw new InvalidOperationException("قيمة غير صحيحة");Database.SaveVoucher(new Voucher{Type=_type.SelectedItem.ToString()!.Split(' ')[0],PartyName=_party.Text,Amount=amount,Notes=_notes.Text,VoucherDate=(_date.SelectedDate??DateTime.Today).ToString("yyyy-MM-dd"),Account=_type.SelectedIndex==2?"511-مصروفات المحل":"131-الصندوق"});Refresh();MessageBox.Show("تم حفظ السند وترحيله");}catch(Exception ex){MessageBox.Show(ex.Message);}}
}

public sealed class InstallmentsView : UserControl
{
    private readonly DataGrid _grid=ViewUi.Grid(); private List<InstallmentRow> _rows=new();
    public InstallmentsView()
    {
        var root=new DockPanel();root.Children.Add(ViewUi.Header("الأقساط المستحقة والتحصيل","المتأخرات والسداد الجزئي وإيصال سداد القسط الرسمي"));var bar=new WrapPanel();bar.Children.Add(ViewUi.Button("تحديث",(_,_)=>Refresh()));bar.Children.Add(ViewUi.Button("تحصيل القسط المحدد",Pay,true));bar.Children.Add(ViewUi.Button("تذكير العميل واتساب",Remind));DockPanel.SetDock(bar,Dock.Top);root.Children.Add(bar);root.Children.Add(_grid);
        foreach(var c in new[]{("العميل","CustomerName"),("الفاتورة","InvoiceNumber"),("القسط","Number"),("الاستحقاق","DueDate"),("القيمة","Amount"),("المسدد","PaidAmount"),("المتبقي","Remaining"),("الحالة","State")})ViewUi.Column(_grid,c.Item1,c.Item2);_grid.LoadingRow+=(_,e)=>{if(e.Row.DataContext is InstallmentRow row&&row.State=="متأخر")e.Row.Background=new SolidColorBrush(Color.FromRgb(255,230,231));};Content=root;Refresh();
    }
    private void Refresh(){_rows=Database.DueInstallments();_grid.ItemsSource=_rows;}
    private void Pay(object sender,RoutedEventArgs e){if(_grid.SelectedItem is not InstallmentRow row)return;var value=PromptWindow.Show($"المتبقي {row.Remaining:N2} — المبلغ المحصل",row.Remaining.ToString("N2"),Window.GetWindow(this));if(!decimal.TryParse(value,out var amount))return;try{var receipt=Database.PayInstallment(row.Id,amount);Refresh();PrintService.PrintInstallmentReceipt(row,Math.Min(amount,row.Remaining),receipt,Window.GetWindow(this));}catch(Exception ex){MessageBox.Show(ex.Message);}}
    private void Remind(object sender,RoutedEventArgs e){if(_grid.SelectedItem is not InstallmentRow row)return;var party=Database.GetParties().FirstOrDefault(p=>p.Name==row.CustomerName);if(party is null||string.IsNullOrWhiteSpace(party.Phone)){MessageBox.Show("لا يوجد هاتف مسجل");return;}var text=Uri.EscapeDataString($"تذكير بالقسط رقم {row.Number} بمبلغ {row.Remaining:N2} ج.م بتاريخ {row.DueDate} — مؤسسة التاجر 01222355769");Process.Start(new ProcessStartInfo($"https://wa.me/20{party.Phone.TrimStart('0')}?text={text}"){UseShellExecute=true});}
}

public sealed class ReportsView : UserControl
{
    private readonly ComboBox _report=new();private readonly DataGrid _grid=ViewUi.Grid();private readonly TextBlock _summary=ViewUi.Label("",true);
    public ReportsView()
    {
        foreach(var name in new[]{"حركة الصندوق اليومية","الأرباح الحقيقية","تقرير النواقص","الأقساط المستحقة"})_report.Items.Add(name);_report.SelectedIndex=0;
        var root=new DockPanel();root.Children.Add(ViewUi.Header("مركز التقارير","تقارير محسوبة مباشرة من مستندات SQLite المرحلة"));var bar=new WrapPanel();bar.Children.Add(_report);bar.Children.Add(ViewUi.Button("عرض التقرير",(_,_)=>Run(),true));bar.Children.Add(ViewUi.Button("طباعة الكشف",(_,_)=>{var dialog=new PrintDialog();if(dialog.ShowDialog()==true){_grid.Measure(new Size(dialog.PrintableAreaWidth,dialog.PrintableAreaHeight));_grid.Arrange(new Rect(new Point(0,0),_grid.DesiredSize));dialog.PrintVisual(_grid,_report.SelectedItem?.ToString()??"تقرير");}}));bar.Children.Add(_summary);DockPanel.SetDock(bar,Dock.Top);root.Children.Add(bar);root.Children.Add(_grid);_grid.IsReadOnly=true;Content=root;Loaded+=(_,_)=>Run();
    }
    private void Run(){_grid.Columns.Clear();var today=DateTime.Today.ToString("yyyy-MM-dd");if(_report.SelectedIndex==0){var sales=Database.GetInvoices().Where(i=>i.InvoiceDate==today&&i.Status=="posted"&&i.Paid>0).Select(i=>new ReportRow{A=i.InvoiceDate,B=i.Number,C=i.PartyName,D=i.Paid,E=0}).ToList();sales.AddRange(Database.GetVouchers().Where(v=>v.VoucherDate==today).Select(v=>new ReportRow{A=v.VoucherDate,B=v.Number,C=v.PartyName,D=v.Type=="receipt"?v.Amount:0,E=v.Type=="receipt"?0:v.Amount}));_grid.ItemsSource=sales;Columns(("التاريخ","A"),("المرجع","B"),("البيان","C"),("قبض","D"),("صرف","E"));_summary.Text=$"صافي الحركة {sales.Sum(r=>r.D-r.E):N2} ج.م";}else if(_report.SelectedIndex==1){var rows=Database.GetInvoices().Where(i=>i.Status=="posted").Select(i=>{var lines=Database.GetLines(i.Id);var cost=lines.Sum(l=>l.Cost*l.Qty*l.UnitFactor);return new ReportRow{A=i.InvoiceDate,B=i.Number,C=i.PartyName,D=i.GrandTotal,E=cost,F=i.GrandTotal-cost};}).ToList();_grid.ItemsSource=rows;Columns(("التاريخ","A"),("الفاتورة","B"),("العميل","C"),("البيع","D"),("التكلفة","E"),("الربح","F"));_summary.Text=$"صافي الربح {rows.Sum(r=>r.F):N2} ج.م";}else if(_report.SelectedIndex==2){_grid.ItemsSource=Database.GetItems().Where(i=>i.Stock<=i.MinStock).ToList();Columns(("الكود","Code"),("الصنف","Name"),("الرصيد","Stock"),("حد الطلب","MinStock"),("سعر الشراء","PurchasePrice"));_summary.Text="الكمية المقترحة ترفع الرصيد إلى ضعف حد الطلب";}else{_grid.ItemsSource=Database.DueInstallments().Where(i=>i.Remaining>0).ToList();Columns(("العميل","CustomerName"),("الفاتورة","InvoiceNumber"),("القسط","Number"),("الاستحقاق","DueDate"),("المتبقي","Remaining"),("الحالة","State"));_summary.Text="يشمل التقرير المتأخرات والدفعات الجزئية";}}
    private void Columns(params(string,string)[] columns){foreach(var c in columns)ViewUi.Column(_grid,c.Item1,c.Item2);}
    private sealed class ReportRow{public string A{get;set;}="";public string B{get;set;}="";public string C{get;set;}="";public decimal D{get;set;}public decimal E{get;set;}public decimal F{get;set;}}
}
