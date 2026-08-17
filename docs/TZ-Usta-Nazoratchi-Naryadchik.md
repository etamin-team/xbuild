# Texnik topshiriq (mijoz versiyasi)
## Starshiy usta · Sifat nazoratchisi · Naryadchik · Buxgalteriya

**Mahsulot:** xBuild ERP  
**Hujjat turi:** funksional TZ (smeta / mehnat / oylik zanjiri)  
**Versiya:** 1.1  
**Sana:** 17-avgust 2026  
**Bog‘liq hujjat:** `TZ-Smeta-Mehnat-Brigada` v1.2 (13-avgust 2026)  
**Asos:** mijoz uchrashuvi transkripti (to‘liq suhbat; ovoz matnida xatolar bor — ma’no tiklandi)

**v1.1:** to‘liq suhbat qo‘shildi: ish jarayoni jadvali, mehnat smetaga naryaddan keyin yoziladi, qavat biriktirish, 2-etap brigada shartnomasi, bosqich UI.

**Bu TZ nima qiladi:** oldingi TZ dagi «Brigadir = nazoratchi, Prorab tasdiqlaydi, keyin buxgalteriya» qoidasini **bekor qiladi** va o‘rniga haqiqiy uchta maydon rolini qo‘yadi.

---

## 1. Qisqa zanjir (bitta rasm)

```
Kunlik ish
  Starshiy usta  +  Sifat nazoratchisi
  (belgilab borish, tasdiq YO‘Q)
        ↓
Ish 100% bitadi
        ↓
Sifat nazoratchisi TASDIQLAYDI
  («ish haqiqatan bitgan»)
  Starshiy usta tasdiqlay OLMAYDI
        ↓
Naryadchik O‘LCHAYDI
  (smetada 100 m² deyilgan — maydon 96 m² chiqishi mumkin)
        ↓
IKKI TOMONGA yoziladi
  1) Smeta → Xarajatlar → Mehnat  (qotadi, endi o‘ynamaydi)
  2) Buxgalteriya → oylik shu SONGA qarab
```

**Pul smetadagi taxminiy 100 m² ga emas, naryadchik o‘lchagan songa ketadi.**  
**Smeta Mehnat qatoriga naryadchikdan OLDIN haqiqiy kvadrat yozilmaydi** — 3–4 m² xato katta obyektda katta pul.

---

## 2. Nima o‘zgardi (oldingi TZ ga nisbatan)

| Oldingi TZ (v1.2) | Endi (shu TZ) |
|-------------------|---------------|
| Nazoratchi = brigadir = usta (bitta odam, yangi rol yo‘q) | **Sifat nazoratchisi alohida login** |
| Kunlik ishni brigadir belgilaydi, **Prorab tasdiqlaydi** | Kunlik ishni **usta va nazoratchi** belgilaydi, **kunlik tasdiq yo‘q** |
| 100% dan keyin ham tasdiq **Prorab**da | 100% dan keyin tasdiq **faqat Sifat nazoratchisi**da |
| Prorabdan keyin to‘g‘ri buxgalteriya | Nazoratchidan keyin **Naryadchik o‘lchaydi**, **keyin** buxgalteriya |
| Naryadchik yo‘q | **Naryadchik** — yangi rol |

**Prorab (foreman) o‘chmaydi.** U smeta, ombor, obyekt, brigada biriktirishda qoladi.  
**Ish «bitgan» deb tasdiqlash endi Prorab ishi emas** — bu Sifat nazoratchisiniki.

---

## 3. Kim kim — xBuild dagi rollar

Bugun tizimda: `usta` (maydon), `foreman` (prorab), `accountant` (buxgalter), `admin`.  
**Sifat nazoratchisi** va **Naryadchik** hozir yo‘q — yangi login rollari.

