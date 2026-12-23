// test/classPurge.test.js
// Sinf o'chirilganda unga tegishli HAMMA narsa ham.
//
// ⚠️ `deleteClass` jadvalni o'chirmasdi: yo'q guruhning darsi
//    ustoz va xonani abadiy band qilib turardi. Modellar papkasi
//    skanerlanadi — yangi model unutilsa test o'zi aytadi.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { OWNED, KEPT } = require("../src/utils/classPurge");
const SRC = path.join(__dirname, "../src");
const MODELS = path.join(SRC, "models");

test('`ref: "Class"` bor har bir model ro\'yxatda yoki izoh bilan istisno', () => {
  const listed = new Set(OWNED.map(([n]) => n));
  const missing = fs
    .readdirSync(MODELS)
    .filter((f) => f.endsWith(".js"))
    .map((f) => f.replace(/\.js$/, ""))
    .filter((n) => /ref:\s*["']Class["']/.test(fs.readFileSync(path.join(MODELS, `${n}.js`), "utf8")))
    .filter((n) => !listed.has(n) && !KEPT[n]);
  assert.deepEqual(missing, []);
});

test("ro'yxatdagi maydon modelda rostdan bor", () => {
  for (const [name, field] of OWNED) {
    const Model = require(path.join(MODELS, `${name}.js`));
    assert.ok(Model.schema.path(field), `${name}.${field} yo'q`);
  }
});

test("ikkala o'chirish yo'li ham bitta funksiyani chaqiradi", () => {
  for (const f of ["teacherController", "groupController"]) {
    const src = fs.readFileSync(path.join(SRC, "controllers", `${f}.js`), "utf8");
    assert.match(src, /await purgeClass\(/, `${f} purgeClass ni chaqirmaydi`);
  }
});
