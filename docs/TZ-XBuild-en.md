# xBuild technical specification

**Site roles, work journal, labor (Mehnat), warehouse**

| | |
|---|---|
| **Product** | xBuild |
| **Document version** | 1.1 |
| **Date** | 18 August 2026 |
| **Status** | For client approval. No code until this document is signed off. |
| **Language** | English |
| **Source** | Client call, written notes, Excel journal primer |
| **Attachment** | [Ish-rejasi-Ohirgi-3-Blok.xlsx](./examples/Ish-rejasi-Ohirgi-3-Blok.xlsx) (sheets `Лист1`, `6-Дом`, `7-Дом`) |

Other languages: [O‘zbek](./TZ-XBuild-uz.md) · [Русский](./TZ-XBuild-ru.md)

---

## 0. Why this document exists

xBuild already has estimates (smeta), warehouse, and the roles **usta** and **foreman**. It does **not** have a clear chain for: **who marks daily percent**, **who says the work is actually done**, **who measures the meters**, and **where payroll numbers come from**.

On site this already lives in Excel. The job is to put that journal into the product and close the related gaps (labor cost, brigade contracts, warehouse).

This text is for the client: the pain, how the product works today, what we will build, and how we know it is done. Every item below uses the same structure.

---

## 1. Glossary

| Term | Meaning |
|---|---|
| **Senior usta** | Site foreman of the brigade. Every day marks 0 / 50 / 100% for a work type in an apartment. Takes materials, uses QR. **Cannot** close work as “done” for payroll. |
| **Quality inspector (Sifat nazoratchisi)** | Quality control on the construction site. Also marks daily %. When work is 100%, **only this person** presses “work is actually done”. **New** login in the product. |
| **Naryadchik** | Measurer. Sees **only** jobs that were closed. Enters actual qty (smeta 100 m² → 96 / 98 / 105). **New** login. |
| **Foreman (prorab)** | Smeta, warehouse, objects. Does **not** confirm daily completion and does **not** start payroll. |
| **Accountant** | Pays **only** from the naryadchik figure. Does not invent m². |
| **Supervisor (HRM “Назоратчи”)** | Old HR role. **Not** a site role. We do not rename it or reuse it as the quality inspector. |
| **Ish jarayoni (work journal)** | Finishing grid: rows = floor + apartment, columns = work types (like Excel). This is **not** the Bosqichlar / stages list. |
| **Bosqichlar / smeta stages** | Large object stages (foundation, frame, block finishing). A different thing. |
| **“Этап” in Excel** | A group of finishing work types: Stage 1, Stage 2… (Akfa, shaft, gypsum…). A work-type catalog, not an xBuild stage type. |
| **Mehnat** | Labor cost line in smeta. Appears **only after** the naryadchik measurement. |
| **Naryad** | Measurement document: actual m² (or other units) for a closed job. |
| **Bitgan** | In Excel = 100%. The journal cell is finished. |

---

## 2. The chain (the rule that must not break)

```text
Every day:
  Senior usta marks 0 / 50 / 100
  Quality inspector marks 0 / 50 / 100
  Nobody else “confirms” that mark — it is live immediately

When both are at 100%:
  Only the quality inspector presses “work is done”
  Senior usta does not see / cannot press that button

After close:
  The job appears for the naryadchik
  He measures (e.g. 96 m² instead of smeta 100)
  The system writes both:
    1) Mehnat in smeta = 96
    2) Payroll in accounting = 96 × rate
```

**Why.** If payroll uses smeta 100 m² and the truth is 96, a 2–4 m² error on one job becomes serious money on a whole building. The client was explicit: pay **after** Mehnat is closed, and **only the naryadchik** may set the meters.

**What we will not do in this chain**

- A third person confirming the daily percent.
- Senior usta closing “done”.
- Foreman typing Mehnat by eye before measurement.
- Reusing the HR “Назоратчи” role.

**Out of this TZ (ideas, not in scope)**

- Splitting one block into 3 sections.
- Face ID.
- Quality score 1–5.

---

## 3. Item list

| # | Topic | Type |
|---|---|---|
| 1 | Three field roles and the close chain | New logic + 2 new roles |
| 2 | Work journal “Ish jarayoni” like Excel | New page |
| 3 | Mehnat and payroll only after naryad | New logic |
| 4 | Smeta material = warehouse card | Smeta change |
| 5 | Empty and busy floors on the block | Object page change |
| 6 | Two brigade contracts in accounting | New records |
| 7 | Old supplier materials missing in search | Bug fix |
| 8 | Floor on the stages list | List change |
| 9 | USD rate on return and warehouse total | Warehouse change |
| 10 | Search inside an inventory document | Screen change |

---

# Item 1. Three field roles and the close chain

### Problem

On site there are already three people with three different rights. The product does not match that:

- usta can do too much or too little;
- there is no construction quality-inspector login;
- there is no naryadchik;
- a foreman can “confirm work” out of habit, which the client **forbade**.

Without this, work cannot be closed honestly and payroll cannot be honest.

### Current state