| Mijozdagi nom | Tizimdagi ma’nosi | Asosiy ish |
|---------------|-------------------|------------|
| **Starshiy usta** | hozirgi `usta` (brigada boshlig‘i) | Kunlik ishni belgilash; material olish / QR / qoldiq qaytarish. **100% tasdiqlamaydi.** |
| **Sifat nazoratchisi** | **yangi rol** | Kunlik belgilash (usta bilan bir xil). **Faqat 100% bitgandan keyin** «ish bitgan» ni tasdiqlaydi. |
| **Naryadchik** | **yangi rol** | Faqat nazoratchi tasdiqlagan 100% ishni ko‘radi. **O‘lchaydi** (necha m² / m / dona haqiqatan chiqdi). Buxgalteriyaga shu sonni beradi. |
| **Prorab** | hozirgi `foreman` | Smeta, ombor, obyekt. **Ish tasdig‘i / oylik zanjirida yo‘q.** |
| **Buxgalter** | `accountant` | Naryadchik yuborgan son bo‘yicha oylik / cadence. Tasdiqlanmagan ishni «to‘lashga tayyor» deb ko‘rmaydi. |
| **Admin** | `admin` / `super_admin` | Favqulodda tasdiq / o‘lchovni tuzatish (fallback). |

**Qoida:** bir odam bir vaqtning o‘zida **Starshiy usta** va **Sifat nazoratchisi** bo‘la olmaydi (o‘zini o‘zi tasdiqlamasin).  
Naryadchik ham shu ishni bajargan usta / nazoratchi bo‘lmasin.

---

## 4. Qaysi «ish» haqida gap ketadi

Bitta yopiladigan paket = smetadagi **bitta mehnat (ish) qatori**, qavatli bosqichda **shu qavat** bilan:

Misol: **Test Project → Ichki ishlar → 3-qavat → «Shituкaturka»**  
Shartnoma / smeta: **100 m²**.

Kunlik belgilash, 100% tasdiq, naryad o‘lchovi va oylik **shu paket** bo‘yicha ketadi.  
Butun loyiha yoki butun bosqich bir tugma bilan yopilmaydi.

Material % (ombordan chiqim) avvalgidek smeta qatoriga bog‘lanadi. Bu TZ **mehnatni yopish va pul hisobi**ni belgilaydi.

---

## 5. Kunlik ish — tasdiq yo‘q

**Kim:** Starshiy usta **va** Sifat nazoratchisi (o‘z bloklarida).

**Nima qilishadi**
- Har kuni (yoki ish ketganicha) shu paketda holatni belgilab borishadi: **0 / 50 / 100** (slayder yo‘q, 37% yo‘q).
- Ixtiyoriy izoh: «bugun 2-xona suvaboq».
- Kunlik yozuv **tasdiqlanmaydi**. Navbat, «prorab kutmoqda», «nazoratchi har kuni OK bosing» — **yo‘q**.

**Nima qilishmaydi**
- Kunlik belgilash buxgalteriyaga tushmaydi.
- Kunlik belgilash naryadchikka tushmaydi.
- Starshiy usta 100% ni bosgani — hali «ish yopildi» emas.

**100% nima demak?** Mehnat holati **100**. Shunda paket «bitgan, nazoratchi tasdig‘ini kutmoqda».

---

## 6. 100% dan keyin — Sifat nazoratchisi tasdig‘i

**Kim:** faqat Sifat nazoratchisi (admin — faqat fallback).  
**Starshiy usta bu tugmani ko‘rmaydi / bosa olmaydi.**

**Qachon:** paket mehnati **100%**. 0 yoki 50 da tasdiq tugmasi yo‘q.

**Nazoratchi nima qiladi**
1. Usta qilgan ishni ko‘radi (blok / bosqich / qavat / smeta qatori / material % / mehnat 100).
2. Joyida tekshiradi: ish **haqiqatan bitganmi**.
3. **Tasdiqlaydi** yoki **rad etadi** (qisqa sabab).

**Tasdiq nima emas**
- Bu o‘lchov emas (100 m² ni 96 qilib yozmaydi).
- Bu oylik emas.
- Bu «sifat balli» / BTM / kvartira tekshiruvi emas (oldingi TZ dagi kabi bu paketda yo‘q).

