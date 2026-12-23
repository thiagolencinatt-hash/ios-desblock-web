import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const ROOT = process.cwd();
const IGNORED_DIRS = new Set(["node_modules", "dist", ".git", "coverage"]);
const TEXT_EXTS = new Set([
  ".js", ".mjs", ".cjs", ".ts", ".json", ".html", ".css",
  ".md", ".yml", ".yaml", ".svg", ".txt", ".gitignore",
]);

const CHECKS = [
  {
    name: "Local Windows user path",
    regex: /C:\\Users\\|C:\/Users\//gi,
  },
  {
    name: "Local macOS user path",
    regex: /\/Users\/[A-Za-z0-9._-]+\//g,
  },
  {
    name: "Local cloud/desktop path",
    regex: /\b(OneDrive|iCloudDrive)\b|(?:\\|\/)(Desktop|Escritorio|Downloads|Descargas)(?:\\|\/)/gi,
  },
  {
    name: "Personal email address",
    regex: /[A-Za-z0-9._%+-]+@(gmail|hotmail|outlook|yahoo|icloud|live|protonmail)\.[A-Za-z]{2,}/gi,
  },
  {
    name: "Common API key / token pattern",
    regex: /\b(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z\-_]{30,})\b/g,
  },
  {
    name: "Private webhook / local tunnel URL",
    regex: /https?:\/\/(localhost|127\.0\.0\.1|[a-z0-9-]+\.ngrok[a-z.-]*|discord\.com\/api\/webhooks)/gi,
  },
  {
    name: "External analytics / tracking script",
    regex: /(google-analytics\.com|googletagmanager\.com|hotjar\.com|segment\.io|mixpanel\.com|fonts\.googleapis\.com)/gi,
  },
];

function collectFilesViaGit() {
  try {
    const out = execSync("git ls-files", { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    const files = out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    if (files.length > 0) return files.map((f) => path.join(ROOT, f));
  } catch {
    // Fall back to filesystem scan when not yet initialized as a git repo.
  }
  return null;
}

function collectFilesFromFs(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFilesFromFs(full, acc);
    } else if (entry.isFile()) {
      acc.push(full);
    }
  }
  return acc;
}

function isTextFile(filePath) {
  const base = path.basename(filePath);
  if (base === ".gitignore" || base === "LICENSE") return true;
  return TEXT_EXTS.has(path.extname(filePath).toLowerCase());
}

const files = (collectFilesViaGit() ?? collectFilesFromFs(ROOT)).filter((filePath) => {
  const rel = path.relative(ROOT, filePath).replace(/\\/g, "/");
  // Skip the privacy scanner itself (contains regex definitions) and local-only ignored script
  if (rel === "scripts/audit-privacy.mjs" || rel === "scripts/generate-key.mjs") return false;
  return fs.existsSync(filePath) && isTextFile(filePath);
});

const findings = [];

for (const filePath of files) {
  const rel = path.relative(ROOT, filePath).replace(/\\/g, "/");
  const content = fs.readFileSync(filePath, "utf8");
  const lines = content.split(/\r?\n/);

  lines.forEach((line, idx) => {
    for (const check of CHECKS) {
      check.regex.lastIndex = 0;
      const match = check.regex.exec(line);
      if (match) {
        findings.push({
          file: rel,
          line: idx + 1,
          rule: check.name,
          sample: match[0],
        });
      }
    }
  });
}

if (findings.length > 0) {
  console.error(`[audit:privacy] FAILED — ${findings.length} finding(s) detected:`);
  for (const f of findings) {
    console.error(`  - ${f.file}:${f.line} [${f.rule}] -> ${f.sample}`);
  }
  process.exit(1);
}

console.log(`[audit:privacy] OK — ${files.length} file(s) scanned, 0 findings.`);
