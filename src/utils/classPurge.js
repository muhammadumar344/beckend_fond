// src/utils/classPurge.js
// ════════════════════════════════════════════════════════════
// SINF / GURUH O'CHIRILGANDA UNGA TEGISHLI HAMMA NARSA HAM.
//
// ⚠️ NEGA KERAK: o'chirish ikki joyda (Fond — `deleteClass`,
//    LC — `deleteGroup`) ikki xil yozilgan edi va ikkalasi ham
//    chala edi:
//      · `deleteClass` jadvalni O'CHIRMASDI — yo'q guruhning
//        darsi ustoz va xonani abadiy band qilib turardi
//      · uy vazifasi, qo'shimcha guruhga yozilish va ota-ona
//        bog'lanishi ikkala joyda ham egasiz qolardi — o'chirilgan
//        sinf ota-onasiga xabar ketaverardi
//
// ⚠️ ODATDAGI YO'L — ARXIV (`archivedAt`). Bu yerga faqat adashib
//    ochilgan sinf keladi va undan iz qolmasligi kerak.
//
// ⚠️ Yangi modelda `ref: "Class"` bo'lsa, shu ro'yxatga ham
//    qo'shing — `test/classPurge.test.js` papkani o'zi
//    skanerlaydi (`studentPurge` bilan bir xil qoida).
// ════════════════════════════════════════════════════════════

const mongoose = require("mongoose");
const studentPurge = require("./studentPurge");

// [model nomi, sinfni ko'rsatuvchi maydon]
const OWNED = [
  ["MonthlyPayment", "class"],
  ["Expense", "class"],
  ["Schedule", "class"],
  ["Attendance", "class"],
  ["Grade", "class"],
  ["Homework", "class"],
  ["HomeworkResult", "class"],
  ["Enrollment", "class"],
  ["TelegramParent", "classId"],
];

// Sinfga ishora qiladi, lekin sinf bilan birga O'CHMAYDI
const KEPT = {
  // O'quvchilar alohida bosqichda, bog'liq yozuvlari bilan
  Student: "purgeClass o'zi o'chiradi",
  // `requestedClass` — faqat "qaysi havola orqali kelgan" degan
  // belgi. Ota-onaning boshqa sinfdagi farzandi bo'lishi mumkin;
  // shu sinf o'quvchilariniki esa studentPurge bilan ketadi.
  StudentLink: "o'quvchi orqali o'chadi",
};

/**
 * @param {string|ObjectId} classId
 * @returns {Promise<void>}
 */
async function purgeClass(classId) {
  const Student = mongoose.models.Student;
  const ids = await Student.find({ class: classId }).distinct("_id");

  // ⚠️ `$in` bilan — har o'quvchi uchun alohida so'rov emas
  if (ids.length) await studentPurge.purgeStudent({ $in: ids });

  for (const [name, field] of OWNED) {
    const Model = mongoose.models[name];
    if (Model) await Model.deleteMany({ [field]: classId });
  }
  await Student.deleteMany({ class: classId });
}

module.exports = { purgeClass, OWNED, KEPT };
