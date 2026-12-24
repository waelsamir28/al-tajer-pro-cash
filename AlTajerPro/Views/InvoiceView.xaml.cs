using System.Collections.ObjectModel;
using System.ComponentModel;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using Microsoft.Win32;
using System.Text.Json;
using System.Windows.Threading;

namespace AlTajerPro.Views;

public partial class InvoiceView : UserControl
{
    private readonly string _kind;
    private readonly ObservableCollection<InvoiceLine> _lines = new();
    private readonly ObservableCollection<InvoiceCharge> _charges = new();
    private List<Item> _items = new(); private List<Party> _parties = new(); private InvoiceRecord _invoice = new();
    private InstallmentPlan? _plan; private bool _loading = true; private decimal _previousBalance;
    private readonly DispatcherTimer _autoSave = new() { Interval = TimeSpan.FromSeconds(20) };
    private readonly Stack<string> _history = new();
    private sealed record HistorySnapshot(InvoiceRecord Invoice, List<InvoiceLine> Lines, List<InvoiceCharge> Charges);
    public InvoiceView(string kind)
    {
        _kind = kind; InitializeComponent(); ItemsGrid.ItemsSource = _lines; ChargesGrid.ItemsSource = _charges;
        TitleText.Text = kind == "sale" ? "فاتورة مبيعات" : "فاتورة مشتريات"; Loaded += (_, _) => Initialize();
    }
    private void Initialize()
    {
        _items = Database.GetItems(); _parties = Database.GetParties().Where(p => p.Type == (_kind == "sale" ? "customer" : "supplier")).ToList();
        PartyCombo.ItemsSource = _parties; PartyCombo.SelectedIndex = 0; InvoiceDate.SelectedDate = DateTime.Today;
        _charges.Add(new InvoiceCharge { Account = "521-مصروفات نقل وشحن" }); _charges.Add(new InvoiceCharge { Account = "431-خصم إضافي مسموح به" });
        _autoSave.Tick += (_, _) => { if (_lines.Count > 0 && (_invoice.Id == 0 || _invoice.Status == "held")) Save("held", true); }; _autoSave.Start();
        NewInvoice(); PaperCombo.SelectedItem = PaperCombo.Items.Cast<ComboBoxItem>().FirstOrDefault(i => i.Content?.ToString() == (SettingsManager.Current.InvoiceTemplate == "thermal" ? "80mm" : SettingsManager.Current.InvoiceTemplate == "a5" ? "A5" : "A4")); _loading = false;
    }
    private void Party_Changed(object sender, SelectionChangedEventArgs e)
    {
        if (PartyCombo.SelectedItem is not Party party) { _previousBalance = 0; return; }
        var sales = Database.GetInvoices("sale").Where(i => i.PartyId == party.Id && i.Status == "posted").Sum(i => i.GrandTotal - i.Paid);
        var purchases = Database.GetInvoices("purchase").Where(i => i.PartyId == party.Id && i.Status == "posted").Sum(i => i.GrandTotal - i.Paid);
        var vouchers = Database.GetVouchers().Where(v => v.PartyName == party.Name).ToList();
        _previousBalance = party.OpeningBalance + sales - purchases - vouchers.Where(v => v.Type == "receipt").Sum(v => v.Amount) + vouchers.Where(v => v.Type == "payment").Sum(v => v.Amount);
    }
    private static string Tag(ComboBox combo) => (combo.SelectedItem as ComboBoxItem)?.Tag?.ToString() ?? "retail";
    private static string Content(ComboBox combo) => (combo.SelectedItem as ComboBoxItem)?.Content?.ToString() ?? combo.Text;
    private void CaptureHeader()
    {
        _invoice.Kind = _kind; _invoice.Number = NumberText.Text; _invoice.PartyId = (PartyCombo.SelectedItem as Party)?.Id;
        _invoice.PartyName = (PartyCombo.SelectedItem as Party)?.Name ?? (_kind == "sale" ? "عميل نقدي" : "مورد نقدي");
        _invoice.PriceTier = Tag(TierCombo); _invoice.PaymentMethod = Tag(PaymentCombo); _invoice.InvoiceDate = (InvoiceDate.SelectedDate ?? DateTime.Today).ToString("yyyy-MM-dd");
        _invoice.Notes = NotesText.Text; _invoice.Salesperson = SalespersonCombo.Text; _invoice.CashAccount = Content(CashCombo); _invoice.Warehouse = Content(WarehouseCombo);
    }
    public void NewInvoice()
    {
        CaptureSafe(() => { _invoice = new InvoiceRecord { Kind = _kind, Number = Database.NextNumber(_kind), Status = "draft" }; });
        NumberText.Text = _invoice.Number; _lines.Clear(); _plan = null; StatusText.Text = "مستند جديد"; Recalculate(); FocusSearch();
    }
    private static void CaptureSafe(Action action) { try { action(); } catch { } }
    public void FocusSearch() { ItemSearch.Focus(); Keyboard.Focus(ItemSearch); }
    private void ItemSearch_KeyUp(object sender, KeyEventArgs e)
    {
        if (_loading) return; var query = ItemSearch.Text.Trim();
        var exact = _items.FirstOrDefault(i => i.Barcode == query || i.Code.Equals(query, StringComparison.OrdinalIgnoreCase));
        if (exact is not null) { AddLine(exact); ItemSearch.Text = ""; return; }
        ItemSearch.ItemsSource = _items.Where(i => i.Name.Contains(query) || i.Code.Contains(query) || i.Barcode.Contains(query)).Take(12).ToList(); ItemSearch.IsDropDownOpen = query.Length > 0;
        if (e.Key == Key.Enter && ItemSearch.Items.Count > 0) { ItemSearch.SelectedIndex = 0; ItemSearch.IsDropDownOpen = false; }
    }
    private void ItemSearch_Selected(object sender, SelectionChangedEventArgs e) { if (!_loading && ItemSearch.SelectedItem is Item item) AddLine(item); }
    private void AddItem_Click(object sender, RoutedEventArgs e) { if (ItemSearch.SelectedItem is Item item) AddLine(item); else FocusSearch(); }
    private void AddLine(Item item)
    {
        CaptureHistory(); var choice = UnitChoiceWindow.Show(item, Window.GetWindow(this)); if (choice is null) return; var dozen = choice == true;
        var existing = _lines.FirstOrDefault(l => l.ItemId == item.Id && (l.Unit == "دستة") == dozen); if (existing is not null) { existing.Qty++; Recalculate(); return; }
        var line = new InvoiceLine { Id = _lines.Count + 1, ItemId = item.Id, ItemName = $"{item.Code} | {item.Barcode} — {item.Name}", Barcode = item.Barcode, Unit = dozen ? "دستة" : "قطعة", UnitFactor = dozen ? item.PiecesPerDozen : 1, UnitPrice = dozen ? item.DozenPrice : item.PriceFor(Tag(TierCombo)), Cost = item.PurchasePrice, AvailableStock = item.Stock };
        line.PropertyChanged += Line_Changed; _lines.Add(line); Recalculate(); ItemSearch.Text = ""; ItemSearch.IsDropDownOpen = false; FocusSearch();
    }
    private void Line_Changed(object? sender, PropertyChangedEventArgs e) => Recalculate();
    private void Tier_Changed(object sender, SelectionChangedEventArgs e)
    {
        if (_loading) return; foreach (var line in _lines) { var item = _items.FirstOrDefault(i => i.Id == line.ItemId); if (item is not null) line.UnitPrice = item.PriceFor(Tag(TierCombo)) * line.UnitFactor; } Recalculate();
    }
    private void Payment_Changed(object sender, SelectionChangedEventArgs e)
    {
        if (!_loading && Tag(PaymentCombo) == "installment") OpenPlan(); Recalculate();
    }
    private void OpenPlan()
    {
        CaptureHeader(); Recalculate(); var dialog = new InstallmentPlanWindow(_invoice.GrandTotal, _plan) { Owner = Window.GetWindow(this) };
        if (dialog.ShowDialog() == true) _plan = dialog.Plan; Recalculate();
    }
    private void CaptureHistory() { _history.Push(JsonSerializer.Serialize(new HistorySnapshot(_invoice, _lines.ToList(), _charges.ToList()))); if (_history.Count > 50) { var temp = _history.Reverse().Take(50).ToArray(); _history.Clear(); foreach (var row in temp.Reverse()) _history.Push(row); } }
    private void Grid_PreparingCellForEdit(object sender, DataGridPreparingCellForEditEventArgs e) => CaptureHistory();
    public void Undo()
    {
        if (_history.Count == 0) return; var snapshot = JsonSerializer.Deserialize<HistorySnapshot>(_history.Pop()); if (snapshot is null) return;
        _invoice = snapshot.Invoice; NumberText.Text = _invoice.Number; _lines.Clear(); foreach (var line in snapshot.Lines) { line.PropertyChanged += Line_Changed; _lines.Add(line); } _charges.Clear(); foreach (var charge in snapshot.Charges) _charges.Add(charge); Recalculate();
    }
    private void Undo_Click(object sender, RoutedEventArgs e) => Undo();
    private void Grid_CellEditEnding(object sender, DataGridCellEditEndingEventArgs e)
    {
        Dispatcher.BeginInvoke(() => { foreach (var line in _lines) { var item = _items.FirstOrDefault(i => i.Id == line.ItemId); line.UnitFactor = line.Unit == "دستة" ? item?.PiecesPerDozen ?? 12 : line.Unit == "كرتونة" ? 12 : line.Unit == "علبة" ? 6 : 1; if (item is not null && e.Column.Header?.ToString() == "الوحدة") line.UnitPrice = line.Unit == "دستة" ? item.DozenPrice : item.PriceFor(Tag(TierCombo)) * line.UnitFactor; } Recalculate(); ItemsGrid.Items.Refresh(); });
    }
    private void Recalculate()
    {
        CaptureHeader(); _invoice.Subtotal = Math.Round(_lines.Sum(l => l.Gross), 2); _invoice.LineDiscounts = Math.Round(_lines.Sum(l => l.DiscountValue), 2);
        _invoice.Additions = Math.Round(_charges.Sum(c => c.Addition + _invoice.Subtotal * c.AdditionPercent / 100), 2); _invoice.Deductions = Math.Round(_charges.Sum(c => c.Deduction + _invoice.Subtotal * c.DeductionPercent / 100), 2);
        _invoice.GrandTotal = Math.Max(0, _invoice.Subtotal - _invoice.LineDiscounts + _invoice.Additions - _invoice.Deductions);
        SubtotalText.Text = $"{_invoice.Subtotal:N2}"; DiscountsText.Text = $"{_invoice.LineDiscounts + _invoice.Deductions:N2}"; AdditionsText.Text = $"{_invoice.Additions:N2}"; GrandTotalText.Text = $"{_invoice.GrandTotal:N2}";
        QuantityText.Text = _lines.Sum(l => l.Qty).ToString("N2"); LineDiscountText.Text = _invoice.LineDiscounts.ToString("N2"); LineAddText.Text = _charges.Sum(c => c.Addition).ToString("N2");
        var paid = _invoice.PaymentMethod is "cash" or "transfer" ? _invoice.GrandTotal : _invoice.PaymentMethod == "installment" ? _plan?.DownPayment ?? 0 : _invoice.Paid;
        PaidText.Text = $"المدفوع: {paid:N2} ج.م"; RemainingText.Text = $"المتبقي: {Math.Max(0, _invoice.GrandTotal - paid):N2} ج.م";
        PaidText.Foreground = SettingsManager.Brush(SettingsManager.Current.PaidForeground); RemainingText.Foreground = SettingsManager.Brush(SettingsManager.Current.RemainingForeground); GrandTotalText.Foreground = SettingsManager.Brush(SettingsManager.Current.NetForeground);
        PreviousBalanceText.Text = _kind == "sale" && SettingsManager.Current.ShowPreviousBalance ? $"الرصيد السابق: {_previousBalance:N2} — بعد الفاتورة: {_previousBalance + Math.Max(0, _invoice.GrandTotal - paid):N2}" : ""; PreviousBalanceText.Foreground = SettingsManager.Brush(_previousBalance < 0 ? "#20845B" : SettingsManager.Current.PreviousForeground);
    }
    public void Save(string status = "posted", bool automatic = false)
    {
        try
        {
            Recalculate(); _invoice.Status = status;
            if (_invoice.PaymentMethod == "installment" && status == "posted" && _plan is null) { OpenPlan(); if (_plan is null) return; }
            _invoice.Id = Database.SaveInvoice(_invoice, _lines, _charges, _plan); StatusText.Text = status == "held" ? "فاتورة معلقة — لم ترحل للمخزون" : $"محفوظة — {_invoice.Number}";
            if (!automatic) MessageBox.Show(status == "held" ? "تم تعليق الفاتورة وحفظ بنودها" : "تم حفظ الفاتورة وترحيل حركة المخزون", "التاجر برو", MessageBoxButton.OK, MessageBoxImage.Information);
            if (Application.Current.MainWindow is MainWindow main) main.RefreshAlerts();
        }
        catch (Exception ex) { MessageBox.Show(ex.Message, "تعذر الحفظ", MessageBoxButton.OK, MessageBoxImage.Warning); }
    }
    public void Hold() => Save("held");
    private void Save_Click(object sender, RoutedEventArgs e) => Save();
    private void New_Click(object sender, RoutedEventArgs e) => NewInvoice();
    private void Hold_Click(object sender, RoutedEventArgs e) => Hold();
    private void Edit_Click(object sender, RoutedEventArgs e) { if (_invoice.Id > 0) StatusText.Text = "وضع التعديل نشط — احفظ لاعتماد التغييرات"; else MessageBox.Show("استخدم أسهم التنقل لفتح فاتورة محفوظة"); }
    private void Delete_Click(object sender, RoutedEventArgs e)
    {
        if (_invoice.Id == 0) return; if (MessageBox.Show("سيتم حذف الفاتورة وعكس أثرها المخزني وتسجيلها في سجل المحذوفات. متابعة؟", "حذف آمن", MessageBoxButton.YesNo, MessageBoxImage.Warning) != MessageBoxResult.Yes) return;
        var reason = PromptWindow.Show("سبب الحذف — إلزامي", "إدخال بالخطأ", Window.GetWindow(this)); if (reason.Trim().Length < 3) { MessageBox.Show("سبب الحذف مطلوب"); return; } Database.DeleteInvoice(_invoice.Id, reason); NewInvoice();
    }
    private void Payment_Click(object sender, RoutedEventArgs e)
    {
        if (Tag(PaymentCombo) == "installment") { OpenPlan(); return; }
        var value = PromptWindow.Show("الدفعة المحصلة الآن", _invoice.Paid.ToString("N2"), Window.GetWindow(this)); if (decimal.TryParse(value, out var paid))
        {
            if (paid > _invoice.GrandTotal)
            {
                var excess = paid - _invoice.GrandTotal; var choice = OverpaymentWindow.Show(excess, Window.GetWindow(this)); if (choice is null) return;
                if (choice == "previous" && PartyCombo.SelectedItem is Party debtor) Database.SaveVoucher(new Voucher { Type="receipt", PartyName=debtor.Name, Amount=excess, Notes=$"تنزيل باقي زائد من الحساب السابق — {_invoice.Number}", VoucherDate=DateTime.Today.ToString("yyyy-MM-dd") });
                if (choice == "credit" && PartyCombo.SelectedItem is Party customer) { customer.OpeningBalance -= excess; Database.SaveParty(customer); }
                paid = _invoice.GrandTotal; Party_Changed(this, null!);
            }
            _invoice.Paid = Math.Max(0, paid); Recalculate();
        }
    }
    private void Attach_Click(object sender, RoutedEventArgs e)
    {
        if (_invoice.Id == 0) { MessageBox.Show("احفظ الفاتورة أولاً ثم أرفق الوثائق"); return; }
        var dialog = new OpenFileDialog { Filter = "الصور والمستندات|*.jpg;*.jpeg;*.png;*.pdf", Multiselect = true };
        if (dialog.ShowDialog() == true) foreach (var file in dialog.FileNames) Database.Attach(_invoice.Id, file);
        MessageBox.Show("تم حفظ الوثائق داخل Data/Documents وربطها بالفاتورة");
    }
    public void Preview() { Preview_Click(this, new RoutedEventArgs()); }
    public void Print() { Recalculate(); _invoice.Lines = new ObservableCollection<InvoiceLine>(_lines); PrintService.PrintInvoice(_invoice, _charges.ToList(), Content(PaperCombo), false, Window.GetWindow(this)); }
    private void Print_Click(object sender, RoutedEventArgs e) => Print();
    private void Preview_Click(object sender, RoutedEventArgs e) { Recalculate(); _invoice.Lines = new ObservableCollection<InvoiceLine>(_lines); PrintService.PrintInvoice(_invoice, _charges.ToList(), Content(PaperCombo), true, Window.GetWindow(this)); }
    public void ShowHeld()
    {
        var held = Database.GetInvoices(_kind).Where(i => i.Status == "held").ToList(); var selected = RecordSelectionWindow.Select(held, i => $"{i.Number} — {i.PartyName} — {i.GrandTotal:N2}", Window.GetWindow(this)); if (selected is not null) Load(selected);
    }
    private void Load(InvoiceRecord invoice)
    {
        _loading = true; _invoice = invoice; NumberText.Text = invoice.Number; _lines.Clear(); foreach (var line in Database.GetLines(invoice.Id)) { line.PropertyChanged += Line_Changed; _lines.Add(line); }
        _charges.Clear(); foreach (var charge in Database.GetCharges(invoice.Id)) _charges.Add(charge);
        PartyCombo.SelectedItem = _parties.FirstOrDefault(p => p.Id == invoice.PartyId); NotesText.Text = invoice.Notes; InvoiceDate.SelectedDate = DateTime.TryParse(invoice.InvoiceDate, out var date) ? date : DateTime.Today; SalespersonCombo.Text = invoice.Salesperson; _invoice.Paid = invoice.Paid;
        TierCombo.SelectedItem = TierCombo.Items.Cast<ComboBoxItem>().FirstOrDefault(i => i.Tag?.ToString() == invoice.PriceTier); PaymentCombo.SelectedItem = PaymentCombo.Items.Cast<ComboBoxItem>().FirstOrDefault(i => i.Tag?.ToString() == invoice.PaymentMethod);
        _plan = Database.GetPlan(invoice.Id); _loading = false; StatusText.Text = $"مفتوحة للتعديل — {invoice.Number}"; Recalculate();
    }
    private void Navigate(int offset, bool edge = false)
    {
        var list = Database.GetInvoices(_kind).OrderBy(i => i.Id).ToList(); if (list.Count == 0) return;
        var index = list.FindIndex(i => i.Id == _invoice.Id); var next = edge ? (offset < 0 ? 0 : list.Count - 1) : Math.Clamp(index < 0 ? list.Count - 1 : index + offset, 0, list.Count - 1); Load(list[next]);
    }
    private void First_Click(object sender, RoutedEventArgs e) => Navigate(-1, true); private void Previous_Click(object sender, RoutedEventArgs e) => Navigate(-1);
    private void Next_Click(object sender, RoutedEventArgs e) => Navigate(1); private void Last_Click(object sender, RoutedEventArgs e) => Navigate(1, true);
}