**Rad etilsa:** paket qayta **jarayonda**. Usta tuzatadi, yana 100% qiladi, nazoratchi qayta ko‘radi.

**Tasdiqlansa:** paket **naryadchik navbatiga** tushadi. Ortga usta o‘zi qaytara olmaydi.

---

## 7. Naryadchik — o‘lchash va buxgalteriyaga ulash

**Kim:** faqat Naryadchik.  
**Qachon:** paketda allaqachon **nazoratchi 100% tasdig‘i** bor. Boshqa ishlar uning ro‘yxatida ko‘rinmaydi.

**Naryadchik nima qiladi (asosiy ish)**
1. Tasdiqlangan ishni ochadi: qayerda, qanday smeta qatori, reja miqdori (masalan 100 m²), kim tasdiqlagan.
2. Joyida **o‘lchaydi**.
3. Tizimga **haqiqiy miqdorni** yozadi: 95, 96, 100, 102 — qancha chiqsa.
4. «Yuborish» — **ikki joyga bir vaqtda:**
   - **Smeta → Xarajatlar → Mehnat** (haqiqiy m² / summa; shundan keyin qotadi)
   - **Buxgalteriya** (oylik asosi)

**Misol (mijoz so‘zi)**  
Usta xona ~**100 m²** deb smeta/shartnoma qilgan. Ish 100% bitgan. Nazoratchi «bitgan» deb tasdiqlagan. Naryadchik kelib o‘lchasa **96 m²**. Buxgalteriya **96 m²** bo‘yicha pul chiqaradi — 100 emas.

**Qoidalar**
- O‘lchov yozilmasa, buxgalteriyaga yuborib bo‘lmaydi.
- 0 yoki bo‘sh son qabul qilinmaydi.
- Rejadan farq **ruxsat**. Ogohlantirish:
  - rejadandan **kam** (96 vs 100) — oddiy ogohlantirish, yuborish mumkin;
  - rejadandan **ko‘p**, lekin **≤ 105%** (masalan 102) — ogohlantirish + izoh ixtiyoriy;
  - rejadandan **> 105%** — izoh **majburiy** (smeta 105% qopqog‘i ombor chiqimida qoladi; naryadchik o‘lchovi alohida, lekin oshiqcha asossiz ketmasin).
- Naryadchik smeta qatorini o‘zgartirmaydi, material chiqimini o‘zgartirmaydi. U faqat **to‘lanadigan ish miqdorini** belgilaydi.

**Rad etish:** o‘lchov qilolmasa (ish chala, noto‘g‘ri qavat) — rad + sabab. Paket nazoratchiga qaytadi, buxgalteriyaga tushmaydi.

---

## 8. Smeta Mehnat + Buxgalteriya (naryaddan keyin, ikki tomon)

**Tartib majburiy:**  
kunlik belgilash → 100% → **nazoratchi tasdig‘i** → **naryadchik o‘lchovi** → **keyin** smeta Mehnat **va** buxgalteriya.

### 8.1 Nima uchun smetaga erta yozilmaydi

Mijoz: «yuz foiz yakunlamasdan turib bila olmaymiz»; «3–4 kvadrat o‘ynasa ham katta obyomda adashuv».

- `/smeta` → **Xarajatlar → Mehnat** ga fakt **naryadchik yubormaguncha kiritilmaydi** (usta/nazoratchi kunlik foizi bu yerga tushmaydi).
- Naryadchik yuborganidan keyin Mehnat qatori **qotadi** (oddiy tahrir yo‘q; admin fallback).
- Shu bilan birga buxgalteriya oylik draft ochiladi.

### 8.2 Buxgalteriya

Buxgalter ko‘radi:
- blok / bosqich / qavat / ish qatori;
- smeta reja miqdori;
- naryadchik o‘lchovi (to‘lov asosi);
- kim tasdiqlagan, kim o‘lchagan, sanalar.

