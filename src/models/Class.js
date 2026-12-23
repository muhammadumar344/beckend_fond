// backend/src/models/Class.js
const mongoose = require("mongoose");

const classSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
  },
  teacher: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Teacher",
    required: true,
  },
  defaultAmount: {
    type: Number,
    required: true,
    min: 0,
  },
  plan: {
    type: String,
    enum: ["free", "pro", "premium"],
    default: "free",
  },

  // ✅ YANGI: Saytdan foydalanishdan OLDIN yig'ilgan pul
  // Misol: V sinf saytdan avval 300,000 so'm yig'gan bo'lsa, shu yerga kiriladi
  // Barcha hisobotlarda bu pul ham hisobga olinadi
  initialBalance: {
    type: Number,
    default: 0,
    min: 0,
  },

  // ✅ YANGI: Boshlang'ich balans kiritilgan sana (qaysi oy uchun ekanligi)
  initialBalanceNote: {
    type: String,
    default: "",
    trim: true,
  },

  branch: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Branch",
    default: null,
  },

  // ══════════════════════════════════════════════════════════
  // ✅ YANGI — FAQAT O'quv markazi (LC) rejimida ishlatiladi.
  // Fond (school) rejimida bular hech qachon to'ldirilmaydi (har doim
  // null qoladi) — chunki bitta director ilova ichida FAQAT bitta
  // rejimda bo'lishi mumkin (institutionType qulflangan, middleware/mode.js
  // orqali backend darajasida ham kafolatlanadi). Shu sabab bitta jadvalda
  // ikkala rejim maydonlari birga tursa ham, ular hech qachon aralashib
  // ketmaydi.
  // ══════════════════════════════════════════════════════════
  subject: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Subject",
    default: null,
  },
  assignedTeacher: {
    // Guruhga tayinlangan asosiy ustoz (Staff, Direktorning o'zi emas)
    type: mongoose.Schema.Types.ObjectId,
    ref: "Staff",
    default: null,
  },
  capacity: {
    // Guruhdagi maksimal o'quvchilar soni (ixtiyoriy)
    type: Number,
    default: null,
    min: 1,
  },

  // ── Arxiv ──────────────────────────────────────────────────
  //
  // ⚠️ NEGA `isActive` EMAS, `archivedAt`: o'quv yili tugaganda
  //    guruhni yopish kerak bo'ladi va "qachon yopilgan" degan
  //    savol hisobotda darhol chiqadi. Bulean bu javobni
  //    bermaydi.
  //
  // ⚠️ NEGA UMUMAN KERAK: ilgari yagona yo'l `deleteClass` edi va
  //    u sinf bilan birga BARCHA o'quvchi, to'lov va xarajatni
  //    o'chirardi. Ya'ni o'tgan yilni "yopish" uchun o'sha
  //    yilning butun moliyaviy tarixini yo'q qilish kerak edi.
  //
  // ⚠️ `null` — faol. Mongo'da `{ archivedAt: null }` maydoni
  //    umuman yo'q hujjatlarni ham topadi, shuning uchun eski
  //    sinflar avtomatik faol bo'lib qoladi (sxemadagi standart
  //    qiymat mavjud hujjatlarga tushmaydi — CLAUDE.md tuzog'i).
  archivedAt: {
    type: Date,
    default: null,
  },

  // ⚠️ OTA-ONALAR UCHUN OCHIQ HAVOLA.
  //    Sinf fondining butun muammosi ishonchda: pul
  //    ota-onalarniki, uni sinf rahbari yig'adi va har yili
  //    "qayerga ketdi?" degan gap chiqadi. Bu token bilan u
  //    bitta havola olib guruhga tashlaydi — ota-ona hech
  //    narsa o'rnatmaydi, ro'yxatdan o'tmaydi, botga
  //    ulanmaydi.
  //
  // ⚠️ ISM VA QARZDOR CHIQMAYDI. Sahifa faqat PULNI ko'rsatadi:
  //    qancha yig'ildi, nimaga sarflandi, qancha qoldi. Kim
  //    to'lamaganini ro'yxat qilib qo'yish — bolani sinf oldida
  //    sharmanda qilish, ya'ni foydadan ko'ra zarari ko'p.
  //
  // ⚠️ `sparse` SHART: token faqat havola ochgan sinflarda
  //    bo'ladi, qolganlarida maydon umuman yo'q. Sparse
  //    bo'lmasa `null` qiymatlar bir-biriga urilib, ikkinchi
  //    sinf ochilmay qolardi.
  //
  // ⚠️ `default: null` EMAS — `undefined`. MongoDB'ning `sparse`
  //    indeksi faqat MAYDONI YO'Q hujjatni tashlab ketadi;
  //    `null` esa oddiy qiymat kabi INDEKSLANADI. `default: null`
  //    bo'lsa har bir yangi sinfga aniq `null` yozilardi va
  //    IKKINCHI sinf yaratilganda `E11000 duplicate key` chiqib,
  //    sinf umuman ochilmasdi. Xato yaratish paytida chiqadi,
  //    ya'ni token bilan hech qanday bog'liq ko'rinmaydi.
  publicToken: {
    type: String,
    default: undefined,
    index: { unique: true, sparse: true },
  },

  // ⚠️ OTA-ONANI BOTGA ULASH tokeni. `publicToken` DAN ALOHIDA
  //    va bu ataylab — ikkalasining xavf darajasi boshqa:
  //      `publicToken` → pulni ko'rsatadi, ISM yo'q
  //      `parentToken` → shaxsni aniqlash oqimini boshlaydi
  //    Bittasini bekor qilish ikkinchisiga tegmasligi kerak.
  //
  // ⚠️ TOKENNING O'ZI HECH NARSA OCHMAYDI. U faqat "qaysi sinf"
  //    degan savolga javob beradi; kirish baribir telefon raqami
  //    yoki sinf rahbarining tasdig'i bilan ochiladi. Aks holda
  //    guruhga tarqagan havola bilan har kim istalgan bolani
  //    ochib olardi — eski botdagi aynan o'sha teshik.
  //
  // ⚠️ `publicToken` bilan bir xil sabab: `default: undefined`.
  parentToken: {
    type: String,
    default: undefined,
    index: { unique: true, sparse: true },
  },


  // Telegram ota-onalar guruhi bilan bog'lanish.
  // Token hash ko'rinishida saqlanadi va faqat 15 daqiqa amal qiladi.
  telegramGroupChatId: {
    type: String,
    default: undefined,
    index: { unique: true, sparse: true },
  },
  telegramGroupTitle: {
    type: String,
    default: undefined,
    trim: true,
  },
  // Qachon ulangan. Sayt shu orqali "yangi guruh ulandi" ni
  // eskisidan ajratadi: boshqa guruhga qayta ulashda `linked`
  // ikkala holatda ham `true` bo'ladi.
  telegramGroupLinkedAt: {
    type: Date,
    default: undefined,
  },
  telegramGroupLinkTokenHash: {
    type: String,
    default: undefined,
  },
  telegramGroupLinkExpiresAt: {
    type: Date,
    default: undefined,
  },

  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// ✅ Har bir so'rov direktor bo'yicha cheklanadi, filialli xodimlarda
// ustiga branch qo'shiladi — bitta compound indeks ikkalasini qoplaydi
// (teacher prefiks sifatida ham ishlaydi).
classSchema.index({ teacher: 1, branch: 1 });

module.exports = mongoose.model("Class", classSchema);
