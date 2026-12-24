# Cairo embedded resource

Run `pwsh ./Get-CairoFont.ps1` before a local build. GitHub Actions performs this step automatically and downloads the official variable Cairo font from the Google Fonts repository, saving it as `Cairo-Regular.ttf`, together with its SIL Open Font License. The `.csproj` includes the TTF as a WPF `Resource`, and `App.xaml` enforces that family across the RTL interface.