Buxgalter:
1. Naryadchik yuborgan paketni ko‘radi.
2. Oylik / cadence **draft**ga qo‘shadi (mavjud buxgalteriya oqimi).
3. Summani kompaniya qoidasiga ko‘ra tuzatishi mumkin (stavka × o‘lchov), lekin **o‘lchovni o‘zi o‘ylab yozmaydi**.

**Ko‘rinmaydi (to‘lovga tayyor deb):**
- 100% lekin nazoratchi tasdiqlamagan;
- nazoratchi tasdiqlagan lekin naryadchik o‘lchamagan;
- kunlik 50% yozuvlar.

Avtomatik to‘lov yo‘q.

---

## 9. Huquqlar jadvali

| Harakat | Starshiy usta | Sifat nazoratchisi | Naryadchik | Prorab | Buxgalter | Admin |
|---------|---------------|--------------------|------------|--------|-----------|-------|
| Kunlik 0 / 50 / 100 belgilash | Ha (o‘z bloki) | Ha (o‘z bloki) | Yo‘q | Ko‘rish | Yo‘q | Ha |
| Material so‘rash / QR / qoldiq | Ha | Yo‘q* | Yo‘q | Ko‘rish / ombor | Yo‘q | Ha |
| 100% «ish bitgan» tasdiq | **Yo‘q** | **Ha** | Yo‘q | **Yo‘q** | Yo‘q | Fallback |
| O‘lchov (m² / m / dona) | Yo‘q | Yo‘q | **Ha** | Yo‘q | Ko‘rish | Fallback |
| Buxgalteriyaga yuborish | Yo‘q | Yo‘q | **Ha** | Yo‘q | Qabul | Fallback |
| Oylik draft | Yo‘q | Yo‘q | Yo‘q | Yo‘q | **Ha** | Ha |

\*Nazoratchining asosiy ishi — belgilash + 100% tasdiq. Ombor chiqimi starshiy ustada qoladi (hozirgi usta oqimi).

**Nima uchun nazoratchi, naryadchik baribir o‘lchasa?** (suhbatdagi savol)  
Ustalar ko‘p, ba’zilari ishni to‘g‘ri yozolmaydi. Nazoratchi kunlik ishni **kirgizib / nazorat qilib** boradi va oxirida «haqiqatan bitgan» deb yopadi. Naryadchik esa **sonni** (m²) buxgalteriya va smeta mehnatiga bog‘laydi. Ikkalasi bitta rol emas.

---

## 10. Holatlar (paket statusi)

| Holat | Kim qo‘yadi | Keyingi qadam |
|-------|-------------|----------------|
| `jarayonda` | usta / nazoratchi belgilayapti | 100% gacha davom |
| `100_kutilmoqda` | mehnat = 100 | Nazoratchi tasdiq / rad |
| `naryad_kutilmoqda` | nazoratchi tasdiqladi | Naryadchik o‘lchaydi |
| `bux_kutilmoqda` | naryadchik yubordi | Buxgalter oylik |
| `oylikda` | buxgalter qabul | yopiq |
| `rad_etilgan` | nazoratchi yoki naryadchik | qayta ish |

UI da o‘zbekcha yozuv: **Jarayonda / 100% — tasdiq kutmoqda / Naryadchik kutmoqda / Buxgalteriya kutmoqda / Oylikda / Rad etilgan**.

---

## 11. Ekranlar (mijoz nima ko‘radi)

### 11.1 Starshiy usta
Mavjud usta bo‘limi + smeta qatorlari:
- Mening bloklarim → bosqich → qavat → ish qatori
- Material: reja / chiqim / qoldiq (ombordan)
- Mehnat: **0 / 50 / 100**
- **«Tasdiqlash» tugmasi yo‘q**

### 11.2 Sifat nazoratchisi
- Xuddi kunlik belgilash (0 / 50 / 100)
- Alohida: **«100% bitgan — tasdiq kutmoqda»** navbati
- Kartochka: nima qilingan, material %, mehnat 100
- **Tasdiqlash / Rad etish**
- O‘z tasdiqlari tarixi