Roles `usta`, `foreman`, `accountant` exist. Usta has a cabinet (materials, QR). Foreman runs smeta and warehouse. There is no daily percent per apartment and work type. There is no “work is actually done” button. There is no naryadchik.

Users also have “Назоратчи” — that is **HR**, not the site.

### Planned work

1. Keep senior usta, but **forbid** closing the job as 100% done.
2. Add **Quality inspector**. Daily % plus the **only** close button.
3. Add **Naryadchik**. Sees **only closed** jobs and enters the measurement.
4. Foreman stays out of daily close.
5. Accountant does not type m² by hand.

| On-screen role | Login | Does | Does not |
|---|---|---|---|
| Senior usta | existing `usta` | Daily 0/50/100, materials, QR | Close as done |
| Quality inspector | **new** `quality_inspector` | Daily % and close at 100% | Measure, payroll |
| Naryadchik | **new** `naryadchik` | Measure closed jobs | Daily %, closing |
| Foreman | existing `foreman` | Smeta, warehouse, objects | Daily “yes, done” |
| Accountant | existing `accountant` | Payroll from naryad | Invent m² |

### Example

Apartment 45, work “Akfa”. Usta marks 100. Inspector marks 100 and presses done. Usta does not see that button. Naryadchik sees the row, measures 98 m². Payroll uses 98, not 100.

### Acceptance

- Users can be created as quality inspector and naryadchik.
- Usta cannot close a job as done.
- Inspector can.
- Naryadchik does not see open jobs.
- HR “Назоратчи” is unchanged.

---

# Item 2. Work journal “Ish jarayoni”

### Problem

Finishing plans live in Excel. A foreman or the client opens a house sheet and immediately sees: which apartment, which work type, what percent, **Bitgan** or empty.

xBuild has no such screen. **Bosqichlar** are large block stages (foundation, frame), not an “apartment × finishing type” grid. Forcing the Excel into Bosqichlar would mix two ideas: people would think “Stage 1 Akfa” is the same as a smeta stage.

### Current state

Apartments exist separately. Stages are block-level. There is no grid like sheet `6-Дом`.

Client primer: [Ish-rejasi-Ohirgi-3-Blok.xlsx](./examples/Ish-rejasi-Ohirgi-3-Blok.xlsx)

- `Лист1` — work order (shaft, Akfa, MDF doors, …).
- `6-Дом` / `7-Дом` — one block: rows = floor + apartment number, columns = work types grouped as Stage 1, Stage 2…

### Planned work

New page: **Construction → Ish jarayoni**.

Same layout as Excel:

- left — **floor** and **apartment number**;
- beside — senior usta and quality inspector on the row (if set);
- top — groups **Stage 1 | Stage 2 | Stage 3…** with work names under them;
- cell — empty, percent (0 / 50 / 100), or **Bitgan**.

Daily % from item 1 is written **in this cell**, not as Bosqichlar progress.

When the cell is 100% and the inspector has closed it, the row goes to the naryadchik (items 1 and 3).

### Example

Open a block like sheet `6-Дом`. Floor 8, apartment 45, column “Akfa”. Empty → 50 → 100 / Bitgan. After the inspector closes, the cell is not “just 100” — it is locked for measurement.

### Acceptance

- A block journal reads like Excel `6-Дом`.
- **Bitgan** is clearly 100%.
- It is a separate page, not renamed Bosqichlar.
- Closing 100% sends the job to the naryadchik.

---

# Item 3. Mehnat and payroll only after naryad

### Problem

Smeta is often filled early: Expenses → Mehnat gets 100 m² from the contract. Later the naryadchik measures 96. Four m² on one job is serious money on a building. The client pays **after** Mehnat is closed and **on the measured qty**, not on smeta.

Today the accountant cannot see smeta, and Mehnat can be typed by hand. There is no link naryad → Mehnat → payroll. The numbers drift.

### Current state

Foreman / admin posts smeta expenses, including labor. Payroll is a separate screen. Nothing guarantees the same quantity in both places.

### Planned work

1. **Block** creating a Mehnat line in smeta by hand up front.
2. Chain: inspector closes → naryadchik saves 96 m² → the system **writes both**:
   - smeta, Mehnat category: 96;
   - accounting payroll: 96 × rate.
3. The screen shows the source: “Naryad: 96 m²”. It cannot silently become 100.

### Example

Smeta for the job is 100 m². Naryad is 96. Mehnat expenses = 96. Payroll = 96. The accountant does not type 100.

### Acceptance

- No Mehnat line without a naryad.
- After naryad, smeta and payroll show the same number.
- Smeta 100 vs fact 96 is visible; payment uses fact.

---

# Item 4. Smeta material = warehouse card

### Problem

Smeta says “concrete” as free text. Warehouse has the same material with brand and manufacturer. Later nobody knows if it is the same item, whether it can be issued, or if stock is enough. Two catalogs drift apart.

### Current state

Warehouse cards have name, brand, manufacturer. Smeta lines are often typed by hand with no link to that card.

### Planned work

In smeta, pick the material **from the warehouse catalog**. The screen shows name · brand · manufacturer. A line without a warehouse card cannot be saved.

