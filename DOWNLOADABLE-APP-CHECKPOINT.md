# DOWNLOADABLE APP — CHECKPOINT (branch downloadable-app, off wave-line 98a0bc8)

Status: IN PROGRESS — updated as the build moves. Nothing poured by this crew.

## OWNER REDIRECT (Nov 22 2026 ~15:40 EST) — supersedes the brief where they differ
Hans: "give me the downloadable with everything in it, as much detail as
possible." Binding changes, applied:
- **All SIX worlds are in the app, TEST included** (labelled TEST in plain
  sight). The brief's five-worlds/TEST-excluded shape is superseded.
- **Nothing stripped, trimmed or placeholdered to save size.** Build config:
  minify OFF, resource shrinking OFF (never enabled), icon art at full
  resolution from the game's own 512px mark. No packaging limit has forced
  any cut; if one ever does, the order is STOP and report here, never cut
  silently.
- **Detail:** the shell imposes NO caps — no pixel-ratio limit, no quality
  reduction, no asset downscaling. Each world presents exactly as poured,
  at the highest detail the device sustains, governed by the game's own
  detail dials. (The game's DEFAULT dial position is a game-side setting;
  changing it is outside this packaging pass and is flagged here for the
  coordinator rather than done silently.)
- What "everything in it" means for this game, stated plainly: The Unbound
  is server-backed — six separate world deployments, server functions and
  the colony database behind them. There is no offline copy of that to
  bundle; a zipped-up client with no backend would be a dead shell, the
  opposite of "everything in it". The app therefore opens each world IN
  FULL from its live deployment inside the app — every surface, the
  complete asset set, exactly as poured — and content pours reach the app
  the moment they land. The small APK size is the shell's honesty, not a
  stripped game.

## Gradle fight — RESOLVED (Nov 22 ~16:20)
- ROOT CAUSE (proven with minimal socket pairs + strace): this sandbox's
  netstack corrupts IPv4-mapped-IPv6 loopback connects. A JVM connecting
  to "127.0.0.1" issues connect() on an AF_INET6 socket to
  ::ffff:127.0.0.1 — and that connection silently goes nowhere: the peer
  never accepts, the client reads a phantom byte, or the stream breaks
  (broken pipe in the worker error files). Blocking C and Python clients
  reach JVM servers perfectly on any port; JVM clients fail on every
  port; `-Djava.net.preferIPv4Stack=true` fixes the JVM client outright.
  Every Gradle handshake (daemon registry, daemon, worker daemons) is
  JVM-to-JVM loopback TCP — hence "daemon disappeared", "Never received
  a connection from Gradle Worker Daemon 1", and the rest.
- FIX IN FORCE: `JAVA_TOOL_OPTIONS='-Djava.net.preferIPv4Stack=true'`
  for the whole build (a plain -D on the client does NOT reach worker
  JVMs; JAVA_TOOL_OPTIONS does), plus
  `systemProp.java.net.preferIPv4Stack=true` in ~/.gradle/gradle.properties.
  The long-failing :capacitor-android:compileReleaseJavaWithJavac now
  builds. Full recipe: app-shell/build-apk.sh.
- Also in force from earlier rounds: egress proxy resets Java-client
  HTTPS tunnels (curl/npm pass) → dependencies curl-fetched into a local
  Maven repo (~/workspace/tools/android/m2) via a user-level init script,
  Gradle --offline; GradleMain launched in-process from the pre-seeded
  8.11.1 distribution (GRADLE_USER_HOME pinned to /home/hatch/.gradle).
  The dependency graph is fully harvested (~60 modules + runtime graph).
- The full release build (assembleRelease + bundleRelease) is RUNNING
  with this fix as of ~16:20 EST; results land below when it finishes.

## Shape (per brief, settled decisions — not re-decided)
- One app, "The Unbound", Capacitor wrap, Android only. Package id:
  `com.theunboundgame.app`. Version: versionName 1.0.0 / versionCode 1.
- Remote-load shell: the app's local front door lists all six worlds
  (mirroring src/game/servers.ts); picking one loads that world's live site
  inside the app WebView. This matches how the game already works — worlds
  are separate deployments and players already travel by URL (portal hub).
  Consequence, stated honestly: ordinary content pours reach the app
  immediately (it loads the live sites); a native-shell change is what
  forces a re-download, and the version line says so.
- The six worlds in the app:
  - Watchers — The Shattered Academies — https://theunboundgame.com
  - Draconians — The Ashen Wastes — https://the-unbound-draconians.vercel.app (TEST, labelled)
  - Grays — The Gray Enclaves — https://grays.theunboundgame.com
  - Nephilim — The Highlands — https://nephilim.theunboundgame.com
  - Annunaki — The Gilded Courts — https://annunaki.theunboundgame.com
  - Ashtar — The Accord — https://ashtar.theunboundgame.com
