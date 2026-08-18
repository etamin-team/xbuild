# TZ xBuild — rollar, ish jarayoni, mehnat, ombor

**Versiya:** 1.0 · **Sana:** 18.08.2026  
**Tillar:** O‘zbek / English  
**Manba:** mijoz audio + siz yozgan matn + Excel `docs/examples/Ish-rejasi-Ohirgi-3-Blok.xlsx` (varaqlar `6-Дом`, `7-Дом`, `Лист1`)  
**Kodga o‘tish:** faqat shu TZ tasdiqlangandan keyin

Kelishilgan qoidalar (savol–javob):

- Mehnat va oylik — **faqat naryadchik o‘lchagandan keyin**. Nazoratchi faqat «ish bitgan» deb yopadi.
- Tizimdagi eski rol `supervisor` («Назоратчи», HRM) **tegılmaydi**. Qurilish uchun **yangi login**.
- Bo‘sh qavatlar **ko‘rinadi**; band qavatlarda **kim ishlayotgani** ham ko‘rinadi.
- Jadval — Excel primer: qator = **qavat + xonadon**, ustun = **ish turi** (1-etap, 2-etap…).

Qo‘shilmaydi: «bitta blokni 3 ta seksiyaga bo‘lish» — g‘oya, shart emas.

---

# 1. Uch maydon roli va zanjir

## UZ — Nima qilish kerak

Yangi zanjir:

1. Har kuni **Starshiy usta** va **Sifat nazoratchisi** ish % yozadi (0 / 50 / 100). Kunlik yozuvni **tasdiqlash shart emas**.
2. Ish 100% bo‘lgach faqat **Sifat nazoratchisi** bosadi: «ish haqiqatan bitgan». Starshiy usta 100% ni tasdiqlay olmaydi.
3. Tasdiqlangan ish **Naryadchik** ro‘yxatiga tushadi. U smetadagi 100 m² ni o‘lchaydi (96, 98, 105…).
4. Shu **fakt son** Mehnatga va buxgalteriyaga ketadi. Oylik smeta 100 m² ga emas, naryadchik soniga.

**Kim:**

| Rol (ekranda) | Login kodi | Nima qiladi | Nima qilmaydi |
|---|---|---|---|
| Starshiy usta | mavjud `usta` | Kunlik 0/50/100, material, QR | 100% «bitgan» tasdiq |
| Sifat nazoratchisi | **yangi** `quality_inspector` | Kunlik % + faqat u 100% yopadi | Oylik, o‘lchov |
| Naryadchik | **yangi** `naryadchik` | Faqat yopilgan ishni ko‘radi, m² yozadi | Kunlik %, 100% yopish |
| Prorab | mavjud `foreman` | Smeta, ombor, obyekt | Har kuni ish tasdig‘i **yo‘q** |
| Бухгалтер | mavjud `accountant` | Oylikni naryad raqamidan chiqaradi | m² o‘zi o‘ylab yozmaydi |

Eski `supervisor` (Назоратчи) — HRM. Uni sifat nazoratchisiga aylantirmang.

**Qayerda hozir:** `/users` rol enum `backend/src/models/User.js`; sidebar `frontend/src/config/navigation.js`; usta faqat `/usta/*`. Kunlik ish % **yo‘q**. Prorab smetaga xarajat yozadi, ishni yopmaydi.

**Qayerda qilish:**

- Yangi rollar: `User.role` enum, `/users` select, `roleConfig` (`frontend/src/utils/format.js`).
- Usta/nazoratchi kunlik %: yangi UI (jadval yacheykasi, §2) — **emas** `/stages` dagi erkin 0–100 progress (u faqat admin).
- Naryadchik sahifasi: yangi route, masalan `/naryad`.
- 100% yopish tugmasi: faqat `quality_inspector`.

## EN — What to build

Daily marks (0/50/100) by senior usta + quality inspector, **no daily confirm**. At 100% only the quality inspector closes “work is actually done”. Closed jobs go to naryadchik, who measures m². Payroll uses measured qty, not smeta 100 m².

