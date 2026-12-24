using System.Windows;

namespace AlTajerPro.Views;

public partial class InstallmentPlanWindow : Window
{
    private readonly decimal _total; private bool _loaded;
    public InstallmentPlan Plan { get; private set; } = new();
    public InstallmentPlanWindow(decimal total, InstallmentPlan? existing)
    {
        InitializeComponent(); _total = total; Plan = existing ?? new InstallmentPlan { DownPayment = Math.Round(total * .2m, 2) };
        DownText.Text = Plan.DownPayment.ToString("0.##"); RateText.Text = Plan.InterestRate.ToString("0.##"); MonthsText.Text = Plan.Months.ToString(); FirstDate.SelectedDate = Plan.FirstDueDate;
        GuarantorText.Text = Plan.GuarantorName; NationalText.Text = Plan.GuarantorNationalId; PhoneText.Text = Plan.GuarantorPhone; _loaded = true; Calculate();
    }
    private void Input_Changed(object sender, RoutedEventArgs e) { if (_loaded) Calculate(); }
    private void Calculate()
    {
        decimal.TryParse(DownText.Text, out var down); decimal.TryParse(RateText.Text, out var rate); int.TryParse(MonthsText.Text, out var months); months = Math.Clamp(months, 1, 60); down = Math.Clamp(down, 0, _total);
        var financed = Math.Round((_total - down) * (1 + rate / 100), 2); var regular = Math.Round(financed / months, 2); MonthlyText.Text = $"{regular:N2} ج.م";
        var rows = Enumerable.Range(1, months).Select(i => new InstallmentRow { Number = i, DueDate = (FirstDate.SelectedDate ?? DateTime.Today.AddMonths(1)).AddMonths(i - 1).ToString("yyyy-MM-dd"), Amount = i == months ? financed - regular * (months - 1) : regular }).ToList();
        ScheduleGrid.ItemsSource = rows; SummaryText.Text = $"المبلغ الممول: {_total-down:N2} — إجمالي المرابحة: {financed-(_total-down):N2} — جدول {months} قسط";
    }
    private void Accept_Click(object sender, RoutedEventArgs e)
    {
        if (string.IsNullOrWhiteSpace(GuarantorText.Text)) { MessageBox.Show("اسم الضامن مطلوب"); return; }
        decimal.TryParse(DownText.Text, out var down); decimal.TryParse(RateText.Text, out var rate); int.TryParse(MonthsText.Text, out var months);
        Plan = new InstallmentPlan { DownPayment = Math.Clamp(down, 0, _total), InterestRate = rate, Months = Math.Clamp(months, 1, 60), FirstDueDate = FirstDate.SelectedDate ?? DateTime.Today.AddMonths(1), GuarantorName = GuarantorText.Text.Trim(), GuarantorNationalId = NationalText.Text.Trim(), GuarantorPhone = PhoneText.Text.Trim() };
        DialogResult = true; Close();
    }
    private void Cancel_Click(object sender, RoutedEventArgs e) { DialogResult = false; Close(); }
}
