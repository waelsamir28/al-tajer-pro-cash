using System.Collections.ObjectModel;
using System.ComponentModel;
using System.Runtime.CompilerServices;

namespace AlTajerPro;

public sealed class Item
{
    public int Id { get; set; }
    public string Code { get; set; } = "";
    public string Barcode { get; set; } = "";
    public string Name { get; set; } = "";
    public string Category { get; set; } = "عام";
    public decimal PurchasePrice { get; set; }
    public decimal RetailPrice { get; set; }
    public decimal WholesalePrice { get; set; }
    public decimal HalfWholesalePrice { get; set; }
    public decimal DozenPrice { get; set; }
    public int PiecesPerDozen { get; set; } = 12;
    public bool QuickItem { get; set; }
    public decimal Stock { get; set; }
    public decimal MinStock { get; set; }
    public string Unit { get; set; } = "قطعة";
    public string? ExpiryDate { get; set; }
    public decimal Damaged { get; set; }
    public decimal PriceFor(string tier) => tier switch { "wholesale" => WholesalePrice, "halfWholesale" => HalfWholesalePrice, _ => RetailPrice };
}

public sealed class Party
{
    public int Id { get; set; }
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public string Type { get; set; } = "customer";
    public string Phone { get; set; } = "";
    public string Address { get; set; } = "";
    public decimal OpeningBalance { get; set; }
    public decimal CreditLimit { get; set; }
    public override string ToString() => $"{Code} — {Name}";
}

public sealed class InvoiceLine : INotifyPropertyChanged
{
    private decimal _qty = 1, _price, _discountPercent, _discountValue;
    public int Id { get; set; }
    public int InvoiceId { get; set; }
    public int? ItemId { get; set; }
    public string ItemName { get; set; } = "";
    public string Barcode { get; set; } = "";
    public string Unit { get; set; } = "قطعة";
    public decimal UnitFactor { get; set; } = 1;
    public decimal Cost { get; set; }
    public decimal AvailableStock { get; set; }
    public decimal Qty { get => _qty; set { _qty = value; Changed(); Changed(nameof(Gross)); Changed(nameof(Net)); } }
    public decimal UnitPrice { get => _price; set { _price = value; Changed(); Changed(nameof(Gross)); Changed(nameof(Net)); } }
    public decimal DiscountPercent { get => _discountPercent; set { _discountPercent = Math.Clamp(value, 0, 100); DiscountValue = Math.Round(Gross * _discountPercent / 100, 2); Changed(); } }
    public decimal DiscountValue { get => _discountValue; set { _discountValue = Math.Clamp(value, 0, Gross); Changed(); Changed(nameof(Net)); } }
    public decimal Gross => Math.Round(Qty * UnitPrice, 2);
    public decimal Net => Math.Round(Gross - DiscountValue, 2);
    public event PropertyChangedEventHandler? PropertyChanged;
    private void Changed([CallerMemberName] string? name = null) => PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(name));
}

public sealed class InvoiceCharge
{
    public int Id { get; set; }
    public int InvoiceId { get; set; }
    public string Account { get; set; } = "";
    public decimal Addition { get; set; }
    public decimal Deduction { get; set; }
    public decimal AdditionPercent { get; set; }
    public decimal DeductionPercent { get; set; }
    public string Notes { get; set; } = "";
}

public sealed class InvoiceRecord
{
    public int Id { get; set; }
    public string Number { get; set; } = "";
    public string Kind { get; set; } = "sale";
    public int? PartyId { get; set; }
    public string PartyName { get; set; } = "عميل نقدي";
    public string PriceTier { get; set; } = "retail";
    public string PaymentMethod { get; set; } = "cash";
    public string Status { get; set; } = "posted";
    public decimal Subtotal { get; set; }
    public decimal LineDiscounts { get; set; }
    public decimal Additions { get; set; }
    public decimal Deductions { get; set; }
    public decimal GrandTotal { get; set; }
    public decimal Paid { get; set; }
    public string Notes { get; set; } = "";
    public string Salesperson { get; set; } = "أحمد محمد";
    public string CashAccount { get; set; } = "131-الصندوق";
    public string Warehouse { get; set; } = "المخزن الرئيسي";
    public string InvoiceDate { get; set; } = DateTime.Today.ToString("yyyy-MM-dd");
    public DateTime CreatedAt { get; set; }
    public ObservableCollection<InvoiceLine> Lines { get; set; } = new();
    public List<InvoiceCharge> Charges { get; set; } = new();
}

public sealed class InstallmentPlan
{
    public decimal DownPayment { get; set; }
    public decimal InterestRate { get; set; } = 12;
    public int Months { get; set; } = 6;
    public DateTime FirstDueDate { get; set; } = DateTime.Today.AddMonths(1);
    public string GuarantorName { get; set; } = "";
    public string GuarantorNationalId { get; set; } = "";
    public string GuarantorPhone { get; set; } = "";
}

public sealed class InstallmentRow
{
    public int Id { get; set; }
    public int ContractId { get; set; }
    public int Number { get; set; }
    public string DueDate { get; set; } = "";
    public decimal Amount { get; set; }
    public decimal PaidAmount { get; set; }
    public string? PaidAt { get; set; }
    public string CustomerName { get; set; } = "";
    public string InvoiceNumber { get; set; } = "";
    public decimal Remaining => Amount - PaidAmount;
    public string State => Remaining <= 0 ? "مسدد" : DateOnly.Parse(DueDate) < DateOnly.FromDateTime(DateTime.Today) ? "متأخر" : PaidAmount > 0 ? "سداد جزئي" : "قادم";
}

public sealed class Voucher
{
    public int Id { get; set; }
    public string Number { get; set; } = "";
    public string Type { get; set; } = "receipt";
    public string PartyName { get; set; } = "";
    public decimal Amount { get; set; }
    public string Account { get; set; } = "131-الصندوق";
    public string Notes { get; set; } = "";
    public string VoucherDate { get; set; } = DateTime.Today.ToString("yyyy-MM-dd");
}
