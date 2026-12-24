; ============================================================================
;  AL-TAJER PRO / التاجر برو — Windows installer (Inno Setup 6)
;  Build : ISCC.exe Installer\AlTajerPro.iss
;  Input : artifacts\AlTajerPro\AlTajerPro.exe  (self-contained, single file)
;  Output: artifacts\installer\AlTajerPro-Setup-1.0.0.exe
; ============================================================================

#define MyAppName "التاجر برو"
#define MyAppNameEn "AL-TAJER PRO"
#define MyAppVersion "1.0.0"
#define MyAppPublisher "م/ وائل الجمال - 01222355769"
#define MyAppExe "AlTajerPro.exe"
#define MyPayloadDir "..\artifacts\AlTajerPro"
#define MyOutputDir "..\artifacts\installer"

[Setup]
AppId={{236B1515-E9BC-42C6-BBA3-B057B16C475D}}
AppName={#MyAppNameEn} - {#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppNameEn} {#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL=https://wa.me/201222355769
AppSupportURL=https://wa.me/201222355769
AppUpdatesURL=https://github.com/waelsamir28/al-tajer-pro-cash/releases
VersionInfoVersion=1.0.0.0
VersionInfoCompany={#MyAppPublisher}
VersionInfoDescription={#MyAppNameEn} setup
VersionInfoProductName={#MyAppNameEn}
VersionInfoProductVersion={#MyAppVersion}

; --- fast, admin-free installation by default ------------------------------
DefaultDirName={autopf}\AlTajerPro
DefaultGroupName={#MyAppNameEn} - {#MyAppName}
DisableDirPage=auto
DisableProgramGroupPage=yes
DisableWelcomePage=yes
AllowNoIcons=yes
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
UsePreviousAppDir=yes

; --- payload compression (small download, quick install) -------------------
Compression=lzma2/max
SolidCompression=yes
LZMAUseSeparateProcess=yes

; --- platform --------------------------------------------------------------
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0

; --- safety / look ---------------------------------------------------------
CloseApplications=force
RestartApplications=no
UninstallDisplayIcon={app}\{#MyAppExe}
UninstallDisplayName={#MyAppNameEn} - {#MyAppName} {#MyAppVersion}
SetupIconFile=AlTajerPro.ico
OutputDir={#MyOutputDir}
OutputBaseFilename=AlTajerPro-Setup-{#MyAppVersion}
WizardStyle=modern
ShowLanguageDialog=no

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "{#MyPayloadDir}\{#MyAppExe}"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\docs\user-guide.html"; DestDir: "{app}"; DestName: "UserGuide.html"; Flags: ignoreversion skipifsourcedoesntexist
Source: "..\AlTajerPro\Fonts\OFL.txt"; DestDir: "{app}"; DestName: "Fonts-OFL.txt"; Flags: ignoreversion skipifsourcedoesntexist

[Icons]
Name: "{group}\{#MyAppNameEn} - {#MyAppName}"; Filename: "{app}\{#MyAppExe}"; IconFilename: "{app}\{#MyAppExe}"
Name: "{group}\إصلاح قاعدة البيانات (Repair)"; Filename: "{app}\{#MyAppExe}"; Parameters: "--repair"; IconFilename: "{app}\{#MyAppExe}"
Name: "{group}\دليل الاستخدام"; Filename: "{app}\UserGuide.html"; Flags: skipifsourcedoesntexist
Name: "{group}\{cm:UninstallProgram,{#MyAppNameEn}}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#MyAppNameEn} - {#MyAppName}"; Filename: "{app}\{#MyAppExe}"; IconFilename: "{app}\{#MyAppExe}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#MyAppExe}"; Description: "تشغيل {#MyAppName} / Start AL-TAJER PRO"; Flags: nowait postinstall skipifsilent

[Registry]
Root: HKCU; Subkey: "Software\AlTajerPro"; ValueType: string; ValueName: "InstallPath"; ValueData: "{app}"; Flags: uninsdeletekeyifempty
Root: HKCU; Subkey: "Software\AlTajerPro"; ValueType: string; ValueName: "Version"; ValueData: "{#MyAppVersion}"; Flags: uninsdeletekeyifempty

; Business data (database, backups, documents) is never removed by the uninstaller.
