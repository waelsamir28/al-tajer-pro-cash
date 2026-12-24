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
            Progress.BeginAnimation(WidthProperty, new DoubleAnimation(0, 510, new Duration(TimeSpan.FromSeconds(5))) { EasingFunction = new QuadraticEase { EasingMode = EasingMode.EaseInOut } });
            BeginAnimation(OpacityProperty, new DoubleAnimationUsingKeyFrames { KeyFrames = { new LinearDoubleKeyFrame(1, KeyTime.FromTimeSpan(TimeSpan.FromSeconds(4.6))), new LinearDoubleKeyFrame(0, KeyTime.FromTimeSpan(TimeSpan.FromSeconds(5))) } });
        };
    }
}