- Payments untouched: no Play Billing, Xsolla stays as-is. Xsolla hosts are on
  the WebView allow-navigation list so a top-level paystation redirect stays
  in-app; an actual purchase drive is NOT VERIFIED (see proof legs).
- Update check: front door fetches https://theunboundgame.com/app-version.json
  (ships in site/public with the download page batch); a newer versionCode
  shows one line + a door to https://theunboundgame.com/download. A failed
  fetch stays silent.

## Toolchain (installed this pass, outside the repo)
- Temurin JDK 21.0.13.1 at ~/workspace/tools/android/jdk
- Android SDK at ~/workspace/tools/android/sdk: platform-tools (adb 1.0.41),
  platforms/android-35, build-tools/35.0.0, licenses pre-accepted.
- NOTE: sdkmanager cannot fetch through this box's egress proxy (JDK proxy
  tunneling throws NoSuchElementException). Packages were installed from the
  official dl.google.com zips by hand. Field-logged.

## Signing key
- Location ONLY: ~/workspace/.secure/the-unbound-release.keystore
  (password in ~/workspace/.secure/the-unbound-keystore-password.txt, dir 700,
  files 600; never in the repo, never in chat). Alias: unbound.
  RSA 4096, valid to April 2054.
- SHA-256 fingerprint (public, safe):
  0D:F9:E2:3D:CE:7A:FF:51:09:34:5E:3C:2B:85:75:FB:47:AB:5E:03:F7:83:75:42:09:1E:8E:1E:D9:37:08:12

