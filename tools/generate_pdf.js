const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { findChromeExecutable, runHeadless } = require("./chrome");
const { pathToFileURL } = require("node:url");
const { publishExport } = require("./publish_export");

const root = path.join(__dirname, "..");
const inputPath = process.argv[2] || path.join(root, "dist", "article.html");
const outputPath = process.argv[3] || path.join(root, "dist", "article.pdf");

if (!fs.existsSync(inputPath)) {
  const generated = spawnSync(process.execPath, ["tools/generate_artifacts.js"], { cwd: root, encoding: "utf8" });
  if (generated.status !== 0) {
    console.error(generated.stderr || generated.stdout || "Failed to generate article HTML before PDF export.");
    process.exit(generated.status || 1);
  }
}

if (!fs.existsSync(inputPath)) {
  console.error(`Article HTML not found: ${inputPath}`);
  process.exit(1);
}

const chrome = findChromeExecutable();
if (!chrome) {
  console.warn("Chrome not found. Install Chrome or set CHROME_PATH to enable PDF export.");
  process.exitCode = 2;
  process.exit();
}

try {
  publishExport(outputPath, (draft) => {
    const result = runHeadless(chrome, [
      `--print-to-pdf=${draft}`,
      pathToFileURL(inputPath).href
    ]);
    if (result.status !== 0) {
      throw new Error(result.stderr || result.stdout || result.error?.message || "Chrome PDF export failed.");
    }
  });
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

console.log(`Generated PDF: ${outputPath}`);
