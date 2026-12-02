-- 071 — newer official state figures: PLFS 2025 literacy, per-capita income to 2025-26, and the
-- UDISE+ 2024-25 school count.
--
-- Each figure was read from the publisher's own document on 2026-12-02, not from a news report:
--
--   * PLFS 2025 Annual Report (NSO, revised 29 May 2026), Table 7, rural+urban, persons aged 7
--     and above: Uttarakhand 84.6%. PLFS moved from a July-June to a calendar-year survey in
--     2025, so this is a new source key rather than a new vintage of `mospi-plfs-2023-24`;
--     the 83.8% from 2023-24 stays as history under its own source.
--   * First Advance Estimates of State Domestic Product, Directorate of Economics & Statistics,
--     Uttarakhand (April 2026), "Per Capita NSDP (Rs.) - Per Capita Income per annum" at current
--     prices, base year 2011-12: 2023-24 (revised) 2,32,457; 2024-25 (provisional) 2,50,736;
--     2025-26 (advance estimate) 2,73,921. The district series (`per_capita_income`, District
--     Domestic Product) has nothing newer than 2021-22, so this is a state-scoped key: a state
--     figure must never be read as one more district.
--   * UDISE+ 2024-25 report (Ministry of Education), Table 3.1, number of schools by level:
--     Uttarakhand 22,452 (12,673 primary, 5,615 upper primary, 1,382 secondary, 2,782 higher
--     secondary). The report publishes no district counts; the per-district `schools_count`
--     (three districts, 2017-18) is left as it is rather than mixed with a state total.
--
-- Vintages follow the existing conventions: the last day of the period a figure describes, and
-- for UDISE+ its reference date, 30 September of the school year.

INSERT INTO sources
  (source_key, owner_module, department_en, department_hi, url, attribution, licence,
   access_method, cadence, may_redistribute, metadata_status, metadata_note, is_enabled)
VALUES
  (
    'mospi-plfs-2025', 'indicators',
    'National Statistical Office, Ministry of Statistics and Programme Implementation',
    'राष्ट्रीय सांख्यिकी कार्यालय, सांख्यिकी और कार्यक्रम कार्यान्वयन मंत्रालय',
    'https://www.mospi.gov.in/uploads/publications_reports/publications_reports1780040415321_0624fb13-fb47-40bc-b470-7c7e9635c3ef_PLFS_2025_F_REV_29052026.pdf',
    'Source: Periodic Labour Force Survey Annual Report 2025 (January–December 2025), NSO, Table 7',
    'Government publication; factual table reproduced with attribution.',
    'manual', 'annual', TRUE, 'provisional',
    'Sample-survey estimate of literacy among people aged seven and above, rural and urban combined, for calendar year 2025. The first PLFS annual report on a calendar year; earlier reports covered July to June. Not directly interchangeable with a decennial Census count.',
    TRUE
  ),
  (
    'uk-des-sdp-estimates', 'indicators',
    'Directorate of Economics & Statistics, Government of Uttarakhand',
    'अर्थ एवं संख्या निदेशालय, उत्तराखण्ड सरकार',
    'https://cdnbbsr.s3waas.gov.in/s3a9365bd906e11324065c35be476beb0c/uploads/2026/04/202604221836084485.pdf',
    'Source: First Advance Estimates of State Domestic Product of Uttarakhand, 2025-26 (base year 2011-12), Directorate of Economics & Statistics',
    'Government of Uttarakhand published report',
    'manual', 'annual', TRUE, 'provisional',
    'Per-capita income is per-capita Net State Domestic Product at current prices. 2023-24 is a revised estimate, 2024-25 provisional and 2025-26 an advance estimate; each is revised in later releases.',
    TRUE
  ),
  (
    'udise-plus-2024-25', 'indicators',
    'Department of School Education & Literacy, Ministry of Education',
    'स्कूल शिक्षा और साक्षरता विभाग, शिक्षा मंत्रालय',
    'https://dashboard.udiseplus.gov.in/report2026/static/media/UDISE+2024_25_Booklet_existing.118ba29d4773e6372f72.pdf',
    'Source: UDISE+ 2024-25, Table 3.1 (number of schools by level of school education), Ministry of Education',
    'Government publication; factual table reproduced with attribution.',
    'manual', 'annual', TRUE, 'provisional',
    'All schools under every management, as reported by the schools themselves to UDISE+ for the 2024-25 school year: 12,673 primary, 5,615 upper primary, 1,382 secondary and 2,782 higher secondary. The national report gives state totals only.',
    TRUE
  )