Reuse `usta` and `foreman`. Add `quality_inspector` and `naryadchik`. Do not reuse HRM `supervisor`. Foreman keeps smeta/warehouse; he no longer confirms daily work.

**Done when:** two new logins exist; usta cannot close 100%; inspector can; naryadchik sees only closed jobs; accountant never invents m².

---

# 2. Ish jarayoni jadvali (Excel primer)

## UZ — Nima qilish kerak

Sidebar **Қурилиш** ga yangi sahifa: **Иш жараёни** (masalan `/work-journal`). Bu `/stages` (Босқичлар) emas — Excel dagi jurnal.

Primer: `docs/examples/Ish-rejasi-Ohirgi-3-Blok.xlsx`

- `Лист1` — ishlar ketma-ketligi (1-Этап Шахта тункаси, 2-Этап шахта бетони, Акфа ромлар, МДФ эшик…).
- `6-Дом` / `7-Дом` — bitta blok/uy.

**Jadval:**

- Chap: **Этаж** + **Хонадон рақами** (xBuild kvartiralari: `Apartment` shu blokda).
- Yonida: **Назоратчи** (starshiy usta) va **Сифат назоратчиси** shu qator uchun.
- Tepada guruhlar **1-Этап | 2-Этап | 3-Этап…**, ostida ish nomi (Акфа ромлар, Шахта тункаси, Сув монтаж…).
- Yacheyka: bo‘sh / foiz (`0.5`, `90%`) / **Битган** (= 100%). Excel dagi `(сс)` `(м)` izoh ixtiyoriy.

Kunlik 0/50/100 shu yacheykaga yoziladi (usta + sifat nazoratchisi). 100% = Битган; keyin nazoratchi yopadi → naryadchikka.

Sahifada nazoratchining qilgan ishlari (faoliyati) ko‘rinadi.

**Muhim:** Excel «Этап» ≠ xBuild `/stages` tipi (Пойдевор, Каркас). Bu — **ichki ish turlari katalogi** (ketma-ket). Alohida справочник, smeta qatoriga keyin bog‘lash mumkin.

**Qayerda hozir:** bunday grid **yo‘q**. Kvartiralar sotuvda `/apartments`. Bosqichlar `/stages` — blok darajasi, xonadon yo‘q.

**Qayerda qilish:**

- Nav: `frontend/src/config/navigation.js` → Қурилиш, `/work-journal`.
- Katalog: yangi model (ish turi: nom, tartib, etap raqami, blok/shablon).
- Yacheyka: yangi model (projectId, floor, apartmentId, workTypeId, percent 0–100, closedBy inspector, closedAt).
- Ko‘rish: usta va sifat nazoratchisi (o‘z qatorlari); admin/prorab butun blok; naryadchik — faqat yopilgan.

## EN — What to build

New Construction page **Work journal** (`/work-journal`), copied from the Excel primer — not a clone of `/stages`.

Rows = floor + apartment. Columns = ordered finishing work types grouped as Stage 1, 2, 3… (Akfa frames, shaft, plumbing, gypsum…). Cells = % or Done (100%), fed by daily usta/inspector marks. Show assigned senior usta and quality inspector on the row.

These “Excel stages” are a **work-type catalog**, not `Stage.type` (foundation/frame).

**Done when:** opening a block looks like the Excel sheets `6-Дом`/`7-Дом`; empty cell vs Битган is obvious; inspector close at 100% sends the row to naryadchik.

---

# 3. Mehnat smetada va buxgalteriyada — faqat naryaddan keyin

## UZ — Nima qilish kerak

**Қурилиш → Смета → Харажатлар → Меҳнат** ga oldindan qo‘lda m²/summa yozilmasin.

Oqim: nazoratchi yopdi → naryadchik o‘lchadi (96 m²) → tizim **ikkita tomonga** yozadi:

1. Shu bosqich/qavat smetasida kategoriya **labor / Меҳнат** (`StageExpense`).
2. **Бухгалтерия маоши** (`/payroll`, model `BuxgalteriyaPayroll`) — oylik shu songa.

