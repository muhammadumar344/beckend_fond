// test/telegramGroup.test.js
// ════════════════════════════════════════════════════════════
// Ota-onalar guruhi va "Eslatma yuborish" tugmasi.
//
// ⚠️ Ikkalasi ham JIM buzilgan edi:
//    · bitta ustoz eslatma tugmasini bossa, xabar boshqa
//      markazlarning ota-onalariga ham ketardi
//    · guruhni uzadigan joy yo'q edi, arxivdagi sinf esa
//      guruhni abadiy ushlab turardi
// Bazaga ulanmaydi — model metodlari vaqtincha almashtiriladi.
// ════════════════════════════════════════════════════════════

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const Class = require("../src/models/Class");
const svc = require("../src/services/telegramGroupLink");

const TEACHER = "64b000000000000000000001";
const OTHER = "64b000000000000000000002";
const CLS = "64b0000000000000000000aa";
const OLD = "64b0000000000000000000bb";
const TOKEN = "a".repeat(48);

/** `Class.findOne(...).select(...)` zanjirini taqlid qiladi */
const query = (value) => ({ select: () => Promise.resolve(value) });

const withStubs = async (stubs, fn) => {
  const saved = {};
  for (const k of Object.keys(stubs)) {
    saved[k] = Class[k];
    Class[k] = stubs[k];
  }
  try {
    return await fn();
  } finally {
    Object.assign(Class, saved);
  }
};

const fakeBot = () => {
  const sent = [];
  return { sent, sendMessage: async (id, text) => sent.push(text) };
};
const groupMsg = { chat: { id: -100, type: "supergroup", title: "9-A ota-onalari" } };

const bind = async (conflict) => {
  const calls = { released: null, bound: null };
  const bot = fakeBot();
  await withStubs(
    {
      findOne: (q) =>
        query(q.telegramGroupLinkTokenHash ? { _id: CLS, name: "10-A", teacher: TEACHER } : conflict),
      updateOne: async (q, u) => { calls.released = { q, u }; },
      findOneAndUpdate: (q, u) => { calls.bound = u; return query({ _id: CLS, name: "10-A" }); },
    },
    () => svc.bindGroupFromStart(bot, groupMsg, TOKEN),
  );
  return { ...calls, sent: bot.sent };
};

test("arxivdagi O'Z sinfi guruhni bo'shatadi va yangi sinf ulanadi", async () => {
  const r = await bind({ _id: OLD, teacher: TEACHER, archivedAt: new Date() });
  assert.equal(String(r.released.q._id), OLD);
  assert.ok(r.released.u.$unset.telegramGroupChatId);
  assert.equal(r.bound.$set.telegramGroupChatId, "-100");
  assert.ok(r.bound.$set.telegramGroupLinkedAt instanceof Date);
});

test("⚠️ BOSHQA ustozning guruhi — arxivda bo'lsa ham tegilmaydi", async () => {
  const r = await bind({ _id: OLD, teacher: OTHER, archivedAt: new Date() });
  assert.equal(r.released, null);
  assert.equal(r.bound, null);
  assert.match(r.sent[0], /boshqa sinfga ulangan/);
});

test("faol sinfga ulangan guruh qayta ulanmaydi", async () => {
  const r = await bind({ _id: OLD, teacher: TEACHER, archivedAt: null });
  assert.equal(r.bound, null);
});

test("havola bilan birga guruhga yoziladigan buyruq ham qaytadi", async () => {
  const doc = { _id: CLS, name: "9-A", save: async () => {} };
  const r = await withStubs({ findOne: () => query(doc) }, () =>
    svc.createGroupLink({ teacherId: TEACHER, classId: CLS, botUsername: "TestBot" }),
  );
  assert.match(r.command, /^\/start@TestBot grp_[a-f0-9]{48}$/);
  // Bot aynan shu shaklni taniydi (bot.js dagi shablon)
  assert.match(r.command, /^\/start(?:@\w+)?\s+grp_([a-f0-9]{48})\s*$/i);
  assert.ok(r.link.endsWith(r.command.split(" ")[1]));
});

test("uzish faqat o'z sinfida va kutilayotgan havolani ham bekor qiladi", async () => {
  let seen;
  await withStubs(
    { findOneAndUpdate: (q, u) => { seen = { q, u }; return query({ _id: CLS }); } },
    () => svc.unlinkGroup({ teacherId: TEACHER, classId: CLS }),
  );
  assert.equal(seen.q.teacher, TEACHER);
  assert.ok(seen.u.$unset.telegramGroupChatId);
  assert.ok(seen.u.$unset.telegramGroupLinkTokenHash);

  await assert.rejects(
    withStubs({ findOneAndUpdate: () => query(null) }, () =>
      svc.unlinkGroup({ teacherId: TEACHER, classId: CLS }),
    ),
    (e) => e.status === 404,
  );
});

// ── Eslatma tugmasi: faqat O'Z ota-onalari ──────────────────

test("⚠️ eslatma so'rovi direktor bilan cheklanadi", async () => {
  const targets = require("../src/utils/notifyTargets");
  const saved = targets.collectTargets;
  const seen = [];
  targets.collectTargets = async (f) => { seen.push(f); return []; };

  // Modul `collectTargets` ni yuklanishda oladi — toza nusxa kerak
  const file = require.resolve("../src/cron/reminderCron");
  const cached = require.cache[file];
  delete require.cache[file];
  const log = console.log;
  console.log = () => {};
  try {
    const { sendMonthlyReminders } = require(file);
    await sendMonthlyReminders({ directorId: TEACHER });
    await sendMonthlyReminders();
  } finally {
    console.log = log;
    targets.collectTargets = saved;
    if (cached) require.cache[file] = cached;
    else delete require.cache[file];
  }
  assert.deepEqual(seen, [{ directorId: TEACHER }, {}]);
});

const read = (f) => fs.readFileSync(path.join(__dirname, "../src", f), "utf8");

test("CRM tugmasi direktorni albatta uzatadi", () => {
  const src = read("controllers/telegramController.js");
  assert.match(src, /sendMonthlyReminders\(\{ directorId: req\.user\.id \}\)/);
  assert.doesNotMatch(src, /sendMonthlyReminders\(\)/);
});

// ── Bot guruhda jim ─────────────────────────────────────────

test("⚠️ shaxsiy oqimlar guruhda javob bermaydi", () => {
  const src = read("bot/bot.js");
  for (const h of ["handleHelp", "handleReset", "handleDigest", "handleContact", "handleMessage", "handleStart"]) {
    const at = src.lastIndexOf(`${h}(bot`);
    assert.ok(at > 0, `${h} topilmadi`);
    assert.match(
      src.slice(Math.max(0, at - 700), at),
      /isPrivate\(msg\)|chat\?\.type !== "private"/,
      `${h} guruhda ham ishlab ketadi`,
    );
  }
});

test("guruhni uzish route'ga ulangan", () => {
  assert.match(read("routes/teacher.js"), /router\.delete\("\/telegram\/group\/link", onlyTeacher, tgCtrl\.unlinkGroup\)/);
});
