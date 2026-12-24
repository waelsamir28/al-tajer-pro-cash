using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.IO;

namespace AlTajerPro.Views;

public static class PrintService
{
    private static FlowDocument BaseDocument(string paper)
    {
        var width = paper == "A5" ? 559 : paper == "80mm" ? 302 : 793;
        return new FlowDocument { PageWidth = width, PageHeight = paper == "A5" ? 793 : 1122, PagePadding = new Thickness(paper == "80mm" ? 8 : 28), ColumnWidth = width, FontFamily = (FontFamily)Application.Current.Resources["CairoFont"], FontSize = paper == "80mm" ? 9 : 11, FlowDirection = FlowDirection.RightToLeft };
    }
    private static Paragraph Text(string text, double size = 12, bool bold = false, TextAlignment align = TextAlignment.Right) => new(new Run(text)) { FontSize = size, FontWeight = bold ? FontWeights.Bold : FontWeights.Normal, TextAlignment = align, Margin = new Thickness(0,2,0,2) };
    public static FlowDocument InvoiceDocument(InvoiceRecord invoice, List<InvoiceCharge> charges, string paper)
    {
        var doc = BaseDocument(paper); var config = SettingsManager.Current;
        if (config.InvoiceShowLogo && File.Exists(config.LogoPath)) doc.Blocks.Add(new BlockUIContainer(new Image { Source = new BitmapImage(new Uri(config.LogoPath)), Width = 80, Height = 60 }) { TextAlignment = TextAlignment.Center });
        doc.Blocks.Add(Text(config.StoreName, paper == "80mm" ? 14 : 20, true, TextAlignment.Center));
        doc.Blocks.Add(Text($"{config.Address} — هاتف {config.Phone}" + (config.InvoiceShowTax ? $" — رقم ضريبي {config.TaxNumber}" : "") + (config.InvoiceShowRegister ? $" — سجل تجاري {config.CommercialRegister}" : ""), 9, false, TextAlignment.Center));
        doc.Blocks.Add(Text(invoice.Kind == "sale" ? "فاتورة مبيعات" : "فاتورة مشتريات", 16, true, TextAlignment.Center));
        doc.Blocks.Add(Text($"رقم: {invoice.Number}   |   التاريخ: {invoice.InvoiceDate}\nالعميل: {invoice.PartyName}   |   الدفع: {PaymentName(invoice.PaymentMethod)}\nملاحظات: {invoice.Notes}"));
        var table = new Table { CellSpacing = 0, BorderBrush = Brushes.Gray, BorderThickness = new Thickness(.6) }; table.Columns.Add(new TableColumn { Width = new GridLength(30) }); table.Columns.Add(new TableColumn()); table.Columns.Add(new TableColumn { Width = new GridLength(55) }); table.Columns.Add(new TableColumn { Width = new GridLength(65) }); table.Columns.Add(new TableColumn { Width = new GridLength(65) }); table.Columns.Add(new TableColumn { Width = new GridLength(75) });
        var header = new TableRowGroup(); var head = new TableRow { Background = SettingsManager.Brush(config.InvoiceTableColor) };
        foreach (var value in new[] { "م", "الصنف", "الكمية", "السعر", "الخصم", "الصافي" }) head.Cells.Add(Cell(value, true)); header.Rows.Add(head); table.RowGroups.Add(header);
        var body = new TableRowGroup(); var index = 0;
        foreach (var line in invoice.Lines.Where(l => l.ItemId.HasValue))
        {
            var row = new TableRow(); foreach (var value in new[] { (++index).ToString(), line.ItemName, line.Qty.ToString("0.##"), line.UnitPrice.ToString("N2"), line.DiscountValue.ToString("N2"), line.Net.ToString("N2") }) row.Cells.Add(Cell(value)); body.Rows.Add(row);
        }
        table.RowGroups.Add(body); doc.Blocks.Add(table);
        doc.Blocks.Add(Text($"المجموع: {invoice.Subtotal:N2}   |   الحسميات: {invoice.LineDiscounts + invoice.Deductions:N2}   |   الإضافات: {invoice.Additions:N2}", 11));
        doc.Blocks.Add(Text($"النهائي: {invoice.GrandTotal:N2} جنيه مصري", 18, true, TextAlignment.Left));
        doc.Blocks.Add(Text($"المدفوع: {invoice.Paid:N2} — المتبقي: {Math.Max(0,invoice.GrandTotal-invoice.Paid):N2}\nتوقيع المستلم: ....................     المحاسب: ....................\n\n{(config.InvoiceShowFooter ? config.FooterMessage + "\n" : "")}تصميم وتنفيذ: م/ وائل الجمال — الدعم الفني 01222355769", 9));
        return doc;
    }
    private static TableCell Cell(string text, bool header = false) => new(new Paragraph(new Run(text)) { Margin = new Thickness(2), Foreground = header ? Brushes.White : Brushes.Black }) { BorderBrush = Brushes.Gray, BorderThickness = new Thickness(.4), Padding = new Thickness(3), TextAlignment = TextAlignment.Center };
    private static string PaymentName(string method) => method switch { "cash"=>"نقدي", "credit"=>"آجل", "installment"=>"تقسيط", _=>"تحويل / شبكة" };
    public static void PrintInvoice(InvoiceRecord invoice, List<InvoiceCharge> charges, string paper, bool preview, Window? owner)
    {
        var document = InvoiceDocument(invoice, charges, paper);
        if (preview) { new DocumentPreviewWindow(document, $"معاينة {invoice.Number}", paper) { Owner = owner }.ShowDialog(); return; }
        var dialog = new PrintDialog(); if (dialog.ShowDialog() == true) dialog.PrintDocument(((IDocumentPaginatorSource)document).DocumentPaginator, $"فاتورة {invoice.Number}");
    }
    public static void PrintInstallmentReceipt(InstallmentRow row, decimal paid, string receiptNumber, Window? owner)
    {
        var doc = BaseDocument("A5"); doc.Blocks.Add(Text(Database.Setting("storeName", "مؤسسة التاجر"), 19, true, TextAlignment.Center)); doc.Blocks.Add(Text("إيصال سداد قسط", 17, true, TextAlignment.Center));
        doc.Blocks.Add(Text($"رقم الإيصال: {receiptNumber} — التاريخ: {DateTime.Today:yyyy-MM-dd}\nاستلمنا من السيد/ة: {row.CustomerName}\nمبلغ وقدره: {paid:N2} جنيه مصري\nوذلك عن القسط رقم {row.Number} من الفاتورة {row.InvoiceNumber}.\nالمتبقي من القسط: {Math.Max(0,row.Remaining-paid):N2} ج.م\n\nتوقيع المستلم: ....................\nختم المؤسسة: ....................\n\nAL-TAJER PRO — م/ وائل الجمال — 01222355769", 13));
        if (new DocumentPreviewWindow(doc, "إيصال سداد قسط", "A5") { Owner = owner }.ShowDialog() == true) { var dialog = new PrintDialog(); if (dialog.ShowDialog() == true) dialog.PrintDocument(((IDocumentPaginatorSource)doc).DocumentPaginator, receiptNumber); }
    }
}

public sealed class DocumentPreviewWindow : Window
{
    private readonly FlowDocument _document; private readonly string _paper;
    public DocumentPreviewWindow(FlowDocument document, string title, string paper)
    {
        _document = document; _paper = paper; Title = title; Width = 850; Height = 750; WindowStartupLocation = WindowStartupLocation.CenterOwner;
        var dock = new DockPanel(); var print = new Button { Content = $"طباعة الآن — {paper}", Padding = new Thickness(15,6,15,6), Margin = new Thickness(5), Background = new SolidColorBrush(Color.FromRgb(26,107,138)), Foreground = Brushes.White, HorizontalAlignment = HorizontalAlignment.Left };
        DockPanel.SetDock(print, Dock.Top); dock.Children.Add(print); dock.Children.Add(new DocumentViewer { Document = document, Margin = new Thickness(8) }); Content = dock;
        print.Click += (_, _) => { var dialog = new PrintDialog(); if (dialog.ShowDialog() == true) { dialog.PrintDocument(((IDocumentPaginatorSource)_document).DocumentPaginator, title); DialogResult = true; } };
    }
}