ON CONFLICT (source_key) DO UPDATE SET
  owner_module     = EXCLUDED.owner_module,
  department_en    = EXCLUDED.department_en,
  department_hi    = EXCLUDED.department_hi,
  url              = EXCLUDED.url,
  attribution      = EXCLUDED.attribution,
  licence          = EXCLUDED.licence,
  access_method    = EXCLUDED.access_method,
  cadence          = EXCLUDED.cadence,
  may_redistribute = EXCLUDED.may_redistribute,
  metadata_status  = EXCLUDED.metadata_status,
  metadata_note    = EXCLUDED.metadata_note,
  is_enabled       = EXCLUDED.is_enabled;

INSERT INTO indicators
  (indicator_key, category, scope, label_en, label_hi, unit, decimals, higher_is_better)
VALUES
  ('state_per_capita_income', 'economy', 'state',
   'Per-Capita Income', 'प्रति व्यक्ति आय', 'inr', 0, TRUE),
  ('state_schools_count', 'education', 'state',
   'Schools', 'विद्यालय', 'count', 0, TRUE)
ON CONFLICT (indicator_key) DO UPDATE SET
  category = EXCLUDED.category,
  scope = EXCLUDED.scope,
  label_en = EXCLUDED.label_en,
  label_hi = EXCLUDED.label_hi,
  unit = EXCLUDED.unit,
  decimals = EXCLUDED.decimals,
  higher_is_better = EXCLUDED.higher_is_better;

INSERT INTO indicator_values (indicator_key, area_id, vintage, value, source_id, fetched_at)
VALUES
  ('state_literacy_plfs',
   (SELECT id FROM areas WHERE type = 'state' AND code = 'UK'),
   DATE '2025-12-31', 84.6,
   (SELECT id FROM sources WHERE source_key = 'mospi-plfs-2025'),
   (now() AT TIME ZONE 'utc')),
  ('state_per_capita_income',
   (SELECT id FROM areas WHERE type = 'state' AND code = 'UK'),
   DATE '2024-03-31', 232457,
   (SELECT id FROM sources WHERE source_key = 'uk-des-sdp-estimates'),
   (now() AT TIME ZONE 'utc')),
  ('state_per_capita_income',
   (SELECT id FROM areas WHERE type = 'state' AND code = 'UK'),
   DATE '2025-03-31', 250736,
   (SELECT id FROM sources WHERE source_key = 'uk-des-sdp-estimates'),
   (now() AT TIME ZONE 'utc')),
  ('state_per_capita_income',
   (SELECT id FROM areas WHERE type = 'state' AND code = 'UK'),
   DATE '2026-03-31', 273921,
   (SELECT id FROM sources WHERE source_key = 'uk-des-sdp-estimates'),
   (now() AT TIME ZONE 'utc')),
  ('state_schools_count',
   (SELECT id FROM areas WHERE type = 'state' AND code = 'UK'),
   DATE '2024-09-30', 22452,
   (SELECT id FROM sources WHERE source_key = 'udise-plus-2024-25'),
   (now() AT TIME ZONE 'utc'))
ON CONFLICT (indicator_key, area_id, vintage) DO UPDATE SET
  value = EXCLUDED.value,
  source_id = EXCLUDED.source_id,
  fetched_at = EXCLUDED.fetched_at;

-- ROLLBACK
-- DELETE FROM indicator_values
--  WHERE indicator_key IN ('state_per_capita_income', 'state_schools_count')
--     OR (indicator_key = 'state_literacy_plfs' AND vintage = DATE '2025-12-31');
-- DELETE FROM indicators WHERE indicator_key IN ('state_per_capita_income', 'state_schools_count');
-- DELETE FROM sources WHERE source_key IN
--   ('mospi-plfs-2025', 'uk-des-sdp-estimates', 'udise-plus-2024-25');
