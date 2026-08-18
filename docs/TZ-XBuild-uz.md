# xBuild texnik topshiriq (TZ)

**Obyektdagi rollar, ish jarayoni, mehnat, ombor**

| | |
|---|---|
| **Mahsulot** | xBuild |
| **Hujjat versiyasi** | 1.1 |
| **Sana** | 18.08.2026 |
| **Holat** | Mijoz tasdig‘i uchun. Hujjat tasdiqlanmaguncha kod yozilmaydi. |
| **Til** | O‘zbek |
| **Asos** | Mijoz bilan suhbat, yozma izohlar, Excel jurnal namunasi |
| **Ilova** | [Ish-rejasi-Ohirgi-3-Blok.xlsx](./examples/Ish-rejasi-Ohirgi-3-Blok.xlsx) (`Лист1`, `6-Дом`, `7-Дом`) |

Boshqa tillar: [Русский](./TZ-XBuild-ru.md) · [English](./TZ-XBuild-en.md)

---

## 0. Bu hujjat nima uchun

xBuild da smeta, ombor, **usta** va **prorab** rollari bor. Lekin zanjir yo‘q: **kunlik foizni kim qo‘yadi**, **«ish haqiqatan bitgan» deb kim aytadi**, **metrni kim o‘lchaydi**, **oylik qayerdan keladi**.

Obyektda bu ish hozir Excel da yuritiladi. Maqsad — o‘sha jurnalni dasturga ko‘chirish va bog‘liq teshiklarni yopish (mehnat, brigada shartnomasi, ombor).

Matn mijoz uchun: nima og‘riydi, hozir tizim qanday, nima qilamiz, qachon tayyor deyish mumkin. Har bir punkt bir xil tuzilgan.

---

## 1. Lug‘at

| Atama | Ma’nosi |
|---|---|
| **Starshiy usta** | Obyektdagi brigada boshlig‘i. Har kuni xonadon va ish turi bo‘yicha 0 / 50 / 100% qo‘yadi. Material oladi, QR ishlatadi. Oylik uchun ishni **«bitgan» deb yopa olmaydi**. |
| **Sifat nazoratchisi** | Qurilishdagi sifat nazorati. Ham kunlik % qo‘yadi. Ish 100% bo‘lgach **faqat u** «ish haqiqatan bitgan» ni bosadi. Dasturda **yangi** login. |
| **Naryadchik** | O‘lchovchi. **Faqat yopilgan** ishlarni ko‘radi. Fakt sonini yozadi (smeta 100 m² → 96 / 98 / 105). **Yangi** login. |
| **Prorab** | Smeta, ombor, obyektlar. Kunlik «ish bitdi» ni **tasdiqlamaydi** va oylikni **ishga tushirmaydi**. |
| **Бухгалтер** | Oylikni **faqat** naryadchik sonidan hisoblaydi. m² ni o‘zi o‘ylab yozmaydi. |
| **Назоратчи (HRM)** | Eski kadrlar roli. Qurilishga **tegishli emas**. Uni sifat nazoratchisiga aylantirmaymiz. |
| **Иш жараёни** | Pardozlash jurnali: qator = qavat + xonadon, ustun = ish turlari (Excel kabi). Bu **Босқичлар** ro‘yxati emas. |
| **Босқичлар / smeta** | Obyektning yirik bosqichlari (poydevor, karkas, blok pardozi). Boshqa narsa. |
| **Excel dagi «Этап»** | Pardoz ishlari guruhi: 1-этап, 2-этап… (Akfa, shaxta, gips…). Ish turlari katalogi, xBuild bosqich turi emas. |
| **Меҳнат** | Smetadagi mehnat xarajati. **Faqat** naryadchik o‘lchagandan keyin paydo bo‘ladi. |
| **Naryad** | O‘lchov hujjati: yopilgan ish bo‘yicha fakt m² (yoki boshqa birlik). |
| **Битган** | Excel da = 100%. Jurnal yacheykasi tugagan. |

---

## 2. Zanjir qanday ishlashi kerak (asosiy qoida)

```text
Har kuni:
  Starshiy usta 0 / 50 / 100 qo‘yadi
  Sifat nazoratchisi 0 / 50 / 100 qo‘yadi
  Boshqa odam bu yozuvni «tasdiqlamaydi» — yozuv darhol jonli

Ikkalasi ham 100% bo‘lgach:
  Faqat sifat nazoratchisi «ish bitgan» ni bosadi
  Starshiy usta bu tugmani ko‘rmaydi / bosa olmaydi

Yopilgandan keyin:
  Ish naryadchik ro‘yxatiga tushadi
  U o‘lchaydi (masalan smeta 100 o‘rniga 96 m²)
  Tizim o‘zi yozadi:
    1) Smetada Меҳнат = 96
    2) Buxgalteriyada oylik = 96 × stavka
```

