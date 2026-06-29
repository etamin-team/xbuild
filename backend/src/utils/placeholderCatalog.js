const GROUPS = [
  { id: 'client',    label: 'Mijoz / Сотиб олувчи' },
  { id: 'apartment', label: 'Kvartira / Квартира' },
  { id: 'project',   label: 'Loyiha / Лойиҳа' },
  { id: 'contract',  label: 'Shartnoma / Шартнома' },
  { id: 'money',     label: 'Pul / Пул' },
  { id: 'mixed',     label: 'Aralash to`lov' },
  { id: 'manager',   label: 'Sotuv menejeri' },
  { id: 'meta',      label: 'Generatsiya' },
];

const PLACEHOLDER_CATALOG = [

  { key: 'client_name',            label: 'F.I.Sh. (to`liq)',             example: 'Lutfullayev Abdulazizxon Ahadxon o`g`li', group: 'client' },
  { key: 'client_name_upper',      label: 'F.I.Sh. UPPERCASE',            example: 'LUTFULLAYEV ABDULAZIZXON AHADXON O`G`LI', group: 'client' },
  { key: 'client_signature_name',  label: 'Initsiallar (А.А.Лутфуллаев)', example: 'А.А.Лутфуллаев', group: 'client' },
  { key: 'client_locative',        label: '"...да яшовчи NAME"',          example: 'Manzilда яшовчи LUTFULLAYEV…', group: 'client' },
  { key: 'client_first_name',      label: 'Ism',                          example: 'Abdulazizxon', group: 'client' },
  { key: 'client_last_name',       label: 'Familiya',                     example: 'Lutfullayev', group: 'client' },
  { key: 'client_middle_name',     label: 'Otasining ismi',               example: 'Ahadxon o`g`li', group: 'client' },
  { key: 'client_phone',           label: 'Telefon',                      example: '+998901234567', group: 'client' },
  { key: 'client_phone2',          label: 'Telefon 2',                    example: '+998931112233', group: 'client' },
  { key: 'client_address',         label: 'Manzil',                       example: 'Naманган вилояти, Косонсой тумани...', group: 'client' },
  { key: 'client_email',           label: 'Email',                        example: 'client@example.com', group: 'client' },
  { key: 'client_passport',        label: 'Pasport raqami',               example: 'AD5020185', group: 'client' },
  { key: 'client_passport_issued', label: 'Pasport berilgan joyi',        example: 'Косонсой тумани ИИВ 02.11.2023', group: 'client' },
  { key: 'client_passport_line',   label: 'Pasport (raqam + berilgan joyi)', example: 'AD5020185, Косонсой тумани ИИВ…', group: 'client' },
  { key: 'client_pinfl',           label: 'PINFL / JSHSHIR',              example: '12345678901234', group: 'client' },
  { key: 'client_birth_date',      label: 'Tug`ilgan sana',               example: '15 март 2000 йил', group: 'client' },
  { key: 'client_birth_date_cyr',  label: 'Tug`ilgan sana (кир)',         example: '2000 йил 15 март', group: 'client' },

  { key: 'apartment_number',         label: 'Kvartira raqami',          example: '9',     group: 'apartment' },
  { key: 'apartment_floor',          label: 'Qavat',                    example: '3',     group: 'apartment' },
  { key: 'apartment_entrance',       label: 'Pod`ezd',                  example: '1',     group: 'apartment' },
  { key: 'apartment_rooms',          label: 'Xonalar soni',             example: '3',     group: 'apartment' },
  { key: 'apartment_area',           label: 'Maydon (m²)',              example: '73.55', group: 'apartment' },
  { key: 'apartment_area_cyr',       label: 'Maydon (73,55)',           example: '73,55', group: 'apartment' },
  { key: 'apartment_area_living_cyr',label: 'Yashash maydoni (44,12)',  example: '44,12', group: 'apartment' },
  { key: 'apartment_address',       label: 'Kvartira manzili',          example: 'XBuild Plaza, Toshkent sh., Чилонзор', group: 'apartment' },
  { key: 'apartment_price_per_sqm', label: '1 m² narxi',                example: '5 200 000', group: 'apartment' },

  { key: 'project_name',    label: 'Loyiha nomi',     example: 'XBuild Plaza', group: 'project' },
  { key: 'project_address', label: 'Loyiha manzili',  example: 'Toshkent sh., Chilonzor', group: 'project' },

  { key: 'contract_number',     label: 'Shartnoma raqami',     example: '219/Д', group: 'contract' },
  { key: 'contract_date',       label: 'Shartnoma sanasi',     example: '20 май 2025 йил', group: 'contract' },
  { key: 'contract_date_cyr',   label: 'Shartnoma sanasi (кир)', example: '2025 йил 20 Май', group: 'contract' },
  { key: 'contract_date_short', label: 'Sana qisqa (20.05.2025)', example: '20.05.2025', group: 'contract' },
  { key: 'contract_year',       label: 'Yil',                  example: '2025', group: 'contract' },
  { key: 'contract_place',      label: 'Tuzilgan joyi',        example: 'Наманган шаҳри', group: 'contract' },
  { key: 'payment_type_cyr',    label: 'To`lov turi (кир)',    example: 'Муддатли тўлов', group: 'contract' },
  { key: 'payment_type',        label: 'To`lov turi (lat)',    example: 'Muddatli to`lov', group: 'contract' },

  { key: 'price',                label: 'Umumiy narx (so`m)', example: '385 000 000 so`m', group: 'money' },
  { key: 'price_cyr',            label: 'Umumiy narx (сўм)',  example: '385 000 000 сўм',  group: 'money' },
  { key: 'price_words',          label: 'Narx (yozma)',       example: 'Уч юз саксон беш миллион', group: 'money' },
  { key: 'price_combined',       label: 'Narx (raqam + yozma + сўм)', example: '385 000 000 (Уч юз саксон беш миллион) сўм', group: 'money' },
  { key: 'initial_payment_cyr',  label: 'Boshlang`ich to`lov',  example: '100 000 000 сўм', group: 'money' },
  { key: 'initial_payment_words',label: 'Boshlang`ich to`lov (yozma)', example: 'Бир юз миллион', group: 'money' },
  { key: 'remaining_amount_cyr', label: 'Qoldiq summa',         example: '285 000 000 сўм', group: 'money' },
  { key: 'remaining_amount_words', label: 'Qoldiq (yozma)',     example: 'Икки юз саксон беш миллион', group: 'money' },
  { key: 'monthly_payment_cyr',  label: 'Oylik to`lov',         example: '11 875 000 сўм', group: 'money' },
  { key: 'monthly_payment_words',label: 'Oylik (yozma)',        example: 'Ўн бир миллион саккиз юз...', group: 'money' },
  { key: 'installment_months',   label: 'Oylar soni',           example: '24', group: 'money' },
  { key: 'installment_period_cyr',label: 'Muddat (24 ой)',      example: '24 ой', group: 'money' },

  { key: 'mixed_cash_cyr',     label: 'Naqd qism',     example: '50 000 000 сўм',  group: 'mixed' },
  { key: 'mixed_mortgage_cyr', label: 'Ipoteka qism',  example: '335 000 000 сўм', group: 'mixed' },

  { key: 'manager_name',  label: 'Menejer F.I.Sh.', example: 'Aliyev Bobur Akmal o`g`li', group: 'manager' },
  { key: 'manager_phone', label: 'Menejer tel.',    example: '+998901112233', group: 'manager' },
  { key: 'manager_email', label: 'Menejer email',   example: 'manager@xbuild.uz', group: 'manager' },

  { key: 'today_cyr',         label: 'Bugungi sana (кир)', example: '2025 йил 20 Май', group: 'meta' },
  { key: 'generated_at',      label: 'Yaratilgan vaqti',   example: '20 май 2025 йил', group: 'meta' },
  { key: 'generated_at_short',label: 'Yaratilgan (qisqa)', example: '20.05.2025', group: 'meta' },
];

module.exports = { PLACEHOLDER_CATALOG, GROUPS };
