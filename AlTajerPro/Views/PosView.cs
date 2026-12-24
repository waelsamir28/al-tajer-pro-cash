using System.Collections.ObjectModel;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Data;
using System.Windows.Input;
using System.Windows.Media;

namespace AlTajerPro.Views;

public sealed class PosView : UserControl
{
    private readonly ObservableCollection<InvoiceLine> _cart = new();
    private readonly TextBox _scan = ViewUi.Input(), _discount = ViewUi.Input("0");
    private readonly ComboBox _party = new(), _payment = new();
    private readonly DataGrid _grid = ViewUi.Grid(); private readonly TextBlock _total = ViewUi.Label("0.00", true);
    private readonly WrapPanel _quickPanel = new();
    private List<Item> _items = new(); private string _number = "";
    public PosView()
    {
        _payment.ItemsSource = new[] { "cash — نقدي", "transfer — شبكة / تحويل", "credit — آجل" }; _payment.SelectedIndex = 0;
        var root = new Grid(); root.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto }); root.RowDefinitions.Add(new RowDefinition()); root.Children.Add(ViewUi.Header("نقطة بيع سريعة — كاشير 1", "امسح الباركود واضغط Enter — F4 طلب جديد — F5 دفع وترحيل"));
        var body = new Grid { Margin = new Thickness(8) }; body.ColumnDefinitions.Add(new ColumnDefinition()); body.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(330) }); Grid.SetRow(body, 1); root.Children.Add(body);
        var left = new DockPanel(); var scanner = new Border { BorderBrush = new SolidColorBrush(Color.FromRgb(26,107,138)), BorderThickness = new Thickness(2), Background = Brushes.White, Padding = new Thickness(7) }; scanner.Child = ViewUi.Field("الباركود / كود الصنف", _scan); DockPanel.SetDock(scanner, Dock.Top); left.Children.Add(scanner);
        var quickScroll = new ScrollViewer { Content = _quickPanel, Height = 115, VerticalScrollBarVisibility = ScrollBarVisibility.Auto }; DockPanel.SetDock(quickScroll, Dock.Top); left.Children.Add(quickScroll);
        _grid.ItemsSource = _cart; _grid.IsReadOnly = false; ViewUi.Column(_grid, "الصنف", "ItemName"); ViewUi.Column(_grid, "الوحدة", "Unit"); ViewUi.Column(_grid, "الكمية", "Qty", "Auto", false); ViewUi.Column(_grid, "السعر", "UnitPrice", "Auto", false); ViewUi.Column(_grid, "الصافي", "Net"); left.Children.Add(_grid); body.Children.Add(left);
        var side = new StackPanel { Margin = new Thickness(8,0,0,0) }; side.Children.Add(ViewUi.Field("العميل", _party)); side.Children.Add(ViewUi.Field("طريقة الدفع", _payment)); side.Children.Add(ViewUi.Field("خصم الطلب", _discount));
        var totalBorder = new Border { Background = new SolidColorBrush(Color.FromRgb(59,89,120)), Padding = new Thickness(15), Margin = new Thickness(2,10,2,10) }; totalBorder.Child = new StackPanel { Children = { new TextBlock { Text = "الإجمالي المستحق", Foreground = Brushes.White }, _total } }; side.Children.Add(totalBorder);
        side.Children.Add(ViewUi.Button("دفع وحفظ (F5)", (_,_) => Checkout("posted"), true)); side.Children.Add(ViewUi.Button("تعليق الطلب", (_,_) => Checkout("held"))); side.Children.Add(ViewUi.Button("استئناف طلب معلق", Resume)); side.Children.Add(ViewUi.Button("طلب جديد / مسح", (_,_) => New())); side.Children.Add(ViewUi.Button("تبديل قطعة / دستة", ToggleUnit)); side.Children.Add(ViewUi.Button("حذف الصنف المحدد", (_,_) => { if (_grid.SelectedItem is InvoiceLine line) { _cart.Remove(line); Calculate(); } })); Grid.SetColumn(side, 1); body.Children.Add(side);
        _total.FontSize = 27; _total.Foreground = Brushes.White; _total.TextAlignment = TextAlignment.Center;
        _scan.PreviewKeyDown += Scan_KeyDown; _cart.CollectionChanged += (_,_) => Calculate(); _grid.CellEditEnding += (_,_) => Dispatcher.BeginInvoke(Calculate); _discount.TextChanged += (_,_) => Calculate(); Content = root; Loaded += (_,_) => Initialize();
        PreviewKeyDown += (_,e) => { if (e.Key == Key.F4) New(); if (e.Key == Key.F5) Checkout("posted"); if (e.Key == Key.F2) OpenItems(); };
    }
    private void Initialize() { _items = Database.GetItems(); foreach (var item in _items.Where(i => i.QuickItem)) _quickPanel.Children.Add(ViewUi.Button($"{item.Name}\n{item.RetailPrice:N2}", (_, _) => AddWithChoice(item))); _quickPanel.Visibility = SettingsManager.Current.ShowQuickItems ? Visibility.Visible : Visibility.Collapsed; _party.ItemsSource = Database.GetParties().Where(p => p.Type == "customer").ToList(); _party.DisplayMemberPath = "Name"; _party.SelectedIndex = 0; New(); }
    private void New() { _cart.Clear(); _number = Database.NextNumber("sale"); _discount.Text = "0"; _scan.Clear(); _scan.Focus(); Calculate(); }
    private void Scan_KeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key != Key.Enter) return; var item = Database.FindItem(_scan.Text.Trim()); if (item is null) { MessageBox.Show("الباركود غير مسجل في دليل الأصناف"); return; }
        AddItem(item, false); _scan.Clear(); _scan.Focus();
    }
    private void AddWithChoice(Item item) { var choice = UnitChoiceWindow.Show(item, Window.GetWindow(this)); if (choice.HasValue) AddItem(item, choice.Value); }
    private void AddItem(Item item, bool dozen)
    {
        var line = _cart.FirstOrDefault(l => l.ItemId == item.Id && (l.Unit == "دستة") == dozen); if (line is not null) line.Qty++; else _cart.Add(new InvoiceLine { ItemId=item.Id, ItemName=item.Name, Barcode=item.Barcode, Unit=dozen?"دستة":"قطعة", UnitFactor=dozen?item.PiecesPerDozen:1, UnitPrice=dozen?item.DozenPrice:item.RetailPrice, Cost=item.PurchasePrice, AvailableStock=item.Stock }); Calculate(); _scan.Focus();
    }
    private void ToggleUnit(object sender, RoutedEventArgs e)
    {
        if (_grid.SelectedItem is not InvoiceLine line) return; var item = _items.FirstOrDefault(i => i.Id == line.ItemId); if (item is null) return;
        var dozen = line.Unit != "دستة"; line.Unit = dozen ? "دستة" : "قطعة"; line.UnitFactor = dozen ? item.PiecesPerDozen : 1; line.UnitPrice = dozen ? item.DozenPrice : item.RetailPrice; _grid.Items.Refresh(); Calculate();
    }
    private void OpenItems()
    {
        var item = RecordSelectionWindow.Select(_items, i => $"{i.Name} — قطعة {i.RetailPrice:N2} — دستة {i.DozenPrice:N2} — رصيد {i.Stock}", Window.GetWindow(this)); if (item is not null) AddWithChoice(item);
    }
    private decimal Discount => decimal.TryParse(_discount.Text, out var value) ? Math.Max(0,value) : 0;
    private void Calculate() { var total = Math.Max(0,_cart.Sum(l => l.Net) - Discount); _total.Text = $"{total:N2} ج.م"; }
    private void Checkout(string status)
    {
        if (_cart.Count == 0) return; var party = _party.SelectedItem as Party; var method = _payment.SelectedItem?.ToString()?.Split(' ')[0] ?? "cash"; var total = Math.Max(0,_cart.Sum(l=>l.Net)-Discount);
        var invoice = new InvoiceRecord { Number=_number, Kind="sale", PartyId=party?.Id, PartyName=party?.Name??"عميل نقدي", PaymentMethod=method, Status=status, Notes="نقطة بيع سريعة — كاشير 1", Salesperson="كاشير 1", Paid=method is "cash" or "transfer"?total:0, InvoiceDate=DateTime.Today.ToString("yyyy-MM-dd") };
        try { Database.SaveInvoice(invoice,_cart,new[]{new InvoiceCharge{Account="431-خصم كاشير",Deduction=Discount}}); if(status=="posted"){invoice.Id=invoice.Id;invoice.Lines=new ObservableCollection<InvoiceLine>(_cart);invoice.Subtotal=_cart.Sum(l=>l.Gross);invoice.LineDiscounts=_cart.Sum(l=>l.DiscountValue);invoice.Deductions=Discount;invoice.GrandTotal=total;PrintService.PrintInvoice(invoice,invoice.Charges,"80mm",true,Window.GetWindow(this));}New(); } catch(Exception ex){MessageBox.Show(ex.Message);}
    }
    private void Resume(object sender,RoutedEventArgs e)
    {
        var held=Database.GetInvoices().Where(i=>i.Status=="held").ToList();var selected=RecordSelectionWindow.Select(held,i=>$"{i.Number} — {i.PartyName} — {i.GrandTotal:N2}",Window.GetWindow(this));if(selected is null)return;
        _cart.Clear();foreach(var line in Database.GetLines(selected.Id))_cart.Add(line);_number=selected.Number;Calculate();
    }
}
