; ============================================================================
;  AL-TAJER PRO / التاجر برو — Windows installer (Inno Setup 6)
;  Build:  ISCC.exe Installer\AlTajerPro.iss
;  Input :  artifacts\AlTajerPro\AlTajerPro.exe  (self-contained, single file)
;  Output:  artifacts\installer\AlTajerPro-Setup-1.0.0.exe
; ============================================================================

#define AppName "التاجر برو"
#define AppNameEn "AL-TAJER PRO"
#ifndef AppVersion
  #define AppVersion "1.0.0"
#endif
#define AppPublisher "م/ وائل الجمال - 01222355769"
#define AppExe "AlTajerPro.exe"
#define SourceDir "..\artifacts\AlTajerPro"
#define OutputDir "..\artifacts\installer"

[Setup]
AppId={{236B1515-E9BC-42C6-BBA3-B057B16C475D}}
AppName={#AppNameEn} - {#AppName}
AppVersion={#AppVersion}
AppVerName={#AppNameEn} {#AppVersion}
AppPublisher={#AppPublisher}
AppPublisherURL=https://wa.me/201222355769
AppSupportURL=https://wa.me/201222355769
AppUpdatesURL=https://github.com/waelsamir28/al-tajer-pro-cash/releases
VersionInfoVersion=1.0.0.0
VersionInfoCompany={#AppPublisher}
VersionInfoDescription={#AppNameEn} setup
VersionInfoProductName={#AppNameEn}
VersionInfoProductVersion={#AppVersion}

; --- fast, no-admin-by-default installation -------------------------------
DefaultDirName={autopf}\AlTajerPro
DefaultGroupName={#AppNameEn} - {#AppName}
DisableDirPage=auto
DisableProgramGroupPage=yes
DisableWelcomePage=yes
AllowNoIcons=yes
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
UsePreviousAppDir=yes

; --- payload compression (small download, quick install) ------------------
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
UninstallDisplayIcon={app}\{#AppExe}
UninstallDisplayName={#AppNameEn} - {#AppName} {#AppVersion}
SetupIconFile=AlTajerPro.ico
OutputDir={#OutputDir}
OutputBaseFilename=AlTajerPro-Setup-{#AppVersion}
WizardStyle=modern
ShowLanguageDialog=no
SetupLogging=yes
ChangesEnvironment=no

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "{#SourceDir}\{#AppExe}"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\docs\user-guide.html"; DestDir: "{app}"; DestName: "UserGuide.html"; Flags: ignoreversion isreadme skipifsourcedoesntexist
Source: "..\LICENSE"; DestDir: "{app}"; DestName: "LICENSE.txt"; Flags: ignoreversion skipifsourcedoesntexist
Source: "..\AlTajerPro\Fonts\OFL.txt"; DestDir: "{app}"; DestName: "Fonts-OFL.txt"; Flags: ignoreversion skipifsourcedoesntexist

[Icons]
Name: "{group}\{#AppNameEn} - {#AppName}"; Filename: "{app}\{#AppExe}"; IconFilename: "{app}\{#AppExe}"
Name: "{group}\إصلاح قاعدة البيانات (Repair)"; Filename: "{app}\{#AppExe}"; Parameters: "--repair"; IconFilename: "{app}\{#AppExe}"
Name: "{group}\دليل الاستخدام"; Filename: "{app}\UserGuide.html"; Flags: skipifsourcedoesntexist
Name: "{group}\{cm:UninstallProgram,{#AppNameEn}}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#AppNameEn} - {#AppName}"; Filename: "{app}\{#AppExe}"; IconFilename: "{app}\{#AppExe}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#AppExe}"; Description: "تشغيل {#AppName} / Start AL-TAJER PRO"; Flags: nowait postinstall skipifsilent

[Registry]
Root: HKCU; Subkey: "Software\AlTajerPro"; ValueType: string; ValueName: "InstallPath"; ValueData: "{app}"; Flags: uninsdeletekeyifempty
Root: HKCU; Subkey: "Software\AlTajerPro"; ValueType: string; ValueName: "Version"; ValueData: "{#AppVersion}"; Flags: uninsdeletekeyifempty

[UninstallDelete]
; Only the launcher folder is removed. Business data (database, backups, documents)
; stays untouched in %LocalAppData%\AlTajerPro\Data or <install>\Data.
Type: files; Name: "{app}\{#AppExe}.old"