## Deliverables — ALL LANDED (Nov 22 ~16:35 EST)
- [x] App shell (app-shell/ on this branch): front door + Capacitor config
- [x] APK built + verified (package id / version / signature — below)
- [x] AAB built: app-shell/android/app/build/outputs/bundle/release/app-release.aab
      (3,313,549 bytes — kept for a later Play listing on Hans's word)
- [x] Final APK at stable path: **~/workspace/your_files/the-unbound.apk**
      3,491,741 bytes · sha256 b5d66353079108a30e648fc9ac9b0d62331ad13647cab74cc2c2d6aa42eb331f
- [x] /download page (site/src/routes/download.tsx) banked on this branch
- [x] app-version.json in site/public
- [x] APK copy in site/public/the-unbound.apk (so the page's button works the
      day the batch pours — dedup by sha means it uploads once per project)
- Rebuild recipe (box-proven): `bash app-shell/build-apk.sh` — cap sync +
  in-process GradleMain, JAVA_TOOL_OPTIONS IPv4 fix, --offline local repo.

## Proof legs (graded honestly)
- APK identity: aapt badging — package `com.theunboundgame.app`,
  versionCode 1, versionName 1.0.0, label "The Unbound". ✔
- Signature: apksigner verify — Verifies (v1 + v2 schemes); signer cert
  SHA-256 0df9e23d…370812 == the keystore fingerprint above, exact match. ✔
- Six worlds inside the APK: assets/public/index.html extracted from the
  final APK lists all six world URLs incl. the-unbound-draconians.vercel.app
  with its "TEST world" label. The final build ran `cap sync` first
  (build-apk.sh), so the six-world door — not the earlier five-world one —
  is what shipped. ✔
- Game-side gates for the site changes (download page + app-version.json):
  vite build ✔ (download route in the generated route tree); typecheck
  GUARD OK at exactly 78; `bun test src` — 21 fail names, ZERO new vs the
  fails-9c2866a.txt baseline (10 baseline names did not fail this run). ✔
- Emulator install: NOT REACHED — no emulator package, no system images,
  no /dev/kvm on this box. Hans's phone install is the proof.
- In-app drive (world pick → world loads → play): NOT REACHED — follows
  from the emulator leg; Hans's install on the moto g play 2026 is the
  first drive.
- Xsolla purchase inside the app: NOT VERIFIED — hosts are allow-listed
  for in-app navigation; an actual purchase drive awaits the phone.

## WINDOWS PC DOWNLOADABLE — BUILT (Nov 23 2026 ~17:41 EST)

Hans ordered it twice Nov 23 ("right after this pour's done then start
the PC"); the fleet went uniform on build eab54d7 and this build followed
the DONE line. Same shape as Android: one shell, "The Unbound", all six
worlds on the local front door, each loaded live in full.

- Shell: Electron 33.4.11 in `windows-shell/` (this worktree) — main.js +
  the Android front door (www/index.html + icon.png) carried over
  unchanged. Package identity mirrors Android: appId
  `com.theunboundgame.app`, version 1.0.0, productName "The Unbound".
- NO CAPS, per the standing detail order: the shell sets no pixel-ratio
  limit and no quality reduction; pages render at native resolution with
  the game's own highest detail settings (the game's default dial
  position itself stays a game-side setting — flagged on the Android
  pass, unchanged here).
- Navigation: game-family + Xsolla hosts stay in-app (paystation
  redirects included); anything else opens in the player's real browser.
  Menu carries Worlds (Alt+Home, back to the front door), Back/Forward,
  Reload, fullscreen (F11).
- Installer route — READ BEFORE REBUILDING: electron-builder's own NSIS
  finish step FAILS on this box ("wine is required" — its app-builder
  edits the installer stub's metadata via Wine, even with
  signAndEditExecutable:false; the 188 KB exe it leaves in dist/ is a
  dead stub, do not ship it). Working route: electron-builder produces
  `dist/win-unpacked` (complete), then `windows-shell/installer.nsi` is
  compiled with the LINUX makensis from the electron-builder cache
  (~/workspace/tools/electron-builder-cache/nsis/nsis-3.0.4.1/linux/
  makensis, NSISDIR pointed at the same tree). Installer icon converted
  from the game's own 512px mark (icon.ico, PIL). Per-user install
  ($LOCALAPPDATA\Programs\The Unbound), no admin, directory page,
  desktop + Start Menu shortcuts, uninstaller + HKCU uninstall entry.
  Rebuild: `npm install` (caches on the home disk), `npx
  electron-builder --win --dir`, then makensis on installer.nsi.
- DELIVERABLE: **~/workspace/your_files/the-unbound-setup.exe** —
  83,940,587 bytes · sha256
  b339bb031fd7b289b43653ba673d7ca2f5d0d405fd734867892e0f6aa7f0c456
  (also at windows-shell/dist/the-unbound-setup.exe).

### Windows proof legs (graded honestly)
- Installer compiles complete: `file` reads PE32 (GUI), Nullsoft
  Installer self-extracting archive, 5 sections; embedded version
  strings read ProductName/FileDescription "The Unbound", v1.0.0. ✔
- Payload verified before wrapping: app.asar lists main.js,
  package.json, www/index.html, www/icon.png; all six world URLs grep
  present in the packaged front door (theunboundgame.com + TEST's
  vercel.app + the four race subdomains). ✔
- Unsigned: no Windows code-signing certificate exists for the project;
  SmartScreen will warn on first run ("More info → Run anyway") until
  one does. Stated, not hidden.
- The app .exe inside still carries the default Electron icon (the
  installer and shortcuts wear the game's mark; the binary's own icon
  edit is the Wine step this box can't run).
- Install-and-launch on a real Windows machine: NOT REACHED — no
  Windows machine or Wine on this box. Hans's install on his Lenovo is
  the first proof, same as the APK's phone leg.
- Xsolla purchase inside the Windows shell: NOT VERIFIED — hosts are
  allow-listed in-app; the drive awaits the install.

### Windows installer REBUILT — v1.0.1 (Nov 25 2026, Hans's direct order)

Rebuilt from the same shell source by the proven route (npm install →
`electron-builder --win --dir` → Linux makensis on installer.nsi;
electron-builder's own NSIS finish NOT used). Shell version bumped
1.0.0 → **1.0.1** in package.json and in installer.nsi's version keys
(VIProductVersion/FileVersion 1.0.1.0, ProductVersion + uninstall
DisplayVersion 1.0.1) so the new build is distinguishable from Nov 23.
Shell content otherwise unchanged — the game is not in the installer;
the shell loads each world's live deployment.

- DELIVERABLE: **~/workspace/your_files/the-unbound-setup.exe** —
  83,844,868 bytes · sha256
  3ea6b6fc6bae5bfd12f7f8167d2d56170eab8d15079a9e6bddde180f267c57ca
  (also at windows-shell/dist/the-unbound-setup.exe; identical hash).
  Replaces the Nov 23 build (83,940,587 bytes, sha256 b339bb03…).
- Verification (all pass):
  - `file`: PE32 executable (GUI), Nullsoft Installer self-extracting
    archive, 5 sections. ✔
  - Embedded version strings read "The Unbound", FileVersion 1.0.1.0,
    ProductVersion 1.0.1. ✔
  - Packaged app.asar lists main.js, package.json, www/index.html,
    www/icon.png; packaged package.json version reads 1.0.1. ✔
  - All six world URLs grep present in the packaged front door
    (theunboundgame.com, the-unbound-draconians.vercel.app, grays /
    nephilim / annunaki / ashtar .theunboundgame.com). ✔
- Still NOT REACHED, unchanged from Nov 23: install-and-launch on a
  real Windows machine (Hans's Lenovo install is the first proof) and
  the in-app Xsolla purchase drive. Installer remains unsigned —
  SmartScreen will warn on first run until a certificate exists.
