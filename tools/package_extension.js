const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const root = path.join(__dirname, "..");
const source = path.join(root, "extension");
const packageRoot = path.join(root, "dist", "package");
const name = "sop-recorder-mvp";

// Ship only extension runtime files. Browser metadata and local recordings stay out.
const files = [
  "manifest.json", "background.js", "content.js", "db.js", "shared/artifacts.js",
  "popup.html", "popup.css", "popup.js",
  "viewer.html", "viewer.css", "viewer.js", "viewer_artifacts.js"
];
const manifest = JSON.parse(fs.readFileSync(path.join(source, "manifest.json"), "utf8"));
if (manifest.manifest_version !== 3) throw new Error("manifest_version must be 3");
for (const resource of [
  manifest.background?.service_worker, manifest.action?.default_popup,
  ...manifest.web_accessible_resources.flatMap((group) => group.resources)
]) {
  if (!files.includes(resource)) throw new Error("Missing packaged resource: " + resource);
}

fs.mkdirSync(packageRoot, { recursive: true });
const work = fs.mkdtempSync(path.join(packageRoot, ".build-"));
const stage = path.join(work, name);
const archive = path.join(work, name + ".zip");
const previous = path.join(work, "previous");
let published = false;
const destination = path.join(packageRoot, name);
try {
  fs.mkdirSync(path.join(stage, "shared"), { recursive: true });
  for (const file of files) {
    fs.copyFileSync(path.join(source, file), path.join(stage, file));
  }

  // Windows ships bsdtar. GNU tar's -a option cannot create ZIP archives.
  const relativeArchive = path.relative(stage, archive);
  const options = { cwd: stage, encoding: "utf8" };
  let listing;
  if (process.platform === "win32") {
    execFileSync("tar", ["-a", "-cf", relativeArchive, ...files], options);
    listing = execFileSync("tar", ["-tf", relativeArchive], options);
  } else {
    execFileSync("zip", ["-X", "-q", "-9", relativeArchive, ...files], options);
    listing = execFileSync("unzip", ["-Z1", relativeArchive], options);
  }
  const entries = listing.trim().replaceAll("\\", "/").split(/\r?\n/);
  if (entries.length !== files.length || files.some((file) => !entries.includes(file))) {
    throw new Error("ZIP contents do not match the extension file list");
  }

  // Leave the previous exports intact until the replacement passes verification.
  const old = fs.lstatSync(destination, { throwIfNoEntry: false });
  if (old && !old.isDirectory()) throw new Error("Expected a directory at " + destination);
  if (old) fs.renameSync(destination, previous);
  let installed = false;
  try {
    fs.renameSync(stage, destination);
    installed = true;
    fs.renameSync(archive, destination + ".zip");
    published = true;
  } catch (error) {
    // An open Windows ZIP may deny replacement. Restore the matching directory.
    if (installed) fs.renameSync(destination, stage);
    if (old) fs.renameSync(previous, destination);
    throw error;
  }
  console.log("Packaged extension directory: " + destination);
  console.log("Packaged extension zip: " + destination + ".zip");
} finally {
  // Keep the backup for manual recovery if rollback itself failed.
  if (published || !fs.existsSync(previous)) {
    fs.rmSync(work, { recursive: true, force: true, maxRetries: 3 });
  }
}
