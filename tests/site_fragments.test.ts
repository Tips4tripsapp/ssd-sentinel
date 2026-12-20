import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function fixture(t: { after: (fn: () => void) => void }): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sentinel-site-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const name of ["site", "docs/screenshots", "assets/sentinel.svg", "src-tauri/icons/128x128@2x.png", "src-tauri/icons/icon.ico", "tools/build_site.mjs", "node_modules/parse5", "node_modules/entities"]) {
    const dest = path.join(dir, name);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.cpSync(path.join(root, name), dest, { recursive: true });
  }
  return dir;
}

function edit(dir: string, page: string, before: string, after: string) {
  const file = path.join(dir, "site", page);
  const html = fs.readFileSync(file, "utf8");
  assert.ok(html.includes(before), `fixture is missing ${before}`);
  fs.writeFileSync(file, html.replace(before, after));
}

function build(dir: string) {
  return spawnSync(process.execPath, [path.join(dir, "tools/build_site.mjs")], { encoding: "utf8" });
}

test("site build validates same-page and directory fragments offline", (t) => {
  const dir = fixture(t);
  edit(dir, "index.html", "</body>", `<span id='bölüm'></span><a href="#b%C3%B6l%C3%BCm">section</a><span id="r&amp;d"></span><a href="#r%26d">entity</a><a href="#r&amp;d">entity-attribute</a><span id='a#b%'></span><a href="#a%23b%">mixed-percent</a><span id=plain></span><a href=#plain>unquoted</a><span id="nbsp&nbsp;"></span><a href="#nbsp&nbsp;">nbsp</a><script id="script-anchor">const example = 'href="#ghost"';</script><a href="#script-anchor">script</a><a href="  &#35;download  ">trimmed</a><span data-href="#ghost"></span><a href="https://example.invalid/#outside">external</a></body>`);
  const result = build(dir);
  assert.equal(result.status, 0, result.stderr);
});

test("site build identifies a missing same-page fragment", (t) => {
  const dir = fixture(t);
  edit(dir, "index.html", 'href="#download"', 'href="#no-download-here"');
  const result = build(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /index\.html/);
  assert.match(result.stderr, /#no-download-here/);
});

test("site build identifies a missing fragment on a directory target", (t) => {
  const dir = fixture(t);
  edit(dir, "faq/index.html", 'href="../#download"', 'href="../#missing-section"');
  const result = build(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /faq[/\\]index\.html/);
  assert.match(result.stderr, /\.\.\/#missing-section/);
});

test("site build still identifies a missing page with a fragment", (t) => {
  const dir = fixture(t);
  edit(dir, "faq/index.html", 'href="../#download"', 'href="../missing-page/#download"');
  const result = build(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /faq[/\\]index\.html/);
  assert.match(result.stderr, /\.\.\/missing-page\/#download/);
});


test("site build does not count comments or data-id attributes as IDs", (t) => {
  const dir = fixture(t);
  edit(dir, "index.html", "</body>", '<!-- <span id="phantom"></span> --><span data-id="phantom"></span><a href="#phantom">missing</a></body>');
  const result = build(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /#phantom/);
  assert.match(result.stderr, /index\.html/);
});


test("site build validates single-quoted links, excluding template contents", (t) => {
  const dir = fixture(t);
  edit(dir, "index.html", "</body>", "<template><span id='hidden'></span></template><a href = '#hidden'>missing</a></body>");
  const result = build(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /#hidden/);
  assert.match(result.stderr, /index\.html/);
});
