; The installer (Inno Setup 6): for the player alone, no administrator.
;   ISCC.exe /DVersion=0.1.0 /DProgram=<the built mumecockpit.exe> /DAngle=<ANGLE's LICENSE> /DLibraries=<licences.mjs's text> /O<out folder> setup.iss
; The program goes to the real account service by itself where it finds this installer's traces.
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

; (What a version before had, and what its own updates left: src/package.rs.)
[InstallDelete]
Type: filesandordirs; Name: "{app}\assets-*"
Type: files; Name: "{app}\mumecockpit.*.exe"

[UninstallDelete]
Type: filesandordirs; Name: "{app}\assets-*"
Type: files; Name: "{app}\mumecockpit.*.exe"
Type: files; Name: "{app}\mumecockpit.exe"
Type: filesandordirs; Name: "{app}\new~"
Type: files; Name: "{app}\update.zip"
Type: dirifempty; Name: "{app}"

[Files]
Source: "{#Program}"; DestDir: "{app}"; DestName: "mumecockpit.exe"; Flags: ignoreversion
Source: "icon.ico"; DestDir: "{app}"; Flags: ignoreversion
; What the app reads of the web's files (`paint::assets`).
Source: "{#Root}\public\fonts\*"; DestDir: "{app}\assets-{#Version}\fonts"; Flags: ignoreversion recursesubdirs
Source: "{#Root}\public\map\*"; DestDir: "{app}\assets-{#Version}\map"; Flags: ignoreversion recursesubdirs
Source: "{#Root}\public\portraits\*"; DestDir: "{app}\assets-{#Version}\portraits"; Flags: ignoreversion recursesubdirs
Source: "{#Root}\public\tokens\*"; DestDir: "{app}\assets-{#Version}\tokens"; Flags: ignoreversion recursesubdirs
Source: "{#Root}\LICENSE"; DestDir: "{app}"; DestName: "LICENSE.txt"; Flags: ignoreversion
Source: "{#Root}\THIRD_PARTY_NOTICES.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#Angle}"; DestDir: "{app}"; DestName: "LICENSE-ANGLE.txt"; Flags: ignoreversion
Source: "{#Libraries}"; DestDir: "{app}"; DestName: "libraries.txt"; Flags: ignoreversion

; (0.4.0 had notices and wrote here who they were from.)
[Registry]
Root: HKCU; Subkey: "Software\Classes\AppUserModelId\MUMECockpit.Desktop"; Flags: dontcreatekey uninsdeletekey

[Icons]
Name: "{autoprograms}\MUME Cockpit"; Filename: "{app}\mumecockpit.exe"; IconFilename: "{app}\icon.ico"
Name: "{autodesktop}\MUME Cockpit"; Filename: "{app}\mumecockpit.exe"; IconFilename: "{app}\icon.ico"; Tasks: desktop

[Run]
Filename: "{app}\mumecockpit.exe"; Description: "Start MUME Cockpit"; Flags: nowait postinstall skipifsilent

[Code]
function IsWindow(Window: HWND): Integer;
external 'IsWindow@user32.dll stdcall';

{ Asks each app that is open to end, by the window that listens for it (src/ending.rs), and waits: it saves first.
  `taskkill` asks only the windows that are seen, and one in a game answers with a question. Asked once each: a second time it ends at once. }
procedure EndApps();
var
  Window: HWND;
  Many, Waited: Integer;
begin
  for Many := 1 to 20 do begin
    Window := FindWindowByClassName('mumecockpit-ending');
    if Window = 0 then break;
    PostMessage(Window, 16, 0, 0);
    Waited := 0;
    while (IsWindow(Window) <> 0) and (Waited < 100) do begin
      Sleep(100);
      Waited := Waited + 1;
    end;
    { (The file is let go of a moment after the window.) }
    Sleep(500);
  end;
end;

procedure CurUninstallStepChanged(Step: TUninstallStep);
begin
  if Step = usUninstall then EndApps();
end;
