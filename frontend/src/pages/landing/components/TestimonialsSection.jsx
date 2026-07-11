// Placeholder testimonials — replace with real customer quotes and headshots
// when assets are approved. Names, roles, and companies are illustrative.
const testimonials = [
  {
    id: 't1',
    quote:
      'Oldin loyihalarni Excelda yuritardik, har oyda 3-4 soat faqat jadval tuzatishga ketardi. XBuildga o‘tgandan keyin har bir loyihaning progressini real vaqtda ko‘raman — bosh hisobchi va men bir xil raqam bilan ishlaymiz.',
    name: 'Rustam Karimov',
    role: 'Bosh direktor',
    company: 'Toshkent Build Group',
    accent: 'blue',
  },
  {
    id: 't2',
    quote:
      'Buxgalteriya moduli biz uchun eng katta yutuq bo‘ldi. Bank ko‘chirmalari avtomatik tushadi, soliq hisobotini bir necha daqiqada tayyorlayman. Oylik yopish 2 kundan 2 soatga tushdi.',
    name: 'Dilfuza Saidova',
    role: 'Bosh hisobchi',
    company: 'Samarkand Stroy',
    accent: 'green',
  },
  {
    id: 't3',
    quote:
      'Omborni 3 ta filial o‘rtasida birlashtirish eng qiyin ish edi. XBuild bilan endi bir ekrandan ko‘raman — qayerda nima bor, qaysi material tugayapti. Kamomadlar 80% ga kamaydi.',
    name: 'Shahnoza Aliyeva',
    role: 'Ombor mudiri',
    company: 'Yangi Shahar',
    accent: 'orange',
  },
  {
    id: 't4',
    quote:
      'Avval smeta tuzish uchun 5 ta jadval va 2 ta dastur ishlatardim. XBuildda loyihaga asosan avtomatik smeta chiqadi, narxlar bazasi yangilanib turadi. Haqiqatan vaqtni tejaydi.',
    name: 'Otabek Yusupov',
    role: 'Smeta muhandisi',
    company: 'Bunyodkor',
    accent: 'blue',
  },
];

const accents = {
  blue: 'rgb(64 127 242 / 12%)',
  green: 'rgb(15 194 123 / 12%)',
  orange: 'rgb(253 144 56 / 14%)',
};

function initials(name) {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function TestimonialsSection() {
  return (
    <section
      className="landing-testimonials"
      aria-labelledby="landing-testimonials-title"
    >
      <header className="landing-testimonials-header">
        <p>Mijozlar fikri</p>
        <h2 id="landing-testimonials-title">
          XBuildni tanlagan jamoalar nima deydi.
        </h2>
      </header>

      <ul className="landing-testimonials-list" aria-label="Mijozlar sharhlari">
        {testimonials.map((t) => (
          <li key={t.id} className="landing-testimonial" data-accent={t.accent}>
            <blockquote className="landing-testimonial-quote">
              <span aria-hidden="true" className="landing-testimonial-mark">
                “
              </span>
              <p>{t.quote}</p>
            </blockquote>
            <footer className="landing-testimonial-meta">
              <span
                className="landing-testimonial-avatar"
                style={{ background: accents[t.accent] }}
                aria-hidden="true"
              >
                {initials(t.name)}
              </span>
              <span className="landing-testimonial-person">
                <strong>{t.name}</strong>
                <small>
                  {t.role} · {t.company}
                </small>
              </span>
            </footer>
          </li>
        ))}
      </ul>
    </section>
  );
}
