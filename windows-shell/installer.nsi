; The Unbound — Windows installer (NSIS, per-user, no admin needed).
; Built by hand with the Linux makensis from the electron-builder cache
; because electron-builder's own NSIS finish step requires Wine on Linux
; (see DOWNLOADABLE-APP-CHECKPOINT.md, Windows section). The payload is
; electron-builder's win-unpacked output, unchanged.
Unicode true
SetCompressor /SOLID lzma

!include "MUI2.nsh"

Name "The Unbound"
OutFile "dist\the-unbound-setup.exe"
InstallDir "$LOCALAPPDATA\Programs\The Unbound"
RequestExecutionLevel user

VIProductVersion "1.0.1.0"
VIAddVersionKey "ProductName" "The Unbound"
VIAddVersionKey "FileDescription" "The Unbound — Windows app installer"
VIAddVersionKey "FileVersion" "1.0.1.0"
VIAddVersionKey "ProductVersion" "1.0.1"
VIAddVersionKey "LegalCopyright" "The Unbound"

!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Section "The Unbound" SecMain
  SetOutPath "$INSTDIR"
  File /r "dist\win-unpacked\*.*"

  WriteUninstaller "$INSTDIR\Uninstall The Unbound.exe"

  ; Uninstall entry (per-user, matches electron-builder's perMachine=false)
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\The Unbound" "DisplayName" "The Unbound"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\The Unbound" "DisplayVersion" "1.0.1"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\The Unbound" "DisplayIcon" "$INSTDIR\The Unbound.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\The Unbound" "UninstallString" "$\"$INSTDIR\Uninstall The Unbound.exe$\""
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\The Unbound" "Publisher" "The Unbound"

  CreateShortcut "$DESKTOP\The Unbound.lnk" "$INSTDIR\The Unbound.exe"
  CreateDirectory "$SMPROGRAMS\The Unbound"
  CreateShortcut "$SMPROGRAMS\The Unbound\The Unbound.lnk" "$INSTDIR\The Unbound.exe"
  CreateShortcut "$SMPROGRAMS\The Unbound\Uninstall The Unbound.lnk" "$INSTDIR\Uninstall The Unbound.exe"
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\The Unbound.lnk"
  Delete "$SMPROGRAMS\The Unbound\The Unbound.lnk"
  Delete "$SMPROGRAMS\The Unbound\Uninstall The Unbound.lnk"
  RMDir "$SMPROGRAMS\The Unbound"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\The Unbound"
  RMDir /r "$INSTDIR"
SectionEnd
