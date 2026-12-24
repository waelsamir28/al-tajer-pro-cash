using System.Windows;
using System.Windows.Media.Animation;

namespace AlTajerPro.Views;

public partial class SplashWindow : Window
{
    public SplashWindow()
    {
        InitializeComponent();
        Loaded += (_, _) =>
        {
            // Indeterminate sweep: the app closes the splash as soon as SQLite is ready,
            // so startup is no longer a fixed multi-second wait.
            var sweep = new DoubleAnimation(0, 510, new Duration(TimeSpan.FromSeconds(0.9)))
            {
                AutoReverse = true,
                RepeatBehavior = RepeatBehavior.Forever,
                EasingFunction = new QuadraticEase { EasingMode = EasingMode.EaseInOut }
            };
            Progress.BeginAnimation(WidthProperty, sweep);
        };
    }

    public void CloseSmoothly()
    {
        var fade = new DoubleAnimation(0, new Duration(TimeSpan.FromMilliseconds(180)));
        fade.Completed += (_, _) => Close();
        BeginAnimation(OpacityProperty, fade);
    }
}