**Nega shunday.** Agar oylik smetadagi 100 m² dan chiqsa, aslida 96 bo‘lsa — bitta ishda 2–4 m² xato, butun uy bo‘yicha katta pul. Mijoz aniq aytdi: pul **mehnat yopilgach** beriladi, metrni esa **faqat naryadchik** qo‘yadi.

**Bu zanjirda qilmaymiz**

- Kunlik foizni uchinchi odam tasdiqlashi.
- Starshiy usta «bitgan» deb yopishi.
- Prorab naryaddan oldin Меҳнат ni ko‘zdan yozishi.
- Kadrlar «Назоратчи» rolini qayta ishlatish.

**Bu TZ ga kirmaydi (g‘oya, ish emas)**

- Bitta blokni 3 ta seksiyaga bo‘lish.
- Face ID.
- Sifat bahosi 1–5.

---

## 3. Punktlar ro‘yxati

| № | Mavzu | Turi |
|---|---|---|
| 1 | Uch maydon roli va yopish zanjiri | Yangi mantiq + 2 yangi rol |
| 2 | «Иш жараёни» jurnali — Excel kabi | Yangi sahifa |
| 3 | Mehnat va oylik faqat naryaddan keyin | Yangi mantiq |
| 4 | Smeta materiali = ombor kartochkasi | Smeta tuzatish |
| 5 | Bo‘sh va band qavatlar blokda | Obyekt sahifasi |
| 6 | Brigada uchun ikki shartnoma — buxgalteriyada | Yangi hisob |
| 7 | Ta’minotchining eski materiali qidiruvda yo‘q | Xatoni tuzatish |
| 8 | Босқичлар ro‘yxatida qavat | Ro‘yxat tuzatish |
| 9 | Dollar kursi qaytarishda va omborda jami | Ombor tuzatish |
| 10 | Inventarizatsiya ichida qidiruv | Ekran tuzatish |

---

# 1-punkt. Uch maydon roli va yopish zanjiri

### Muammo

Obyektda allaqachon uch xil odam, uch xil huquq bor. Dastur bunga mos emas:

- usta haddan tashqari ko‘p yoki kam qila oladi;
- qurilish sifat nazoratchisi uchun alohida login yo‘q;
- naryadchik yo‘q;
- prorab odatdan «ishni tasdiqlashi» mumkin — mijoz buni **man qilgan**.

Shuning uchun ishni halol yopib, oylikni halol hisoblab bo‘lmaydi.

### Hozir tizimda

`usta`, `foreman`, `accountant` rollari bor. Usta kabineti (material, QR) bor. Prorab smeta va omborni yuritadi. Xonadon va ish turi bo‘yicha kunlik foiz yo‘q. «Ish haqiqatan bitgan» tugmasi yo‘q. Naryadchik yo‘q.

Foydalanuvchilarda «Назоратчи» bor — bu **kadrlar (HRM)**, qurilish emas.

### Nima qilinadi

1. Starshiy usta qoladi, lekin ishni 100% «bitgan» deb **yopish taqiqlanadi**.
2. **Sifat nazoratchisi** logini qo‘shiladi. Kunlik % va **yagona** yopish tugmasi.
3. **Naryadchik** logini qo‘shiladi. Faqat yopilgan ishni ko‘radi, o‘lchov yozadi.
4. Prorab kunlik yopishda qatnashmaydi.
5. Бухгалтер m² ni qo‘lda yozmaydi.

| Ekrandagi rol | Login | Qiladi | Qilmaydi |
|---|---|---|---|
| Starshiy usta | bor `usta` | Kunlik 0/50/100, material, QR | «Bitgan» yopish |
| Sifat nazoratchisi | **yangi** `quality_inspector` | Kunlik % va 100% yopish | O‘lchov, oylik |
| Naryadchik | **yangi** `naryadchik` | Yopilgan ishni o‘lchash | Kunlik %, yopish |
| Prorab | bor `foreman` | Smeta, ombor, obyekt | Kunlik «ha, bitdi» |
| Бухгалтер | bor `accountant` | Oylik naryaddan | O‘zi m² qo‘yish |

### Misol

