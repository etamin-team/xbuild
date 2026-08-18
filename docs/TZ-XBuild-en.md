# TZ xBuild — roles, work journal, labor, warehouse

**Version:** 1.0 · **Date:** 18 Aug 2026 · **Language:** English  
**Source:** client meeting notes + written spec + Excel `docs/examples/Ish-rejasi-Ohirgi-3-Blok.xlsx` (sheets `Лист1`, `6-Дом`, `7-Дом`)  
**Code:** only after this TZ is approved. **One item per PR.**

**Locked rules**

- Labor (Mehnat) and payroll — **only after naryadchik measures**. The inspector only closes “work is done”.
- Existing `supervisor` (HRM “Назоратчи”) is **untouched**. Construction gets a **new login**.
- Empty floors are visible; busy floors show **who** works there.
- Journal grid (Excel): row = **floor + apartment**, column = **work type**.

**Out of scope:** splitting one block into 3 sections.

Other languages: [UZ](./TZ-XBuild-uz.md) · [RU](./TZ-XBuild-ru.md)

---

# 1. Three field roles and the chain

Every day **Senior usta** and **Quality inspector** mark work % (0 / 50 / 100). **No daily confirmation.**

When the job hits 100%, only the **Quality inspector** closes “work is actually done”. Senior usta cannot close 100%.

Closed jobs appear for **Naryadchik**. He measures smeta 100 m² → 96, 98, 105…. That **measured qty** goes to Mehnat and to accounting. Payroll uses naryad qty, not smeta 100 m².

| On-screen role | Login code | Does | Does not |
|---|---|---|---|
| Senior usta | existing `usta` | Daily 0/50/100, materials, QR | Close 100% “done” |
| Quality inspector | **new** `quality_inspector` | Daily % + only they close 100% | Payroll, measuring |
| Naryadchik | **new** `naryadchik` | Sees only closed jobs, writes m² | Daily %, closing 100% |
| Foreman (prorab) | existing `foreman` | Smeta, warehouse, objects | Daily work confirm |
| Accountant | existing `accountant` | Payroll from naryad figure | Invent m² |

Do not turn HRM `supervisor` into the quality inspector.

**Where now:** `/users`, `backend/src/models/User.js`, `frontend/src/config/navigation.js`. Usta only `/usta/*`. No daily work %. Foreman posts smeta expenses, does not close work.

**Where to change:** `User.role` enum, `/users` select, `frontend/src/utils/format.js`. Daily % lives in journal cells (§2), not `/stages` progress. Naryadchik page `/naryad`. Close-100% button: `quality_inspector` only.

**Done when:** two new logins exist; usta cannot close 100%; inspector can; naryadchik sees only closed jobs.

---

# 2. Work journal grid

New Construction sidebar page **Иш жараёни** (`/work-journal`). This is not `/stages`.

Primer: `docs/examples/Ish-rejasi-Ohirgi-3-Blok.xlsx`

- `Лист1` — work sequence (shaft, Akfa frames, MDF doors…).
- `6-Дом` / `7-Дом` — one block.

**Grid**

- Left: **floor** + **apartment number** (`Apartment` on that block).
- Beside: senior usta and quality inspector.
- Top: **Stage 1 | Stage 2 | Stage 3…** with work names under each.
- Cell: empty / percent / **Битган** (= 100%).

Daily 0/50/100 writes into that cell. 100% = Done; inspector closes → naryadchik.

Excel “Этап” is **not** xBuild `/stages` (foundation, frame). It is a **work-type catalog**.

**Where now:** no such grid. Apartments on `/apartments`. Stages on `/stages` are block-level.

**Where to change:** `frontend/src/config/navigation.js` → `/work-journal`. New models: work type + cell (projectId, floor, apartmentId, workTypeId, percent, closedBy).

**Done when:** a block looks like Excel `6-Дом`; Done is obvious; closing 100% sends the row to naryadchik.

---

# 3. Mehnat only after naryad

Do not type labor by hand into **Construction → Smeta → Expenses → Mehnat** up front.

Flow: inspector closes → naryadchik measures (96 m²) → system writes **two ways**:

1. Smeta category **labor / Меҳнат** (`StageExpense`).
2. **Payroll** (`/payroll`, `BuxgalteriyaPayroll`).

Client: salary after Mehnat is closed; writing 100 m² early costs money when the truth is 96.

**Where now:** `/smeta` Expenses; admin/foreman; `POST /api/v1/stage-expenses`. Accountant cannot see smeta. No Mehnat → payroll link.

**Where to change:** block labor expenses without a naryad. On naryad save, post expense + payroll (qty × rate). UI: “Naryad 96 m²”.

**Done when:** Mehnat appears only after naryad; smeta and payroll show the same 96 m².

---

# 4. Smeta material = warehouse catalog

Free-text names drift. Pick from catalog: `Material.name`, `brand`, `manufacturer`.

`materialId` required on material lines. Screen shows name · brand · manufacturer.

**Where:** `/smeta`, `/materials`, floor-smeta. Model: `backend/src/models/Material.js`.

**Done when:** “бетон” in smeta matches warehouse brand/manufacturer.

---

# 5. Empty floors and who works where

On the block, show which floors are **empty** and which have **who** (usta + inspector).

**Where now:** `/ustas`, `/users` — `assignedBlocks` only. Block page `/projects/:id`.

**Where to change:** block card — floor list empty/busy; names on busy floors; filter “empty only”.

**Done when:** empty floors are obvious; busy floors name the people.

---

# 6. Brigade contract — two stages

Keep apartment sale templates. For brigades, **in accounting**:

1. First (draft) — before work, planned 100 m².
2. Second (binding) — after naryad, actual 90/96 m².

**Where now:** sales DOCX only.

**Done when:** accountant stores both records on one job; final qty = naryad.

---

# 7. Warehouse: old supplier material search

**Old** materials linked to a supplier must appear in search and **Kirim**, not only newly linked ones.

**Where:** `/warehouse` receipt, `GET /api/v1/suppliers/:id/materials`, `populateSupplierMaterials`.

**Done when:** a material linked last year still finds on that supplier’s receipt.

---

# 8. Floor on the stages list

`/stages` shows object/block, **not floor**. Add `Stage.floorNumber`. General stages: “general”.

**Done when:** the list shows the floor without opening smeta.

---

# 9. Warehouse: USD rate and total

USD receipts return at the **purchase FX** (e.g. 11), not today’s ticker. Show a **grand total**.

**Where:** `/warehouse` `stockValueUZS` / `stockValueUSD`; `/exchange-rates`.

**Done when:** stock bought at 11 returns at 11; a sum line is visible.

---

# 10. Search inside inventory

On `/inventory` (`Inventory.jsx`), add material **search** (name / brand) inside the open count.

**Done when:** a 200-row inventory filters by name.

---

# LLM map

| # | Today | Change |
|---|---|---|
| 1 | `User.role`, `/usta/*` | + `quality_inspector`, `naryadchik`; `/naryad` |
| 2 | none | `/work-journal` + Excel primer |
| 3 | labor expense, `/payroll` | only after naryad qty |
| 4 | `Material` | `materialId` on smeta lines |
| 5 | `assignedBlocks` | empty/busy floors |
| 6 | sale templates | two brigade contracts |
| 7 | supplier materials GET | old SKUs in search |
| 8 | `/stages` | show `floorNumber` |
| 9 | warehouse USD | freeze receipt FX + total |
| 10 | `/inventory` | in-document search |

Excel `Битган` = 100%. One TZ item = one PR.
