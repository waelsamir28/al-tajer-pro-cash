using System.Security.Cryptography;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Shapes;

namespace AlTajerPro;

public static class BarcodeService
{
    private static readonly string[] L = { "0001101","0011001","0010011","0111101","0100011","0110001","0101111","0111011","0110111","0001011" };
    private static readonly string[] G = { "0100111","0110011","0011011","0100001","0011101","0111001","0000101","0010001","0001001","0011101" };
    private static readonly string[] Parity = { "LLLLLL","LLGLGG","LLGGLG","LLGGGL","LGLLGG","LGGLLG","LGGGLL","LGLGLG","LGLGGL","LGGLGL" };
    public static int CheckDigit(string first12) { var sum = first12.Select((c, i) => (c - '0') * (i % 2 == 0 ? 1 : 3)).Sum(); return (10 - sum % 10) % 10; }
    public static bool IsValid(string value) => value.Length == 13 && value.All(char.IsDigit) && CheckDigit(value[..12]) == value[12] - '0';
    public static string Generate()
    {
        var existing = Database.GetItems().Select(i => i.Barcode).ToHashSet();
        for (var attempt = 0; attempt < 100; attempt++)
        {
            var random = RandomNumberGenerator.GetInt32(0, 1_000_000_000).ToString("000000000");
            var first12 = "200" + random; var value = first12 + CheckDigit(first12);
            if (!existing.Contains(value)) return value;
        }
        throw new InvalidOperationException("تعذر توليد باركود فريد");
    }
    public static string Bits(string value)
    {
        if (!IsValid(value)) throw new ArgumentException("باركود EAN-13 غير صالح");
        var digits = value.Select(c => c - '0').ToArray(); var pattern = Parity[digits[0]]; var bits = new System.Text.StringBuilder("101");
        for (var i = 0; i < 6; i++) bits.Append(pattern[i] == 'L' ? L[digits[i + 1]] : G[digits[i + 1]]);
        bits.Append("01010");
        for (var i = 7; i < 13; i++) bits.Append(L[digits[i]].Select(c => c == '1' ? '0' : '1').Reverse().ToArray());
        return bits.Append("101").ToString();
    }
    public static Canvas CreateLabel(Item item, string storeName, double widthMm = 38, double heightMm = 25)
    {
        var width = widthMm / 25.4 * 96; var height = heightMm / 25.4 * 96;
        var canvas = new Canvas { Width = width, Height = height, Background = Brushes.White, FlowDirection = FlowDirection.RightToLeft };
        AddText(canvas, storeName, 0, 2, width, 7, true); AddText(canvas, item.Name, 0, 12, width, 6, false);
        var bits = Bits(item.Barcode); var quiet = 4.0; var unit = (width - quiet * 2) / bits.Length; var barHeight = height * .48;
        for (var i = 0; i < bits.Length; i++) if (bits[i] == '1') canvas.Children.Add(new Rectangle { Width = Math.Max(.6, unit), Height = barHeight, Fill = Brushes.Black, Tag = null }.Also(r => { Canvas.SetLeft(r, quiet + i * unit); Canvas.SetTop(r, 24); }));
        AddText(canvas, item.Barcode, 0, 25 + barHeight, width, 7, false, "Consolas");
        AddText(canvas, $"{item.RetailPrice:N2} ج.م", 0, height - 14, width, 8, true);
        return canvas;
    }
    private static void AddText(Canvas canvas, string text, double x, double y, double width, double size, bool bold, string font = "Cairo")
    {
        var block = new TextBlock { Text = text, Width = width, TextAlignment = TextAlignment.Center, FontSize = size, FontFamily = new FontFamily(font), FontWeight = bold ? FontWeights.Bold : FontWeights.Normal, TextTrimming = TextTrimming.CharacterEllipsis, Foreground = Brushes.Black };
        Canvas.SetLeft(block, x); Canvas.SetTop(block, y); canvas.Children.Add(block);
    }
    public static void PrintLabels(Item item, int count, double widthMm, double heightMm)
    {
        var dialog = new PrintDialog(); if (dialog.ShowDialog() != true) return;
        for (var i = 0; i < count; i++)
        {
            var label = CreateLabel(item, Database.Setting("storeName", "مؤسسة التاجر"), widthMm, heightMm);
            label.Measure(new Size(label.Width, label.Height)); label.Arrange(new Rect(0, 0, label.Width, label.Height)); label.UpdateLayout();
            dialog.PrintVisual(label, $"باركود {item.Name} — {i + 1}/{count}");
        }
    }
    private static T Also<T>(this T value, Action<T> action) { action(value); return value; }
}