45-xonadon, «Akfa». Usta 100 qo‘ydi. Nazoratchi 100 qo‘ydi va «bitgan» ni bosdi. Usta bu tugmani ko‘rmaydi. Naryadchik qatorni ko‘radi, 98 m² o‘lchaydi. Oylik 98 dan, 100 dan emas.

### Qabul qilish

- Foydalanuvchida sifat nazoratchisi va naryadchik yaratish mumkin.
- Usta ishni tayyor deb yopolmaydi.
- Nazoratchi yopadi.
- Naryadchik yopilmagan ishni ko‘rmaydi.
- Kadrlar «Назоратчи» o‘zgarmagan.

---

# 2-punkt. «Иш жараёни» jurnali

### Muammo

Pardozlash rejalari Excel da. Prorab yoki mijoz uy varag‘ini ochadi va darhol ko‘radi: qaysi xonadon, qaysi ish turi, necha foiz, **Битган** yoki bo‘sh.

xBuild da bunday ekran yo‘q. **Босқичлар** — blokning yirik bosqichlari (poydevor, karkas), «xonadon × pardoz turi» jadvali emas. Excel ni босқичларга tiqish — chalkashlik: odamlar «1-этап Акфа» ni smeta bosqichi deb o‘ylashadi.

### Hozir tizimda

Xonadonlar alohida. Bosqichlar — butun blok. `6-Дом` varag‘idagi kabi panjara yo‘q.

Mijoz namunasi: [Ish-rejasi-Ohirgi-3-Blok.xlsx](./examples/Ish-rejasi-Ohirgi-3-Blok.xlsx)

- `Лист1` — ishlar tartibi (shaxta, Akfa, MDF eshik…).
- `6-Дом` / `7-Дом` — bitta blok: qator = qavat + xonadon raqami, ustun = 1-этап, 2-этап… ga guruhlangan ish turlari.

### Nima qilinadi

Yangi sahifa: **Қурилиш → Иш жараёни**.

Excel dagi kabi:

- chapda — **qavat** va **xonadon raqami**;
- yonida — qatordagi starshiy usta va sifat nazoratchisi (ko‘rsatilgan bo‘lsa);
- tepada — **1-этап | 2-этап | 3-этап…**, ostida ish nomlari;
- yacheykada — bo‘sh, foiz (0 / 50 / 100) yoki **Битган**.

1-punktidagi kunlik % **shu yacheykaga** yoziladi, босқич progressiga emas.

Yacheyka 100% va nazoratchi yopgach — qator naryadchikka ketadi (1 va 3-punktlar).

### Misol

Blokni `6-Дом` varag‘idek ochamiz. 8-qavat, 45-xonadon, «Akfa» ustuni. Bo‘sh → 50 → 100 / Битган. Nazoratchi yopgach yacheyka «shunchaki 100» emas — o‘lchov uchun yopilgan.

### Qabul qilish

- Blok jurnali Excel `6-Дом` kabi o‘qiladi.
- **Битган** = 100% ekani tushunarli.
- Bu alohida sahifa, qayta nomlangan босқичлар emas.
- 100% yopish ishni naryadchikka uzatadi.

---

# 3-punkt. Mehnat va oylik faqat naryaddan keyin

### Muammo

Smetani oldindan to‘ldirishadi: Харажатлар → Меҳнат ga shartnomadagi 100 m² yoziladi. Keyin naryadchik 96 o‘lchaydi. Bitta ishda 4 m² — uy bo‘yicha katta pul. Mijoz **mehnat yopilgach** va **o‘lchov bo‘yicha** to‘laydi, smeta bo‘yicha emas.

Hozir бухгалтер smetani ko‘rmaydi, Меҳнат ni qo‘lda yozish mumkin. «Naryad → mehnat → oylik» bog‘lanishi yo‘q. Raqamlar ajralib ketadi.

### Hozir tizimda

Prorab / admin smetaga xarajat yozadi, mehnat ham. Oylik — boshqa ekran. Ikki joyda bir xil miqdor kafolatlanmaydi.

### Nima qilinadi

1. Smetada Меҳнат qatorini oldindan **qo‘lda yaratish taqiqlanadi**.
2. Zanjir: nazoratchi yopdi → naryadchik 96 m² saqladi → tizim **o‘zi** yozadi:
   - smetada, Меҳнат: 96;
   - buxgalteriyada oylik: 96 × stavka.
3. Ekranda manba ko‘rinadi: «Naryad: 96 m²». Jimgina 100 ga aylanmaydi.

### Misol

Ish smetasi 100 m². Naryad 96. Харажатлар Меҳнат = 96. Маош = 96. Бухгалтер 100 yozmaydi.

