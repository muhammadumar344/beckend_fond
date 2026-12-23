// test/sessionUser.test.js
// Kirish javobidagi foydalanuvchi — frontend shunga tayanadi.
//
// ⚠️ Maydon tushib qolsa XATO CHIQMAYDI: tanishuv oynasi har
//    kirishda chiqardi, xodim esa "Maktab fondi" bo'lib ko'rinardi.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (f) => fs.readFileSync(path.join(__dirname, "../src", f), "utf8");
const auth = read("controllers/authController.js");

test("har uch direktor va ikki xodim yo'li bitta yasovchidan o'tadi", () => {
  assert.equal(auth.match(/user: teacherSessionUser\(teacher\)/g).length, 3);
  assert.equal(auth.match(/user: await staffSessionUser\(staff\)/g).length, 2);
});

test("kerakli maydonlar bor", () => {
  const teacher = auth.slice(auth.indexOf("const teacherSessionUser"), auth.indexOf("const staffSessionUser"));
  const staff = auth.slice(auth.indexOf("const staffSessionUser"), auth.indexOf("const isDirectorClosing"));
  for (const f of ["tourCompleted", "institutionName", "institutionType", "onboardingCompleted"]) {
    assert.match(teacher, new RegExp(`${f}:`), `direktorda ${f} yo'q`);
  }
  for (const f of ["institutionName", "institutionType", "staffRole"]) {
    assert.match(staff, new RegExp(`${f}:`), `xodimda ${f} yo'q`);
  }
});

test("tur tugagani saqlanadigan joy bor", () => {
  assert.match(read("routes/teacher.js"), /router\.put\("\/tour", onlyTeacher, ctrl\.completeTour\)/);
  assert.ok(require("../src/models/Teacher").schema.path("tourCompleted"));
});
