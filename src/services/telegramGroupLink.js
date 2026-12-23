const crypto = require('crypto')
const mongoose = require('mongoose')
const Class = require('../models/Class')

const TOKEN_TTL_MS = 15 * 60 * 1000

// Ulanishni tashkil qiladigan maydonlar — uzishda hammasi birga ketadi
const LINK_FIELDS = {
  telegramGroupChatId: 1,
  telegramGroupTitle: 1,
  telegramGroupLinkedAt: 1,
}

const hashToken = (token) =>
  crypto.createHash('sha256').update(token).digest('hex')

async function createGroupLink({ teacherId, classId, botUsername }) {
  if (!mongoose.Types.ObjectId.isValid(classId)) {
    const error = new Error("Sinf ID noto'g'ri")
    error.status = 400
    throw error
  }

  const cls = await Class.findOne({
    _id: classId,
    teacher: teacherId,
    archivedAt: null,
  }).select('_id name telegramGroupChatId')

  if (!cls) {
    const error = new Error("Sinf topilmadi yoki sizga tegishli emas")
    error.status = 404
    throw error
  }

  const token = crypto.randomBytes(24).toString('hex')
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS)

  cls.telegramGroupLinkTokenHash = hashToken(token)
  cls.telegramGroupLinkExpiresAt = expiresAt
  await cls.save()

  return {
    success: true,
    classId: String(cls._id),
    className: cls.name,
    linked: Boolean(cls.telegramGroupChatId),
    link: `https://t.me/${botUsername}?startgroup=grp_${token}`,
    // Bot guruhda ALLAQACHON bo'lsa havola ishlamaydi — Telegram
    // uni qayta qo'shmaydi. Shu buyruq guruhga yoziladi.
    // ⚠️ Bu maydon yo'q edi va saytdagi "Buyruqni nusxalash"
    //    tugmasi `undefined` degan so'zni nusxalardi.
    command: `/start@${botUsername} grp_${token}`,
    expiresAt: expiresAt.toISOString(),
  }
}

async function bindGroupFromStart(bot, msg, token) {
  const chatType = msg?.chat?.type
  if (chatType !== 'group' && chatType !== 'supergroup') {
    await bot.sendMessage(msg.chat.id, "Sinfni ulash uchun havolani Telegram guruh ichida oching.")
    return
  }

  if (!token || !/^[a-f0-9]{48}$/i.test(token)) {
    await bot.sendMessage(msg.chat.id, "Ulanish kodi noto'g'ri yoki eskirgan. Lumo saytidan yangi havola oling.")
    return
  }

  const tokenHash = hashToken(token)
  const now = new Date()

  const cls = await Class.findOne({
    telegramGroupLinkTokenHash: tokenHash,
    telegramGroupLinkExpiresAt: { $gt: now },
    archivedAt: null,
  }).select('_id name teacher')

  if (!cls) {
    await bot.sendMessage(msg.chat.id, "Ulanish havolasi eskirgan yoki ishlatilgan. Lumo saytidan yangi havola oling.")
    return
  }

  const alreadyUsed = await Class.findOne({
    telegramGroupChatId: String(msg.chat.id),
    _id: { $ne: cls._id },
  }).select('_id teacher archivedAt')

  // ⚠️ O'SHA USTOZNING ARXIVDAGI SINFI guruhni ushlab turmasin.
  //    Yangi o'quv yilida 9-A arxivlanib 10-A ochiladi, ota-onalar
  //    guruhi esa o'sha: ilgari "avval uzing" degan javob chiqardi,
  //    uzadigan joy esa umuman yo'q edi.
  //    Boshqa ustozniki bo'lsa — tegilmaydi.
  const releasable =
    alreadyUsed?.archivedAt && String(alreadyUsed.teacher) === String(cls.teacher)

  if (releasable) {
    await Class.updateOne({ _id: alreadyUsed._id }, { $unset: LINK_FIELDS })
  } else if (alreadyUsed) {
    await bot.sendMessage(msg.chat.id, "Bu Telegram guruhi boshqa sinfga ulangan. Avval o'sha ulanishni uzing.")
    return
  }

  try {
    const updated = await Class.findOneAndUpdate(
      {
        _id: cls._id,
        telegramGroupLinkTokenHash: tokenHash,
        telegramGroupLinkExpiresAt: { $gt: now },
      },
      {
        $set: {
          telegramGroupChatId: String(msg.chat.id),
          telegramGroupTitle: String(msg.chat.title || '').slice(0, 200),
          telegramGroupLinkedAt: new Date(),
        },
        $unset: {
          telegramGroupLinkTokenHash: 1,
          telegramGroupLinkExpiresAt: 1,
        },
      },
      { new: true },
    ).select('_id name')

    if (!updated) {
      await bot.sendMessage(msg.chat.id, "Ulanish kodi ishlatilgan yoki eskirgan. Lumo saytidan yangi havola oling.")
      return
    }

    await bot.sendMessage(
      msg.chat.id,
      `✅ Telegram guruhi Lumo tizimiga ulandi.\nSinf: ${updated.name}\nEndi guruhdagi xabarlar shu sinf bilan bog'lanadi.`,
    )
  } catch (error) {
    if (error?.code === 11000) {
      await bot.sendMessage(msg.chat.id, "Bu Telegram guruhi allaqachon boshqa sinfga ulangan.")
      return
    }
    throw error
  }
}

/**
 * Ulanishni uzish — faqat o'z sinfi. Bot guruhda qolaveradi,
 * Lumo esa unga boshqa xabar yubormaydi.
 */
async function unlinkGroup({ teacherId, classId }) {
  if (!mongoose.Types.ObjectId.isValid(classId)) {
    const error = new Error("Sinf ID noto'g'ri")
    error.status = 400
    throw error
  }
  const cls = await Class.findOneAndUpdate(
    { _id: classId, teacher: teacherId },
    // Kutilayotgan havola ham bekor bo'lsin — aks holda uzilgandan
    // keyin eski havola orqali qayta ulanib qolardi
    { $unset: { ...LINK_FIELDS, telegramGroupLinkTokenHash: 1, telegramGroupLinkExpiresAt: 1 } },
  ).select('_id')

  if (!cls) {
    const error = new Error("Sinf topilmadi yoki sizga tegishli emas")
    error.status = 404
    throw error
  }
}

/**
 * Oddiy guruh SUPERGURUHGA aylansa Telegram unga YANGI ID beradi
 * (guruh kattalashsa yoki tarix ochilsa — o'zi sodir bo'ladi).
 * Yangilanmasa ulanish jimgina o'ladi: sayt "ulangan" deb turadi,
 * xabar esa bormaydi.
 */
async function migrateGroup(oldChatId, newChatId) {
  if (!oldChatId || !newChatId) return
  await Class.updateOne(
    { telegramGroupChatId: String(oldChatId) },
    { $set: { telegramGroupChatId: String(newChatId) } },
  )
}

module.exports = { createGroupLink, bindGroupFromStart, unlinkGroup, migrateGroup }