### Example

Pick “Concrete B25, brand X, plant Y” — the same card as in warehouse. Not two different “concretes”.

### Acceptance

Smeta material and warehouse material are one card. Brand and manufacturer match.

---

# Item 5. Empty and busy floors

### Problem

The client wants to see, per block: which floors are **empty** (nobody working) and which have **who** (usta, inspector). Today a person is tied to the whole block. Empty floor 7 next to busy floor 8 is invisible. Crews walk in blind or sit on a floor that already has people.

### Current state

Usta / staff are assigned to a block. There is no per-floor “empty / busy + names” picture.

### Planned work

On the block card, a floor list:

- empty floors clearly marked;
- busy floors show names (senior usta, quality inspector);
- filter “empty only”.

This version **shows** occupancy. Hard assignment “this usta only on floor 5” is optional later, only if the client asks.

### Example

Block 6: floors 2–4 empty, floor 5 “Usta Ali + Inspector Bek”. The foreman sees where people can go.

### Acceptance

Empty floors are obvious without calling the site. Busy floors show the people.

---

# Item 6. Two brigade contracts in accounting

### Problem

A brigade first agrees “about 100 m²” so work can start. Then the naryadchik measures 90 or 96 — that becomes the **binding** amount. The product has **apartment sale** contract templates. It does not have a brigade contract with a draft and a final. Accounting keeps this outside the system, so numbers drift from the naryad again.

### Current state

DOCX templates live in sales (apartments). They are not linked to smeta / naryad for a brigade.

### Planned work

Separate records **in accounting** (do not touch apartment sale templates):

1. **First contract (draft)** — before work, planned qty (100 m²).
2. **Second contract (binding)** — after naryad, actual qty (90 / 96 m²).

Both hang on the same job. Final qty = naryad.

### Example

Draft: 100 m² × rate. After naryad 96 — second document is 96. Payroll and Mehnat use 96.

### Acceptance

The accountant sees both documents on one job. Final qty matches the naryad. Apartment sale templates still work.

---

# Item 7. Warehouse: old supplier materials not found

### Problem

A material was linked to a supplier a year ago. On a new **receipt (kirim)** search does not show it — as if the link never existed. The storekeeper creates a duplicate or cannot receive stock. This is a bug, not intended behavior.

### Current state

Supplier material search on kirim mostly returns recently linked items. Old links drop out of results.

### Planned work

Fix search: **all** materials ever linked to that supplier appear in kirim and in search.

### Example

Cement linked in 2025. In 2026, kirim from the same supplier finds that cement. No second card.

### Acceptance

An old supplier material is found like a new one. Duplicates “because search failed” are not needed.

---

# Item 8. Floor on the stages list

### Problem

The Bosqichlar list shows object and block, **not the floor**. To see whether it is floor 5 or “general” for the whole block, you open smeta. On a large building that is extra clicks and extra mistakes.

### Current state

A stage can already have a floor on its card; the **list** does not show it. General works are not labeled **umumiy**.

### Planned work

Add a **floor** column on the stages list. If the stage is for the whole block / not tied to a floor — show **umumiy**.

### Example

Row: “Plaster · Block 6 · floor 5”. Another: “Site prep · Block 6 · umumiy”.

### Acceptance

Floor (or “umumiy”) is visible in the list without opening smeta.

---

# Item 9. Warehouse: USD rate and list total

### Problem

Stock was bought at FX **11**. A month later a return / stock value uses **today’s** rate (e.g. 12). The amount drifts even though the purchase was at 11. The client wants return and valuation of that lot at the **receipt rate**.

Second: the warehouse list has no clear **grand total**, only per-row figures.

### Current state

FX in the product is a global “today” rate. There is no “this receipt = 11” on return. The list is missing a totals row.

### Planned work

1. Store the **document rate** on a foreign-currency receipt.
2. Return and value that lot at the receipt rate, not today’s ticker.
3. Show a **total** row on the warehouse list.

### Example

Bought $1000 at 11. A return a month later still uses 11, not 12.5. The bottom of the list shows the sum.

### Acceptance

A lot bought at 11 is still counted at 11. The list shows a total.

---

# Item 10. Search inside inventory

### Problem

An inventory count has 100–200 rows. Finding one material means scrolling. There is no search by name / brand **inside the open document**. It is easy to skip a line or edit the wrong one.

### Current state

The inventory document is a flat list. Warehouse-wide search does not replace search **inside this document**.

### Planned work

A **Search** field inside the open inventory: filter by name and brand. Other rows hide; the document is not recreated.

### Example

200 rows. Type “cement” — 8 remain. Count them, clear search, full list again.

### Acceptance

A large document filters by name/brand without export to Excel.

---

## 4. Delivery order

After this TZ is approved, work goes **item by item**, not everything at once. Roles and journal first (1–2), then Mehnat and contracts (3 and 6), warehouse fixes in parallel (7, 9, 10), then smaller smeta/floor changes (4, 5, 8).

If an item changes during review, we update this document first, then the code.