### Qabul qilish

- Naryadsiz Меҳнат qatori yo‘q.
- Naryaddan keyin smeta va oylik bir xil son.
- Smeta 100 / fakt 96 ko‘rinadi; to‘lov fakt bo‘yicha.

---

# 4-punkt. Smeta materiali = ombor kartochkasi

### Muammo

Smetada «beton» matn bilan yoziladi. Omborda o‘sha material — marka va zavod bilan. Keyin shu betonmi, chiqarish mumkinmi, qoldiq yetadimi — noma’lum. Ikki ma’lumotnoma ajraladi.

### Hozir tizimda

Omborda nom, marka, ishlab chiqaruvchi bor. Smeta qatori ko‘pincha qo‘lda, kartochkasiz yoziladi.

### Nima qilinadi

Smetada material **ombor katalogidan tanlanadi**, nom terilmaydi. Ekranda: nom · marka · ishlab chiqaruvchi. Omborsiz qator saqlanmaydi.

### Misol

«Beton B25, marka X, zavod Y» — ombordagi o‘sha kartochka. Ikki xil «beton» emas.

### Qabul qilish

Smeta va ombordagi material — bitta kartochka. Marka va ishlab chiqaruvchi mos.

---

# 5-punkt. Bo‘sh va band qavatlar

### Muammo

Mijoz blok bo‘yicha ko‘rmoqchi: qaysi qavat **bo‘sh** (hech kim ishlamayapti) va qaysida **kim** turibdi (usta, nazoratchi). Hozir odam butun blokka biriktiriladi. 7-qavat bo‘sh, 8-qavat band — bu ko‘rinmaydi. Brigada ko‘r-ko‘rona kiradi yoki allaqachon odam bor qavatda turadi.

### Hozir tizimda

Usta / xodim blokka birikkan. Qavatma-qavat «bo‘sh / band + ismlar» yo‘q.

### Nima qilinadi

Blok kartasida qavatlar ro‘yxati:

- bo‘sh qavat aniq belgilangan;
- bandida ismlar (starshiy usta, sifat nazoratchisi);
- filtr «faqat bo‘shlar».

Bu versiyada bandlikni **ko‘rsatamiz**. «Bu usta faqat 5-qavat» qattiq biriktirish — keyinroq, mijoz alohida so‘rasa.

### Misol

6-blok: 2–4 qavat bo‘sh, 5-qavatda «Usta Ali + Nazoratchi Bek». Prorab odamlarni qayerga qo‘yishni ko‘radi.

### Qabul qilish

Bo‘sh qavat obyektga qo‘ng‘iroqsiz ko‘rinadi. Band qavatda odamlar ko‘rinadi.

---

# 6-punkt. Brigada uchun ikki shartnoma — buxgalteriyada

### Muammo

Brigada avval «taxminan 100 m²» deb kelishadi — ishga chiqish uchun. Keyin naryadchik 90 yoki 96 o‘lchaydi — bu endi **qattiq** summa. Dasturda **xonadon savdosi** shablonlari bor. Brigada pudrati, qoralama va fakt bilan, yo‘q. Бухгалтер buni tizim tashqarisida yuritadi — raqamlar yana naryaddan ajraladi.

### Hozir tizimda

DOCX shablonlar savdo bo‘limida (xonadonlar). Smeta / naryad brigadasiga bog‘lanmagan.

### Nima qilinadi

**Buxgalteriyada** alohida hisob (xonadon savdosi shablonlariga tegilmaydi):

1. **Birinchi shartnoma (qoralama)** — ishdan oldin, reja (100 m²).
2. **Ikkinchi shartnoma (qattiq)** — naryaddan keyin, fakt (90 / 96 m²).

Ikkalasi ham bitta ishga osiladi. Yakuniy son = naryad.

### Misol

Qoralama: 100 m² × stavka. Naryad 96 — ikkinchi hujjat 96. Oylik va mehnat 96 ga qarab.

### Qabul qilish

Бухгалтер bitta ishda ikkala hujjatni ko‘radi. Yakuniy hajm naryad bilan mos. Xonadon savdosi shablonlari buzilmagan.

---

# 7-punkt. Ombor: ta’minotchining eski materiali topilmaydi

### Muammo

Material ta’minotchiga allaqachon bog‘langan (bir yil oldin). Yangi **кирим** da qidiruv uni ko‘rsatmaydi — go‘yo bog‘lanish yo‘q. Omborchi dublikat ochadi yoki kirim qila olmaydi. Bu xato, «shunday mo‘ljallangan» emas.

