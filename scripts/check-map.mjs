// Checks that every path in `backticks` in docs/map.md exists (from the repo root, or as a suffix of a tracked file).
// "a/b|c/page.tsx" is a shorthand for several paths. Run: node scripts/check-map.mjs
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const files = execSync("git ls-files", {
  encoding: "utf8",
  maxBuffer: 1 << 26,
}).split("\n");
const text = readFileSync("docs/map.md", "utf8");
const missing = new Set();

function found(p) {
  if (existsSync(p)) return true;
  const dir = p.endsWith("/") ? p : p + "/";
  return files.some(
    (f) =>
      f.endsWith("/" + p) ||
      f.includes("/" + dir) ||
      f.startsWith(dir) ||
      f.startsWith(p),
  );
}

for (const [, raw] of text.matchAll(/`([^`]+)`/g)) {
  const token = raw.replace(/[?#].*$/, "");
  if (
    /[<…\s$]/.test(token) ||
    !/[/.]/.test(token) ||
    /^(node|pnpm)/.test(token)
  )
    continue;
  let paths = [token];
  if (token.includes("|")) {
    const first = token.indexOf("|");
    const dir = token.slice(0, token.lastIndexOf("/", first) + 1);
    const parts = token.slice(dir.length).split("|");
    const tailAt = parts[parts.length - 1].indexOf("/");
    const tail = tailAt >= 0 ? parts[parts.length - 1].slice(tailAt) : "";
    paths = parts.map(
      (p, i) =>
        dir +
        (i === parts.length - 1 && tailAt >= 0 ? p.slice(0, tailAt) : p) +
        tail,
    );
  }
  for (const p of paths) {
    if (p.startsWith("/")) continue; // URL routes, not files
    if (!found(p.replace(/\*.*$/, ""))) missing.add(p);
  }
}
if (missing.size) {
  console.error("Липсват в docs/map.md:\n" + [...missing].join("\n"));
  process.exit(1);
}
console.log("Всички пътища в docs/map.md съществуват.");