Sabab (mijoz): «mehnat yopilgach oylik»; 100 m² deb oldin yozilsa 2–3 m² xato katta pul.

**Qayerda hozir:** `/smeta` tab Харажатлар; `canEdit` = admin/foreman; `POST /api/v1/stage-expenses`. Бухгалтер smetani **ko‘rmaydi**. Mehnat → payroll bog‘lanish **yo‘q**.

**Qayerda qilish:**

- Mehnat qatorini naryad tasdig‘isiz yaratishni taqiqlash (yoki faqat naryadchik/sistema).
- Naryad saqlangach expense + payroll yozuvi (fakt qty × kelishilgan narx).
- UI da Mehnat yonida: «Naryad 96 m²» havolasi.

## EN — What to build

Do not type labor into smeta expenses before measurement. After naryadchik saves qty, the system posts **labor** on `/smeta` → Харажатлар and a payroll line on `/payroll`. Accountant does not invent m².

**Now:** admin/foreman type labor anytime; accountant has no smeta; no bridge.

**Done when:** labor line appears only after naryad; both smeta and payroll show the same 96 m²; entering 100 m² before naryad is blocked.

---

# 4. Smeta materiali = ombor katalogi (nom + marka + ishlab chiqaruvchi)

## UZ — Nima qilish kerak

Erkin matn «beton M450» smeta va omborda adashadi. To‘g‘ri: smeta qatorida **katalogdan** tanlash.

Katalogda allaqachon bor: `Material.name`, `brand`, `manufacturer` (`backend/src/models/Material.js`).

Smeta item / xarajatga `materialId` majburiy (material qatorlarida). Ekranda: nom · marka · ishlab chiqaruvchi — ombor bilan bir xil.

**Qayerda:** `/smeta` Режа va Харажатлар; `/materials`; floor-smeta items.

## EN — What to build

Smeta material lines pick a catalog `Material` (name + brand + manufacturer), not free text. `materialId` required on material expenses so xarajatlar cannot drift from warehouse names.

**Done when:** adding “бетон” in smeta shows the same brand/manufacturer as `/materials`.

---

# 5. Blokda bo‘sh qavatlar va kim qayerda ishlaydi

## UZ — Nima qilish kerak

Usta/nazoratchi blokka bog‘langach, ko‘rinsin: qaysi qavat **bo‘sh** (hech kim yo‘q), qaysida **kim** ishlayapti.

**Qayerda hozir:** `/ustas` va `/users` — faqat `assignedBlocks`. Qavat biriktirish **yo‘q**. Obyekt: `/projects/:id`.

**Qayerda qilish:**

- Blok kartasi `/projects/:id` (yoki `/ustas`): qavatlar ro‘yxati — bo‘sh / band.
- Band: starshiy usta + sifat nazoratchisi ismlari (jadval §2 dagi biriktiruv).
- Ixtiyoriy filtr: «faqat bo‘sh qavatlar».

## EN — What to build

On the block, show empty floors (nobody working) and occupied floors with who works there (senior usta + inspector). Today assignment is block-only (`assignedBlocks`).

**Done when:** a floor with no usta/inspector is clearly empty; a busy floor names the people.

---

# 6. Brigada shartnomasi — ikki etap (buxgalteriya)

## UZ — Nima qilish kerak

Sotuvdagi kvartira shablonlari (`/sales-department/contract-templates`) qoladi. Qurilish brigadasi uchun **alohida**:

1. **Birinchi** (yuzaki) — ish oldidan: taxminiy 100 m².
2. **Ikkinchi** (qattiq) — naryaddan keyin: fakt 90/96 m².

Joyi: **Buxgalteriya** (yangi bo‘lim yoki `/buxgalteriya` ostida), chunki pul shu yerda.

**Qayerda hozir:** faqat sotuv DOCX. `Worker.contractType` — faqat maydon, fayl yo‘q.

## EN — What to build

Two brigade contracts in accounting: draft before work (planned m²), final after naryad (measured m²). Do not reuse apartment sale templates.

**Done when:** accountant can store both files/records tied to the same job; final qty matches naryad.

---