### Hozir tizimda

Кирим dagi ta’minotchi materiallari qidiruvi asosan yaqinda bog‘langanlarni chiqaradi. Eski bog‘lanishlar natijadan tushib qoladi.

### Nima qilinadi

Qidiruv tuzatiladi: shu ta’minotchiga **qachonlardir** bog‘langan **barcha** materiallar кирим va qidiruvda chiqadi.

### Misol

Sement 2025 da bog‘langan. 2026 da shu ta’minotchining кирими — sement topiladi. Ikkinchi kartochka kerak emas.

### Qabul qilish

Eski material yangisi kabi topiladi. «Qidiruv topmadi» uchun dublikat shart emas.

---

# 8-punkt. Босқичлар ro‘yxatida qavat

### Muammo

Босқичлар ro‘yxatida obyekt va blok bor, **qavat yo‘q**. 5-qavatmi yoki butun blok uchun «умумий»mi — smetani ochmasdan bilib bo‘lmaydi. Katta uyda bu ortiqcha klik va xato.

### Hozir tizimda

Bosqich kartasida qavat bo‘lishi mumkin, **ro‘yxatda** ko‘rinmaydi. Umumiy ishlar «умумий» deb yozilmagan.

### Nima qilinadi

Босқичлар ro‘yxatiga **qavat** ustuni. Agar bosqich butun blok / qavatsiz bo‘lsa — **умумий**.

### Misol

Qator: «Shtukaturka · 6-blok · 5-qavat». Boshqasi: «Maydon tayyorlash · 6-blok · умумий».

### Qabul qilish

Qavat (yoki «умумий») ro‘yxatda ko‘rinadi, smetani ochmasdan.

---

# 9-punkt. Ombor: dollar kursi va jami

### Muammo

Tovar kursi **11** da olingan. Bir oy o‘tib qaytarish / qiymat **bugungi** kurs (masalan 12) bilan hisoblanadi. Summa «suzadi», garchi xarid 11 da bo‘lsa ham. Mijoz xohlaydi: qaytarish va shu partiyaning bahosi **kirim kursida**.

Ikkinchi: ombor ro‘yxatida tushunarli **jami** yo‘q, faqat qatorma-qator.

### Hozir tizimda

Valyuta kursi umumiy, «bugungi». «Bu kirim = 11» qaytarishda yo‘q. Ro‘yxatda jami qator yetishmaydi.

### Nima qilinadi

1. Valyutadagi kirimda **hujjat kursi** eslab qolinadi.
2. Shu partiyani qaytarish va baholash — kirim kursi bilan, bugungi ticker emas.
3. Ombor ro‘yxatida **jami** qator.

### Misol

$1000 ni 11 da oldik. Bir oy o‘tib qaytarish ham 11, 12.5 emas. Ro‘yxat pastida umumiy summa.

### Qabul qilish

11 da olingan partiya 11 da hisoblanadi. Ro‘yxatda jami ko‘rinadi.

---

# 10-punkt. Inventarizatsiya ichida qidiruv

### Muammo

Inventarizatsiyada 100–200 qator. Bitta materialni topish uchun skroll qilish kerak. Ochiq hujjat ichida nom / marka bo‘yicha qidiruv yo‘q. Qatorni o‘tkazib yuborish yoki noto‘g‘ri qatorni tuzatish oson.

### Hozir tizimda

Inventarizatsiya hujjati oddiy ro‘yxat. Ombordagi umumiy qidiruv **shu hujjat ichidagi** qidiruv o‘rnini bosmaydi.

### Nima qilinadi

Ochiq inventarizatsiya ichida **Қидириш**: nom va marka bo‘yicha filtr. Qolgan qatorlar yashirinadi, hujjat qayta yaratilmaydi.

### Misol

200 qator. «Sement» yozildi — 8 ta qoldi. Sanab bo‘ldi, qidiruv tozalandi — yana to‘liq ro‘yxat.

### Qabul qilish

Katta hujjatni Excel ga chiqarmasdan nom/marka bilan filtrlash mumkin.

---

## 4. Ish tartibi

TZ tasdiqlangach ish **punktma-punkt** ketadi, hammasi birga emas. Avval rollar va jurnal (1–2), keyin mehnat va shartnomalar (3 va 6), parallel ombor tuzatishlari (7, 9, 10), keyin smeta/qavat maydalari (4, 5, 8).

Kelishuvda punkt o‘zgarsa — avval shu hujjat, keyin kod.
