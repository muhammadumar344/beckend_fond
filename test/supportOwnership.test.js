// test/supportOwnership.test.js
// ════════════════════════════════════════════════════════════
// Qo'lda yozish — faqat O'Z markazining o'quvchisini.
//
// ⚠️ Baza kerak emas: modellarning so'rov metodlari almashtiriladi.
// ════════════════════════════════════════════════════════════
const test = require("node:test");
const assert = require("node:assert/strict");

const Student = require("../src/models/Student");
const Class = require("../src/models/Class");
const svc = require("../src/services/supportBooking");
const ctrl = require("../src/controllers/supportController");

const DIRECTOR = "64b000000000000000000001";
const STUDENT = "64b000000000000000000002";
const GROUP = "64b000000000000000000003";

const run = async ({ group }) => {
  const saved = [Student.findById, Class.findOne, svc.bookSlot];
  let booked = false;
  let asked = null;
  Student.findById = () => ({ select: async () => ({ name: "Ali", class: GROUP }) });
  Class.findOne = (q) => {
    asked = q;
    return { select: async () => group };
  };
  svc.bookSlot = async () => {
    booked = true;
    return { ok: true, booking: { save: async () => {} } };
  };
  const res = {
    code: 200,
    status(c) { this.code = c; return this; },
    json(b) { this.body = b; return this; },
  };
  try {
    await ctrl.createBooking(
      {
        user: { id: DIRECTOR, role: "teacher" },
        body: { studentId: STUDENT, teacherId: STUDENT, date: "2026-12-22", startTime: "10:00" },
      },
      res,
    );
  } finally {
    [Student.findById, Class.findOne, svc.bookSlot] = saved;
  }
  return { res, booked, asked };
};

test("begona markazning o'quvchisi yozilmaydi", async () => {
  const { res, booked, asked } = await run({ group: null });
  assert.equal(res.code, 404);
  assert.equal(booked, false, "yozuv yaratilib qolmasin");
  assert.equal(String(asked.teacher), DIRECTOR, "guruh direktor bo'yicha cheklansin");
});

test("o'z o'quvchisi yoziladi", async () => {
  const { res, booked } = await run({ group: { branch: null } });
  assert.equal(res.code, 201);
  assert.equal(booked, true);
});
