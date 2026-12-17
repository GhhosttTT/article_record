const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

function findChromeExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    process.env.GOOGLE_CHROME_SHIM,
    ...[process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA]
      .filter(Boolean)
      .map((dir) => path.join(dir, "Google", "Chrome", "Application", "chrome.exe")),
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"
  ];
  return candidates.find((file) => file && fs.existsSync(file)) || null;
}

// Keep export jobs independent of the user's running browser and profile.
function runHeadless(chrome, args) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "sop-chrome-"));
  try {
    return spawnSync(chrome, [
      "--headless", "--disable-gpu", "--no-first-run", "--disable-background-networking",
      "--user-data-dir=" + profile, ...args
    ], { encoding: "utf8", timeout: 90000 });
  } finally {
    try {
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
    } catch (error) {
      console.warn(`Could not remove the temporary Chrome profile: ${error.message}`);
    }
  }
}

module.exports = { findChromeExecutable, runHeadless };