# 7. Ombor: ta’minotchida eski material qidiruvi

## UZ — Nima qilish kerak

Ta’minotchiga bog‘langan **yangi** materiallar qidiruvda chiqadi, **eskilari** yo‘q. Кирим da ham eski yo‘q. Mijoz: database.

**Qayerda:** `/warehouse` Кирим + `GET /api/v1/suppliers/:id/materials` (`backend/src/routes/suppliers.js`, `populateSupplierMaterials`). Katalog `/materials`.

**Qilish:** ta’minotchi `materials[]` dagi barcha tarixiy `materialId` (inactive/eski nom bo‘lsa ham) kirim qidiruviga tushsin. Faqat oxirgi biriktirilganlar bilan cheklanmasin. Qidiruv nom, marka, ishlab chiqaruvchi bo‘yicha.

## EN — What to build

Fix supplier-linked material search so **old** linked SKUs appear in kirim, not only newly attached ones. Root likely `populateSupplierMaterials` dropping legacy ids.

**Done when:** a material linked last year still appears when searching that supplier on receipt.

---

# 8. Босқичлар ro‘yxatida qavat

## UZ — Nima qilish kerak

`/stages` da hozir obyekt/loyiha (blok) bor, **qavat yo‘q**. Qo‘shing: obyekt · loyiha/blok · **qavat** (`Stage.floorNumber`, `/smeta` dagi bog‘lash).

Umumiy bosqich (майдон тайёрлаш): «умумий», raqam yo‘q.

## EN — What to build

Add a **floor** column/chip on `/stages` next to project/block. Use existing `floorNumber`. General stages show “general”, not a fake floor.

**Done when:** list answers “which floor is this stage on” without opening smeta.

---

# 9. Ombor: dollar kursi va jami summa

## UZ — Nima qilish kerak

Кирим USD da bo‘lsa, qaytarish **shu xarid kursi** bilan (masalan 11), bugungi ticker emas. Ro‘yxatda **jami** (konvertatsiya qilingan) ko‘rinsin.

**Qayerda:** `/warehouse` `stockValueUZS` / `stockValueUSD`; `/exchange-rates`.

**Qilish:** har bir partiya/kirimda kursni saqlash; jami qator; qaytarish shu kursda.

## EN — What to build

Keep the FX rate of each USD receipt. Returns and totals use that rate, not the live ticker. Show a converted **grand total** on the warehouse stock view.

**Done when:** stock bought at 11 is valued/returned at 11, and a sum line is visible.

---

# 10. Inventarizatsiya ichida material qidiruvi

## UZ — Nima qilish kerak

`/inventory` — **Инвентаризация**. Hujjat ochilganda (`items[]`) **Қидириш** yo‘q. Har bir inventarizatsiya ichiga material qidiruvi (nom / marka).

**Qayerda:** `frontend/src/pages/inventory/Inventory.jsx`.

## EN — What to build

Add in-document material search on inventory count rows. List page may stay unfiltered; the opened count must be searchable.

**Done when:** a 200-line inventory can be filtered by material name without scrolling.

---

# LLM uchun qisqa xarita / LLM map

| # | Route / model today | Change |
|---|---|---|
| 1 | `User.role`, `/users`, `/usta/*` | + `quality_inspector`, `naryadchik`; 100% close; `/naryad` |
| 2 | none | `/work-journal` + work-type catalog + cell % ; Excel primer |
| 3 | `StageExpense` labor, `/payroll` | write both only after naryad qty |
| 4 | `Material` + smeta items | require `materialId` on material lines |
| 5 | `assignedBlocks`, `/projects/:id` | empty/busy floors + names |
| 6 | sale templates only | two brigade contracts in buxgalteriya |
| 7 | `GET /suppliers/:id/materials` | old linked materials in kirim search |
| 8 | `/stages` | show `floorNumber` |
| 9 | warehouse stock USD | freeze receipt FX; show total |
| 10 | `/inventory` | search inside items |

Implement **one TZ item at a time**. Do not guess cell meaning: Excel `Битган` = 100%, number = fraction or percent of that apartment × work type.