### 11.3 Naryadchik
- Faqat **tasdiqlangan 100%** paketlar
- Reja miqdori vs o‘lchov maydoni
- **Buxgalteriyaga yuborish** (va smeta Mehnatga yozish)
- Tarix: 100 → 96 kabi farqlar

### 11.4 Buxgalteriya
Mavjud oylik / cadence:
- Kirim manbai: naryadchik o‘lchovi
- Filtr: blok / davr / holat
- Tasdiqlanmagan ish ro‘yxatda «to‘lash» deb chiqmasin

### 11.5 Prorab
Smeta / qavat smetasi / ombor — o‘zgarishsiz.  
**«Qilingan ishni tasdiqlash» ekrani Prorabda ochilmaydi.**

---

## 12. Ish jarayoni jadvali (yangi bo‘lim)

Suhbat: bosqichlar tepada, pastda qavatlar, **yacheyka**larda necha % bitgani ko‘rinadi. Bu «balli sistema» deyilgan narsa — **sifat bahosi (1–5) emas**, qilingan ish **foizi**.

**Nima**
- Jadval: qator = qavat (yoki umumiy), ustun = bosqich (yoki teskarisi).
- Yacheykada: usta + nazoratchi belgilagan **0 / 50 / 100** (va keyin nazoratchi tasdig‘i / naryad holati).
- 100% + nazoratchi tasdig‘idan keyin yacheyka «smeta / naryad» tomonga o‘tganini ko‘rsatadi.

**Kim ko‘radi:** nazoratchi, usta (o‘z qavatlari), prorab/admin (hammasi).  
Naryadchik bu jadvalda o‘lchov qilmaydi — o‘z navbatida ishlaydi.

Mavjud `/stages` dagi qo‘lda «% bajarilgan» maydoni shu jadvalga **almashtiriladi** (smeta TZ §4.9).

---

## 13. Usta / nazoratchini qavatga biriktirish

Hozir xBuild da usta faqat **blok**ga birikadi (`assignedBlocks`). Qavat yo‘q.

Mijoz misoli: 10 qavatli bino. Men (usta) 1–3 qavat oldim, boshqasi 4–6, **7–10 bo‘sh** — shu bo‘sh ish o‘rinlari ko‘rinsin.

**Qoida**
- Starshiy usta va Sifat nazoratchisi: **blok + qavat(lar)** (yoki «umumiy» bosqichlar).
- Bir qavatga bitta mas’ul usta (bir xil ish turi uchun).
- Bo‘sh qavatlar alohida ro‘yxat: «biriktirilmagan».
- Usta/nazoratchi faqat o‘z qavatlaridagi kunlik belgilashni ko‘radi.

---

## 14. Brigada bilan 2-etap shartnoma

Sotuvdagi shartnoma shablonlari kabi, lekin **brigada / usta** uchun. Buxgalteriya yonida.

| Etap | Qachon | Nima |
|------|--------|------|
| 1. Dastlabki | ish oldidan | taxminiy kvadrat (smeta 100 m²) |
| 2. Yakuniy | **naryadchik o‘lchagandan keyin** | fakt (96 m²). Pul shu shartnomadan |

Yakuniy shartnomasiz oylik chiqarilmaydi (naryad soni = shartnoma asosi).

---

## 15. Bosqichlar UI (mavjud `/stages` + smeta)

Suhbatda aytilgan, xBuild da qisman bor:

1. Bosqich yaratishda **byudjet maydonini olib tashlash** — byudjet smeta oxirida shakllanadi.  
2. Bosqich **turi** (maydon tayyorlash, qavat, ichki, tashqi…) shu ekrandan ham qo‘shilsin; har safar Settings ga kirmasin. Default turlar qoladi.  
3. `/stages` ro‘yxatida **qavat** ko‘rinsin (hozir loyiha bor, etaj yo‘q). 30+ bosqich bo‘lsa qavat bo‘yicha guruhlash.  
4. Filtr: **tashqi / ichki / boshqa** ish.  
5. Bosqich % = mehnat + material (smeta TZ §4.2) — qo‘lda % emas.

