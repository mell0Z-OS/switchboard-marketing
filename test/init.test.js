// init must print a lab.json row the root build will accept.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

function copyRepo() {
  const dir = mkdtempSync(join(tmpdir(), "lab-init-"));
  cpSync(ROOT, dir, {
    recursive: true,
    filter: (src) => !src.includes(`${sep}node_modules`) && !src.includes(`${sep}.git`),
  });
  return dir;
}

function run(dir, args) {
  return spawnSync(process.execPath, ["tools/init.mjs", ...args], { cwd: dir, encoding: "utf8" });
}

// Template-only: init refuses to run in an initialised app (no .template marker).
const IS_TEMPLATE = existsSync(join(ROOT, ".template"));

test("init refuses a row without access, and prints access when given", { skip: !IS_TEMPLATE && "template only" }, () => {
  const dir = copyRepo();
  try {
    const missing = run(dir, ["part-tracker", "Part Tracker"]);
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /--access public\|password\|sso/);

    const bad = run(dir, ["part-tracker", "Part Tracker", "--access", "open"]);
    assert.notEqual(bad.status, 0);
    assert.match(bad.stderr, /--access public\|password\|sso/);

    const ok = run(dir, ["part-tracker", "Part Tracker", "--access", "password"]);
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /"access": "password"/);
    assert.match(ok.stdout, /"status": "building"/);
    assert.match(ok.stdout, /"subdomain": "part-tracker"/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
