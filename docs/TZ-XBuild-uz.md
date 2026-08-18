# TZ xBuild — rollar, ish jarayoni, mehnat, ombor

**Versiya:** 1.0 · **Sana:** 18.08.2026 · **Til:** O‘zbek  
**Manba:** mijoz audio + yozma matn + Excel `docs/examples/Ish-rejasi-Ohirgi-3-Blok.xlsx` (`Лист1`, `6-Дом`, `7-Дом`)  
**Kod:** faqat TZ tasdiqlangandan keyin. Har safar **bitta punkt**.

**Qoidalar**

- Mehnat va oylik — **faqat naryadchik o‘lchagandan keyin**. Nazoratchi faqat «ish bitgan» deb yopadi.
- Eski rol `supervisor` (Назоратчи, HRM) **tegilmaydi**. Qurilish uchun **yangi login**.
- Bo‘sh qavatlar ko‘rinadi; band qavatlarda kim ishlayotgani ham ko‘rinadi.
- Jadval (Excel): qator = **qavat + xonadon**, ustun = **ish turi**.

**Yo‘q:** blokni 3 ta seksiyaga bo‘lish — g‘oya, shart emas.

Boshqa tillar: [EN](./TZ-XBuild-en.md) · [RU](./TZ-XBuild-ru.md)

---

# 1. Uch maydon roli va zanjir

Har kuni **Starshiy usta** va **Sifat nazoratchisi** ish % yozadi (0 / 50 / 100). Kunlik yozuvni **tasdiqlash shart emas**.

Ish 100% bo‘lgach faqat **Sifat nazoratchisi** bosadi: «ish haqiqatan bitgan». Starshiy usta 100% ni tasdiqlay olmaydi.

Tasdiqlangan ish **Naryadchik** ro‘yxatiga tushadi. U smetadagi 100 m² ni o‘lchaydi (96, 98, 105…). Shu **fakt son** Mehnatga va buxgalteriyaga ketadi. Oylik smeta 100 m² ga emas, naryadchik soniga.

| Rol (ekranda) | Login kodi | Nima qiladi | Nima qilmaydi |
|---|---|---|---|
| Starshiy usta | mavjud `usta` | Kunlik 0/50/100, material, QR | 100% «bitgan» tasdiq |
| Sifat nazoratchisi | **yangi** `quality_inspector` | Kunlik % + faqat u 100% yopadi | Oylik, o‘lchov |
| Naryadchik | **yangi** `naryadchik` | Faqat yopilgan ishni ko‘radi, m² yozadi | Kunlik %, 100% yopish |
| Prorab | mavjud `foreman` | Smeta, ombor, obyekt | Har kuni ish tasdig‘i **yo‘q** |
| Бухгалтер | mavjud `accountant` | Oylikni naryad raqamidan chiqaradi | m² o‘zi o‘ylab yozmaydi |

Eski `supervisor` — HRM. Uni sifat nazoratchisiga aylantirmang.

**Qayerda hozir:** `/users`, `backend/src/models/User.js`, `frontend/src/config/navigation.js`. Usta faqat `/usta/*`. Kunlik ish % **yo‘q**. Prorab smetaga xarajat yozadi, ishni yopmaydi.

**Qayerda qilish:** `User.role` enum, `/users` select, `frontend/src/utils/format.js`. Kunlik % — jadval yacheykasi (§2), emas `/stages` progress. Naryadchik: `/naryad`. 100% yopish — faqat `quality_inspector`.

**Tayyor:** ikkita yangi login bor; usta 100% yopolmaydi; nazoratchi yopadi; naryadchik faqat yopilgan ishni ko‘radi.

---

# 2. Ish jarayoni jadvali

Sidebar **Қурилиш** ga yangi sahifa **Иш жараёни** (`/work-journal`). Bu `/stages` emas.

Primer: `docs/examples/Ish-rejasi-Ohirgi-3-Blok.xlsx`

- `Лист1` — ishlar ketma-ketligi (Шахта тункаси, Акфа ромлар, МДФ эшик…).
- `6-Дом` / `7-Дом` — bitta blok.

**Jadval**

- Chap: **Этаж** + **Хонадон рақами** (shu blokdagi `Apartment`).
- Yonida: starshiy usta va sifat nazoratchisi.
- Tepada: **1-Этап | 2-Этап | 3-Этап…**, ostida ish nomi.
- Yacheyka: bo‘sh / foiz / **Битган** (= 100%).

Kunlik 0/50/100 shu yacheykaga yoziladi. 100% = Битган; nazoratchi yopadi → naryadchik.

Excel «Этап» ≠ xBuild `/stages` (Пойдевор, Каркас). Bu — **ish turlari katalogi**.

**Qayerda hozir:** bunday grid **yo‘q**. Kvartiralar `/apartments`. Bosqichlar `/stages` — blok darajasi.

**Qayerda qilish:** `frontend/src/config/navigation.js` → `/work-journal`. Yangi model: ish turi + yacheyka (projectId, floor, apartmentId, workTypeId, percent, closedBy).

