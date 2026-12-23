; The installer (Inno Setup 6): for the player alone, no administrator.
;   ISCC.exe /DVersion=0.1.0 /DProgram=<the built mumecockpit.exe> /DAngle=<ANGLE's LICENSE> /O<out folder> setup.iss
; The player's own things (%APPDATA%\mumecockpit) are neither made nor taken away here.

#define Root "..\..\..\.."

[Setup]
AppId={{6B0D4C1E-5A43-4C86-9A55-7F2E1C93B0D7}
AppName=MUME Cockpit
AppVersion={#Version}
AppPublisher=MUME Cockpit
AppPublisherURL=https://mumecockpit.com
DefaultDirName={autopf}\MUME Cockpit
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
DisableProgramGroupPage=yes
DisableDirPage=auto
SetupIconFile=icon.ico
UninstallDisplayIcon={app}\icon.ico
WizardStyle=modern
Compression=lzma2
SolidCompression=yes
OutputBaseFilename=MUME-Cockpit-{#Version}-setup
; An app that is open is asked to end, and saves first (src/ending.rs).
CloseApplications=force
RestartApplications=no

[Tasks]
Name: desktop; Description: "A shortcut on the desktop"; Flags: unchecked

; (What is no longer in a new version goes with the old one.)
[InstallDelete]
Type: filesandordirs; Name: "{app}\assets"

[Files]
Source: "{#Program}"; DestDir: "{app}"; DestName: "mumecockpit.exe"; Flags: ignoreversion
Source: "icon.ico"; DestDir: "{app}"; Flags: ignoreversion
; What the app reads of the web's files (`paint::assets`).
Source: "{#Root}\public\fonts\*"; DestDir: "{app}\assets\fonts"; Flags: ignoreversion recursesubdirs
Source: "{#Root}\public\map\*"; DestDir: "{app}\assets\map"; Flags: ignoreversion recursesubdirs
Source: "{#Root}\public\portraits\*"; DestDir: "{app}\assets\portraits"; Flags: ignoreversion recursesubdirs
Source: "{#Root}\public\tokens\*"; DestDir: "{app}\assets\tokens"; Flags: ignoreversion recursesubdirs
Source: "{#Root}\LICENSE"; DestDir: "{app}"; DestName: "LICENSE.txt"; Flags: ignoreversion
Source: "{#Root}\THIRD_PARTY_NOTICES.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#Angle}"; DestDir: "{app}"; DestName: "LICENSE-ANGLE.txt"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\MUME Cockpit"; Filename: "{app}\mumecockpit.exe"; Parameters: "--cloud https://mumecockpit.com"; IconFilename: "{app}\icon.ico"
Name: "{autodesktop}\MUME Cockpit"; Filename: "{app}\mumecockpit.exe"; Parameters: "--cloud https://mumecockpit.com"; IconFilename: "{app}\icon.ico"; Tasks: desktop

[Run]
Filename: "{app}\mumecockpit.exe"; Parameters: "--cloud https://mumecockpit.com"; Description: "Start MUME Cockpit"; Flags: nowait postinstall skipifsilent
