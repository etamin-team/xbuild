import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

const faqs = [
  {
    id: 'pricing',
    question: 'XBuild qancha turadi?',
    answer:
      'Narx tanlangan modul va foydalanuvchilar soniga bog‘liq. Asosiy tarifdan boshlasangiz bo‘ladi — Qurilish, Ombor va Moliya modullari alohida sotib olinadi. Aniq narxni “Boshlash” tugmasi orqali bilib olishingiz mumkin, yoki biz bilan bog‘laning — sizga mos tarifni taklif qilamiz.',
  },
  {
    id: 'trial',
    question: 'Bepul sinab ko‘rsa bo‘ladimi?',
    answer:
      'Ha. Ro‘yxatdan o‘tganingizdan so‘ng 14 kun bepul foydalanasiz — barcha modullar ochiq, hech qanday to‘lov talab qilinmaydi. Sinov muddati tugagach, sizga mos kelmasa, ma’lumotlaringiz saqlanib qoladi.',
  },
  {
    id: 'data',
    question: "Ma'lumotlarim qayerda saqlanadi?",
    answer:
      "Ma'lumotlar Yevropa va O'zbekiston serverlarida shifrlangan holda saqlanadi. Har kuni avtomatik zaxira nusxasi yaratiladi, 30 kunlik arxiv saqlanadi. Sizning ma'lumotlaringiz faqat sizniki — hech kim bilan ulashilmaydi.",
  },
  {
    id: 'migration',
    question: "Eski tizimdan ko'chirib o'tish mumkinmi?",
    answer:
      "Ha. Excel, 1C, yoki boshqa ERPdan ko'chirish uchun bizning jamoamiz yordam beradi. Ko'pchilik mijozlarimiz uchun birinchi haftada tarixiy ma'lumotlar to'liq ko'chirilgan, ikkinchi haftada jamoa tizimda mustaqil ishlay boshlagan.",
  },
  {
    id: 'mobile',
    question: "Mobil ilova bormi?",
    answer:
      "Hozircha iOS va Android uchun qulay veb-ilova mavjud — telefondan ochganingizda moslashuvchan interfeysga o'tadi. To'liq native ilova 2026-yil boshidan beri beta-testda va yaqin oylarda chiqadi.",
  },
  {
    id: 'support',
    question: "Qo'llab-quvvatlash qanday ishlaydi?",
    answer:
      "Ish kunlari 09:00–18:00 orasida chat va telefon orqali tezkor yordam. Asosiy tarifda 24 soat ichida javob, Premium tarifda 2 soat ichida javob kafolati. Shuningdek, videoqo'llanmalar va bilimlar bazasi doimo ochiq.",
  },
  {
    id: 'users',
    question: "Qancha foydalanuvchi qo'shish mumkin?",
    answer:
      "Tarifga qarab 5 dan 100+ gacha foydalanuvchi. Har bir foydalanuvchiga alohida rol va ruxsat belgilash mumkin — masalan, ombor mudiri faqat omborni ko'radi, buxgalter esa moliyaviy modullarni.",
  },
  {
    id: 'offline',
    question: "Internet o'chsa ham ishlaydimi?",
    answer:
      "Veb-ilova internetni talab qiladi, lekin tayyor shakllar va ma'lumotlar brauzerda vaqtincha saqlanadi — internet qaytganda avtomatik sinxronlanadi. Obyektlarda barqaror ishlash uchun offline rejim ustida ishlamoqdamiz.",
  },
];

export function FaqSection() {
  const [openIds, setOpenIds] = useState(new Set([faqs[0].id]));

  const toggle = (id) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <section className="landing-faq" aria-labelledby="landing-faq-title">
      <div className="landing-faq-grid">
        <header className="landing-faq-header">
          <p>Ko‘p beriladigan savollar</p>
          <h2 id="landing-faq-title">Qisqa javoblar.</h2>
          <p className="landing-faq-header-sub">
            Kerakli savolni topmadingizmi?{' '}
            <a href="mailto:hello@xbuild.uz">hello@xbuild.uz</a> ga yozing.
          </p>
        </header>

        <ul className="landing-faq-list" aria-label="Tezkor savollar">
          {faqs.map((item) => {
            const isOpen = openIds.has(item.id);
            return (
              <li key={item.id} className="landing-faq-item" data-open={isOpen}>
                <button
                  type="button"
                  className="landing-faq-question"
                  aria-expanded={isOpen}
                  aria-controls={`faq-panel-${item.id}`}
                  id={`faq-trigger-${item.id}`}
                  onClick={() => toggle(item.id)}
                >
                  <span>{item.question}</span>
                  <ChevronDown
                    size={18}
                    aria-hidden="true"
                    className="landing-faq-chevron"
                  />
                </button>
                <div
                  className="landing-faq-answer"
                  id={`faq-panel-${item.id}`}
                  role="region"
                  aria-labelledby={`faq-trigger-${item.id}`}
                >
                  <div className="landing-faq-answer-inner">
                    <p>{item.answer}</p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