**Tayyor:** blok ochilganda Excel `6-Дом` ga o‘xshaydi; Битган aniq; 100% yopish naryadchikka ketadi.

---

# 3. Mehnat — faqat naryaddan keyin

**Қурилиш → Смета → Харажатлар → Меҳнат** ga oldindan qo‘lda yozilmasin.

Oqim: nazoratchi yopdi → naryadchik o‘lchadi (96 m²) → tizim **ikkita tomonga** yozadi:

1. Smeta, kategoriya **Меҳнат** (`StageExpense`).
2. **Бухгалтерия маоши** (`/payroll`).

Mijoz: oylik mehnat yopilgach; oldin 100 m² yozilsa 2–3 m² xato katta pul.

**Qayerda hozir:** `/smeta` Харажатлар; admin/foreman; `POST /api/v1/stage-expenses`. Бухгалтер smetani ko‘rmaydi. Mehnat → payroll **yo‘q**.

**Qayerda qilish:** naryadsiz Mehnat yaratish taqiqlansin. Naryad saqlangach expense + payroll (fakt × narx). UI: «Naryad 96 m²».

**Tayyor:** Mehnat faqat naryaddan keyin; smeta va payroll bir xil 96 m².

---

# 4. Smeta materiali = ombor katalogi

Erkin matn adashadi. Smeta qatorida katalogdan tanlash: `Material.name`, `brand`, `manufacturer`.

Material qatorlarida `materialId` majburiy. Ekran: nom · marka · ishlab chiqaruvchi.

**Qayerda:** `/smeta`, `/materials`, floor-smeta. Model: `backend/src/models/Material.js`.

**Tayyor:** smetadagi beton ombordagi marka/ishlab chiqaruvchi bilan bir xil.

---

# 5. Bo‘sh qavatlar va kim qayerda

Blokda ko‘rinsin: qaysi qavat **bo‘sh**, qaysida **kim** ishlayapti (usta + nazoratchi).

**Qayerda hozir:** `/ustas`, `/users` — faqat `assignedBlocks`. `/projects/:id`.

**Qayerda qilish:** blok kartasi — qavatlar bo‘sh/band; bandda ismlar; filtr «faqat bo‘sh».

**Tayyor:** bo‘sh qavat aniq; band qavatda odamlar ko‘rinadi.

---

# 6. Brigada shartnomasi — ikki etap

Sotuv shablonlari (`/sales-department/contract-templates`) qoladi. Brigada uchun alohida, **buxgalteriyada**:

1. Birinchi (yuzaki) — ish oldidan, taxminiy 100 m².
2. Ikkinchi (qattiq) — naryaddan keyin, fakt 90/96 m².

**Qayerda hozir:** faqat sotuv DOCX.

**Tayyor:** buxgalter ikkala yozuvni bir ishga bog‘laydi; yakuniy son = naryad.

---

# 7. Ombor: eski material qidiruvi

Ta’minotchiga bog‘langan **eski** materiallar qidiruv va **Кирим** da chiqsin, nafaqat yangilari.

**Qayerda:** `/warehouse` Кирим, `GET /api/v1/suppliers/:id/materials`, `populateSupplierMaterials`.

**Tayyor:** o‘tgan yili bog‘langan material shu ta’minotchida topiladi.

---

# 8. Босқичлар ro‘yxatida qavat

`/stages` da obyekt/blok bor, **qavat yo‘q**. Qo‘shing: `Stage.floorNumber`. Umumiy bosqich: «умумий».

**Tayyor:** ro‘yxatdan qavat ko‘rinadi, smetani ochmasdan.

---

# 9. Ombor: dollar kursi va jami

USD kirim qaytarish **xarid kursi** bilan (masalan 11), bugungi kurs emas. Ro‘yxatda **jami**.

**Qayerda:** `/warehouse` `stockValueUZS` / `stockValueUSD`; `/exchange-rates`.

**Tayyor:** 11 da olingan 11 da qaytadi; jami qator bor.

---

# 10. Inventarizatsiya qidiruvi

`/inventory` ichida (`Inventory.jsx`) material **Қидириш** (nom / marka).

**Tayyor:** 200 qatorni nom bilan filtrlash mumkin.

---

# LLM xarita

| # | Hozir | O‘zgarish |
|---|---|---|
| 1 | `User.role`, `/usta/*` | + `quality_inspector`, `naryadchik`; `/naryad` |
| 2 | yo‘q | `/work-journal` + Excel primer |
| 3 | `StageExpense` labor, `/payroll` | faqat naryad qty |
| 4 | `Material` | smetada `materialId` |
| 5 | `assignedBlocks` | bo‘sh/band qavatlar |
| 6 | sotuv shablon | ikki brigada shartnomasi |
| 7 | `GET /suppliers/:id/materials` | eski SKU qidiruv |
| 8 | `/stages` | `floorNumber` |
| 9 | ombor USD | kirim FX + jami |
| 10 | `/inventory` | ichki qidiruv |

Excel: `Битган` = 100%. Bitta punkt — bitta PR.
