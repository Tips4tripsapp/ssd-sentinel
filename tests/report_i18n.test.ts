import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

test("report translations cover only the local helper calls, not runtime strings", async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "report-i18n-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const rust = path.join(root, "src-tauri", "src");
  fs.mkdirSync(rust, { recursive: true });
  const tools = path.join(root, "tools");
  fs.mkdirSync(tools);
  for (const file of ["gen_backend_i18n.mjs", "backend_i18n_manual.mjs"]) {
    fs.copyFileSync(path.join("tools", file), path.join(tools, file));
  }
  fs.writeFileSync(path.join(rust, "report.rs"), `
pub fn render_html_report(en: bool) {
    let t = |tr: &'static str, en_s: &'static str| crate::i18n::pick(en, tr, en_s);
    t("Güç Döngüsü", "Power Cycles");
    t(
        "Çok satırlı etiket",
        "Multiline label",
    );
    t("Alan", "Attribute");
    let missing = "Çevrilmemiş";
    let (t,) = (|tr: &'static str, _: &'static str| tr,);
    t("İlgisiz", "Unrelated");
}

fn other() {
    t("Güç Döngüsü", "Unrelated");
}
`);
  const generator = await import(pathToFileURL(path.join(tools, "gen_backend_i18n.mjs")).href);
  const pairs = generator.collectRustPairs();
  assert.equal(pairs.get("Güç Döngüsü"), "Power Cycles");
  assert.equal(pairs.get("Çok satırlı etiket"), "Multiline label");
  assert.equal(pairs.has("İlgisiz"), false);
  assert.deepEqual(generator.rustTurkishLiterals().map((entry: string[]) => entry[2]), [
    "Çevrilmemiş", "İlgisiz", "Güç Döngüsü",
  ]);
  assert.equal(new Map(generator.buildPairs()).has("Alan"), false);
});
