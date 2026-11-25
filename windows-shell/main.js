// The Unbound — Windows shell.
//
// Same shape as the Android app (see ../app-shell): a thin native shell
// whose local front door lists all six worlds; picking one loads that
// world's live deployment in full. The game is server-backed, so content
// pours reach this app the moment they land — only a shell change forces
// a re-download.
//
// The shell imposes NO caps: no pixel-ratio limit, no quality reduction,
// no asset downscaling. On PC hardware the game renders at the device's
// native resolution and its own highest detail settings — the engine
// revved, per the owner's standing direction for the PC version.
const { app, BrowserWindow, Menu, shell } = require("electron");
const path = require("path");

// Hosts that stay inside the app: the six worlds plus the Xsolla
// paystation family (same allow-list idea as the Android WebView, so a
// top-level paystation redirect never kicks the player out to a browser).
function staysInApp(url) {
  try {
    const h = new URL(url).hostname;
    return (
      h === "theunboundgame.com" ||
      h.endsWith(".theunboundgame.com") ||
      h === "the-unbound-draconians.vercel.app" ||
      h === "xsolla.com" ||
      h.endsWith(".xsolla.com")
    );
  } catch (e) {
    return false;
  }
}

let win = null;

function frontDoor() {
  if (win) win.loadFile(path.join(__dirname, "www", "index.html"));
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: "#070910",
    autoHideMenuBar: false,
    icon: path.join(__dirname, "www", "icon.png"),
    webPreferences: {
      // The shell loads remote game pages directly, like the Android
      // WebView does; no Node access is granted to any page.
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  // New-window requests (target=_blank / window.open): game and Xsolla
  // hosts load in-app; anything else goes to the player's real browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (staysInApp(url)) {
      win.loadURL(url);
    } else {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });

  // Top-level navigations away from the app family go external too —
  // except the front door's own world picks, which are in-family by
  // construction.
  win.webContents.on("will-navigate", (event, url) => {
    if (url.startsWith("file://")) return;
    if (!staysInApp(url)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  const menu = Menu.buildFromTemplate([
    {
      label: "The Unbound",
      submenu: [
        { label: "Worlds — front door", accelerator: "Alt+Home", click: frontDoor },
        { label: "Reload", accelerator: "CmdOrCtrl+R", click: () => win && win.webContents.reload() },
        { label: "Back", accelerator: "Alt+Left", click: () => win && win.webContents.canGoBack() && win.webContents.goBack() },
        { label: "Forward", accelerator: "Alt+Right", click: () => win && win.webContents.canGoForward() && win.webContents.goForward() },
        { type: "separator" },
        { label: "Toggle fullscreen", accelerator: "F11", click: () => win && win.setFullScreen(!win.isFullScreen()) },
        { type: "separator" },
        { role: "quit" },
      ],
    },
  ]);
  Menu.setApplicationMenu(menu);

  frontDoor();
}

app.whenReady().then(createWindow);

app.on("window-all-closed", () => app.quit());
app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