---

## 16. Smeta qatori = ombor mahsuloti (nom)

Adashmaslik: smetada «beton 200», omborda «beton 1200» deb yozilmasin.

- Smeta material qatori **katalogdagi nom** bilan bir xil (masalan «Бетон М450»).
- Ishlab chiqaruvchi **alohida**: Toshsement / Namangansement / Yasinsement.
- Xarajat shu qatorga bog‘lanadi (smeta TZ §4.8). Nom mos kelmasa — «Smetasiz xarajat», jim tushmaydi.

---

## 17. Bu TZ ga kirmaydi

- Kvartira topshirilgandan keyingi inspeksiya
- Ish sifati **balli 1–5** (jadvaldagi % — kiradi, baho — yo‘q)
- BTM / o‘quv
- Prorabni tizimdan o‘chirish
- Kunlik ishni har kuni buxgalteriyaga yuborish
- Face ID / HRM davomat
- Ombor qidiruv bug‘i (eski/yangi ta’minotchi materiallari) — alohida tuzatish
- Omborchi dollar kursini o‘ynashi — alohida (kurs buxgalteriyada)

---

## 18. Smeta TZ (v1.2) bilan qanday yashaydi

Qoladi (o‘zgarmaydi):
- Smeta bosqich × qavat; umumiy vs qavatli; podval/parking shablon; 105% ombor; yashash m² narx; material % = ombor chiqim.

O‘zgaradi:
- §4.4 / §4.4a / §4.5 / §4.7 / §4.9.3 / §5.2a / §5.3 / P4–P6: **Prorab tasdig‘i o‘rniga** shu hujjatdagi zanjir.
- «Nazoratchi = usta, alohida rol yo‘q» — **bekor**.

Tartib: avval smeta P1–P2 (qavat bog‘lash, umumiy xarajat, shablon, tasdiq modeli, yashash m²), keyin progress + **shu rollar**, keyin buxgalteriya ulanishi.

---

## 19. Qabul qilish (mijoz tekshiradi)

- [ ] Starshiy usta 100% belgilay oladi, lekin **tasdiqlay olmaydi**
- [ ] Kunlik 0/50 yozuv **naryadchik, smeta Mehnat va buxgalteriyaga tushmaydi**
- [ ] Faqat Sifat nazoratchisi 100% ishni tasdiqlaydi
- [ ] Tasdiqlanmagan ish naryadchik ro‘yxatida yo‘q
- [ ] Naryadchik 100 m² o‘rniga 96 yozsa, **smeta Mehnat va buxgalteriya 96** ni ko‘radi
- [ ] 102 m² ham yoziladi (ogohlantirish); 100 dan ancha oshsa izoh so‘raladi
- [ ] Prorab smetada qoladi, ish tasdig‘ida yo‘q
- [ ] Buxgalter naryadsiz paketdan oylik chiqara olmaydi
- [ ] Ish jarayoni jadvalida qavat × bosqich % ko‘rinadi
- [ ] Usta 1–3 qavat, boshqasi 4–6, 7–10 bo‘sh — ko‘rinadi
- [ ] Brigada: dastlabki shartnoma → naryaddan keyin yakuniy

---

## 20. Yetkazib berish (paket)

1. **Maydon:** kunlik 0/50/100 (usta + nazoratchi); 100% da faqat nazoratchi tasdig‘i; qavat biriktirish  
2. **Ish jarayoni jadvali:** bosqich × qavat foizlari  
3. **Naryad:** o‘lchov → smeta Mehnat **va** buxgalteriya  
4. **2-etap brigada shartnomasi**  
5. **Bosqich UI:** qavat, filtr tashqi/ichki, byudjetsiz yaratish  

Natija: usta ishlaydi, nazoratchi «bitgan» deydi, naryadchik necha m² ekanini aytadi; shu son smeta mehnatiga qotadi va buxgalter oylik chiqaradi.
