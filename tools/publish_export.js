const fs = require("node:fs");
const path = require("node:path");

// Encode into a fresh sibling directory, so a failed export cannot overwrite
// the previous result and the final rename stays on the same volume.
function publishExport(outputPath, render) {
  const target = path.resolve(outputPath);
  const parent = path.dirname(target);
  fs.mkdirSync(parent, { recursive: true });
  const staging = fs.mkdtempSync(path.join(parent, ".sop-export-"));
  const draft = path.join(staging, path.basename(target));
  try {
    render(draft);
    if (!fs.existsSync(draft) || !fs.statSync(draft).isFile() || fs.statSync(draft).size === 0) {
      throw new Error(`Export did not produce a non-empty file: ${outputPath}`);
    }
    fs.renameSync(draft, target);
  } finally {
    try {
      fs.rmSync(staging, { recursive: true, force: true, maxRetries: 3 });
    } catch (error) {
      // A locked temporary file must not hide the rendering error.
      console.warn(`Could not remove export staging directory: ${error.message}`);
    }
  }
}

module.exports = { publishExport };
