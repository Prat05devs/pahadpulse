# Overview

> Level 1. The whole software on one page.

---

## What this is

**Pahad Pulse** is a public web portal that consolidates Uttarakhand government data — weather,
river levels, road closures, disaster alerts, tourism load, and district statistics — into one
place, with the source of every figure visible next to it. Anyone can open it without an
account. Its job is to answer "what is happening in this district right now, and where does
that number come from?" for residents, travellers, and journalists who would otherwise have to
check a dozen departmental portals.

The platform does not author data. It ingests, normalises, attributes, and displays data owned
by government departments. That constraint shapes every module: **provenance is a first-class
field, not a footnote.**

## Who uses it

| Role               | What they do                                                                                                       | Where              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------ | ------------------ |
| Visitor            | Browses everything — dashboards, maps, alerts, comparison. No account required.                                    | public web         |
| Registered citizen | A visitor who verified a mobile number to unlock alert subscriptions and saved districts. Sees no additional data. | public web         |
| Officer            | Uses the public governance evidence today; authenticated workflows remain post-v1.                                 | web, `/governance` |
| Operator           | BasicTech staff who register data sources and monitor ingestion health.                                            | web, `/ops`        |

There is **no content-authoring role.** Nobody edits a population figure by hand; it arrives
from a source or it does not exist.

## Stack

| Layer   | Stack                                                                                        | Location      |
| ------- | -------------------------------------------------------------------------------------------- | ------------- |
| API     | Express 5 · TypeScript ESM · PostgreSQL 16 · neverthrow · Zod                                | `backend/`    |
| Web     | Next.js 15 App Router · React 19 · TanStack Query · Tailwind v4 · shadcn                     | `web/`        |
| Mobile  | Expo SDK 57 · React Native 0.86 · React 19.2 · Expo Router · TanStack Query · Zustand · Zod  | `mobile/`     |
| Hosting | Render Singapore free plan (API, which also runs ingestion), Supabase Postgres, Vercel (web) | `render.yaml` |

Deviations from `guidelines/common/13-approved-libraries.md`, each needing a logged decision in
the module doc that introduces it:

| Library                               | For                                        | Module                                        |
| ------------------------------------- | ------------------------------------------ | --------------------------------------------- |
| `next-intl`                           | Hindi/English routing and message catalogs | cross-cutting — decision in `geography.md` §8 |
| a map renderer (MapLibre GL proposed) | the interactive district map               | `geography.md` §8                             |
| `fast-xml-parser`                     | CAP alert feed parsing                     | `alerts.md` §8                                |
| `morphicons`                          | accessible icon state transitions          | cross-cutting navigation                      |
| `zustand`                             | client state on mobile                     | mobile — decision below                       |

### 2026-09-10 — Use Zustand for client state in the mobile app

**Decision:** The mobile app holds client state in Zustand rather than React Context, which is
what `guidelines/common/13-approved-libraries.md` names as the default. Its scope is
deliberately narrow: the reader's language, theme choice, followed districts and whether the
intro has been seen. Server data stays in TanStack Query.

**Because:** Those four values are read from the tab bar, the home screen, every district card
and the settings screen, and three of them are persisted across launches. Context would either
re-render every consumer whenever any one of them changed, or need splitting into four
providers wrapped around the root. Zustand gives per-field subscriptions and the AsyncStorage
persistence in one small module, with no provider at all.

**Costs:** A second state library alongside TanStack Query, and a rule that has to be held to:
anything the API owns does not go in the store. Two copies of server data would disagree the
moment one refreshed. The store's `partialize` persists data only, never actions.

### 2026-09-10 — Bundle Noto Sans rather than use the platform font

**Decision:** The mobile app ships Noto Sans and Noto Sans Devanagari, loads one font family
per weight, and disables Android's `includeFontPadding`.

**Because:** iOS defaults to San Francisco and Android to Roboto, whose differing metrics make
the same card a different height on each platform — labels wrap on one and not the other, and
tile grids stop aligning. Android also ignores `fontWeight` on a custom font, so weight has to
be carried by the family name. The two Noto cuts share vertical metrics, so a district name
occupies the same line box in Hindi as in English.

**Costs:** Roughly 8 font files in the bundle, and the splash screen is held until they load.
`fontWeight` is banned in favour of the `Text` atom's `weight` prop.

### 2026-09-04 — Use Morphicons for meaningful icon state changes

**Decision:** Use Morphicons for occasional controls where one icon changes into another to
communicate state, beginning with the mobile navigation Menu → Close toggle. Static data and
navigation icons remain static. Every morph opts into the user's reduced-motion preference.

**Because:** The transition makes the menu state change easier to follow without adding motion to
frequently scanned dashboard data.

**Costs:** The React entry adds a small client-side bundle and requires the vanilla `lucide` data
package alongside `lucide-react`; their versions must remain aligned.

---

## Module map

| Module       | Owns                                                         | Doc                     |
| ------------ | ------------------------------------------------------------ | ----------------------- |
| `geography`  | districts, tehsils, villages, boundaries, map layer registry | `modules/geography.md`  |
| `datasets`   | source registry, ingestion runs, provenance, freshness       | `modules/datasets.md`   |
| `accounts`   | citizen OTP identity, officer/operator accounts, roles       | `modules/accounts.md`   |
| `indicators` | all statistical datasets, comparison, trends                 | `modules/indicators.md` |
| `alerts`     | weather/river/road/disaster alerts, subscriptions            | `modules/alerts.md`     |
| `hydromet`   | weather, rainfall, river levels, dams                        | `modules/hydromet.md`   |
| `roads`      | road network, closures, live traffic                         | `modules/roads.md`      |
| `tourism`    | tourist flow, Char Dham, carrying capacity                   | `modules/tourism.md`    |
| `migration`  | Palayan Ayog survey rounds, district out-migration           | `modules/migration.md`  |
| `governance` | budget allocations and derived district evidence             | `modules/governance.md` |
| `wildfire`   | NASA FIRMS satellite fire detections                         | `modules/wildfire.md`   |
| `notifications` | who is told what, trip briefings, push delivery           | `modules/notifications.md` |
| `assistant`  | "Ask Pahad Pulse": preset questions answered from our data  | `modules/assistant.md`  |

### Dependencies between modules

```mermaid
flowchart TD
  geography[geography]
  datasets[datasets]
  accounts[accounts]
  indicators[indicators]
  alerts[alerts]
  hydromet[hydromet]
  roads[roads]
  tourism[tourism]
  migration[migration]
  governance[governance]

  indicators --> geography
  indicators --> datasets
  alerts --> geography
  alerts --> datasets
  alerts --> accounts
  hydromet --> geography
  hydromet --> datasets
  roads --> geography
  roads --> datasets
  tourism --> geography
  tourism --> datasets
  migration --> geography
  migration --> datasets
  governance --> geography
  governance --> datasets
  governance --> indicators
  governance --> alerts
```

No cycles. `geography` and `datasets` are the spine: every domain module joins its rows to a
`geography` area and stamps them with a `datasets` source. Neither depends on anything, so both
can be built first and in parallel.

`alerts` is the only domain module that depends on `accounts`, and only for subscriptions —
alert _content_ is fully public and readable with no account.

| Module       | Depends on                              | Depended on by     |
| ------------ | --------------------------------------- | ------------------ |
| `geography`  | —                                       | all domain modules |
| `datasets`   | —                                       | all domain modules |
| `accounts`   | —                                       | alerts             |
| `indicators` | geography, datasets                     | —                  |
| `alerts`     | geography, datasets, accounts           | —                  |
| `hydromet`   | geography, datasets                     | —                  |
| `roads`      | geography, datasets                     | —                  |
| `tourism`    | geography, datasets                     | —                  |
| `migration`  | geography, datasets                     | —                  |
| `governance` | geography, datasets, indicators, alerts | —                  |
| `wildfire`   | geography, datasets, alerts (push)      | —                  |
| `assistant`  | reads every module above, via controllers | —                |

### Deferred — documented, not built

| Part                               | Why deferred                                                                                                                                           | Reserved range |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- |
| Authenticated governance workflows | intervention notes, assignments, and non-public evidence require real officer authorisation; the public read-only workspace is built at `/governance`. | `95xxx`        |

The public governance evidence workspace is documented in `modules/governance.md`.

`migration` was on this list and is now built at district scope — the Palayan Ayog reports
arrived as PDFs and were transcribed. Village-scope migration and ghost villages remain out
of scope; see `modules/migration.md` §8 for what is still open, including the 95 development
blocks, which `area_type` cannot yet express.

---

## System context

```mermaid
flowchart LR
  Web[Next.js web] -->|HTTPS/JSON| API
  API --> DB[(PostgreSQL 16)]
  Jobs[Ingestion scheduler] --> DB
  Jobs --> GOV[data.gov.in]
  Jobs --> IMD[IMD API + CAP feed]
  Jobs --> CWC[CWC / India-WRIS]
  API --> SMS[SMS vendor]
  Web --> GMAP[Google Maps JS]
```

Note the shape: **Google Maps is reached by the browser, not by the API.** Its content cannot be
stored (see Global constraints), so it never enters our database.

| External system  | Used for                                 | Failure behaviour                                                                |
| ---------------- | ---------------------------------------- | -------------------------------------------------------------------------------- |
| data.gov.in      | census, health, education, NHAI catalogs | ingestion run fails, logged; last-good values stay served with a staleness badge |
| IMD API          | weather observations, forecasts          | falls back to OpenWeatherMap; the source shown to the user changes accordingly   |
| IMD CAP feed     | weather warnings                         | run fails, logged; existing alerts continue until their expiry                   |
| CWC / India-WRIS | river levels, flood forecast             | last-good values with staleness badge                                            |
| Google Maps JS   | live traffic layer                       | traffic layer absent; the road network and closures still render                 |
| SMS vendor       | OTP                                      | login unavailable; the entire public portal is unaffected                        |

Nothing on this list can take the public portal down. Every external dependency degrades to
"older data, clearly labelled."

---

## Cross-module flows

### A citizen opens a district dashboard

```mermaid
sequenceDiagram
  Visitor->>geography: resolve district by slug
  geography-->>Visitor: district, boundary
  Visitor->>indicators: latest values for district
  Visitor->>hydromet: current weather + nearest river station
  Visitor->>roads: open/closed segments in district
  Visitor->>alerts: active alerts for district
  Note over indicators,alerts: every response carries source_id
  Visitor->>datasets: resolve sources for provenance display
```

The last step is why `datasets` exists as a module rather than a column. One district page
displays figures from six or more sources, each needing a department name, a URL, a vintage,
and a freshness state.

### A weather warning becomes a district alert

```mermaid
sequenceDiagram
  Scheduler->>datasets: begin run (source: IMD CAP)
  datasets->>alerts: parsed CAP entries
  alerts->>geography: resolve affected areas to district ids
  alerts->>alerts: upsert by source alert id, set expiry
  notifications->>alerts: warnings not announced yet
  notifications-->>Phones: everyone, or those who cover the district
```

Alerts are **upserted by the source's own identifier**, never appended. A government body
revising a warning must revise ours, not add a second contradictory one.

---

## Glossary

| Term        | Means here                                                                                                                                                                 |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Area        | Any geographic unit in `geography`: state, district, tehsil, or village. All domain data attaches to an area id.                                                           |
| District    | One of Uttarakhand's 13 districts. The primary unit of the whole product.                                                                                                  |
| Source      | A registered origin of data — a department, an API, or a document — with a URL and an attribution string. Owned by `datasets`.                                             |
| Vintage     | The date the data _describes_, not the date we fetched it. A 2011 census figure fetched today has a 2011 vintage. Distinct from `fetched_at`.                              |
| Freshness   | How current a value is relative to its source's expected cadence: `fresh`, `stale`, or `expired`. Computed, never stored.                                                  |
| Indicator   | A named, comparable statistic (`literacy_rate`, `per_capita_income`) with a unit and a scope.                                                                              |
| Observation | A time-stamped measurement from a station — rainfall, river level, temperature. Distinct from an indicator: high-frequency, not comparable across districts by definition. |
| Alert       | A time-bounded warning from an authority, with a severity and an affected area. Expires.                                                                                   |
| Char Dham   | The four pilgrimage sites — Kedarnath, Badrinath, Gangotri, Yamunotri. Drives the tourism module's peak load.                                                              |
| Palayan     | Out-migration from hill villages. The `migration` module.                                                                                                                  |

---

## Global constraints

Things that shape decisions across every module.

- **Every stored domain value carries `source_id`, `vintage`, and `fetched_at`.** A value that
  cannot name its source is not displayed. This is the product's core promise, so it is a schema
  constraint (`NOT NULL`), not a convention.
- **Google Maps content must never be persisted.** Their terms permit only limited caching, so
  live traffic renders client-side via the Maps JavaScript API and is discarded. Stored road
  data comes from OSM, NHAI, and PWD only. See `roads.md` §8.
- **Bilingual, Hindi and English.** Curated reference text (area names, indicator labels)
  carries `*_en` and `*_hi` columns, both `NOT NULL`. Ingested text (alert bodies, closure
  reasons) is stored in its source language with a `language` column and is **never machine
  translated** — a mistranslated flood warning is a safety failure. Where a source publishes
  both languages, both are stored as separate rows.
- **The product is attributed to Pahad Pulse alone.** No individual's name and no company name
  appears in anything a reader can see — app screens, the website, store listings, copyright
  lines, metadata or structured data. Where a human attribution is needed, it is **Team Pahad
  Pulse**; copyright lines read © Pahad Pulse. Decided 2026-09-16 with the client, who wants the
  product to stand on its own name. Two things sit outside the repository and must be set on the
  accounts themselves: the developer name shown on the App Store and Play listings, and the
  support mailbox (`admin@wtsolutions.cc`, which is deliberately unchanged — it is a contact
  address, not a byline).
- **Numerals stay Latin in both locales.** Devanagari digits are not used; they hurt scanning
  in tables and break `tabular-nums` alignment.
- **Search engines and AI assistants read the answers people see.** Public pages answer the
  questions people search ("how many districts in uttarakhand", "dehradun population in
  lakhs") in a visible quick-answers block built from the API's sourced figures, each with its
  period and source, and repeat exactly those answers as FAQPage and Dataset JSON-LD
  (`web/src/features/seo`). Markup never states what the page does not show; a missing figure
  drops its question rather than being filled in; `/llms.txt` is generated from the same
  builders. Titles and descriptions go in `<head>` for every client (`htmlLimitedBots: /.*/`),
  because Next streamed them into `<body>` for crawlers.
- **All timestamps are UTC**; the pool is set to timezone `Z`. Display is IST (`Asia/Kolkata`),
  converted at the edge only.
- **Degrade, never fail.** Any upstream outage results in older data with a visible staleness
  badge. No blank dashboards, no error pages for stale data.
- **Error codes:** `1xxxx` and `2xxxx` are fixed across BasicTech. Per-module ranges below.
  Codes are immutable once shipped.

| Range   | Module                                     |
| ------- | ------------------------------------------ |
| `30xxx` | accounts                                   |
| `40xxx` | geography                                  |
| `50xxx` | indicators                                 |
| `55xxx` | `migration`                                |
| `60xxx` | alerts                                     |
| `70xxx` | hydromet                                   |
| `80xxx` | roads                                      |
| `85xxx` | tourism                                    |
| `90xxx` | datasets (upstream and ingestion failures) |
| `95xxx` | governance — reserved for future workflows |
| `97xxx` | assistant                                  |

## Links

|                             |                                                                      |
| --------------------------- | -------------------------------------------------------------------- |
| Production                  | `<TBD>`                                                              |
| Staging                     | `<TBD>`                                                              |
| API base                    | `<TBD>`                                                              |
| Design                      | `<TBD>`                                                              |
| Issue tracker               | `<TBD>`                                                              |
| Secrets                     | `<TBD>`                                                              |
| Data access sequencing plan | https://claude.ai/code/artifact/fb27cd2c-6652-4f9b-9759-be103015f3fd |

## Open questions

- [ ] Deploy Render services in Singapore, obtain their outbound IP ranges from Connect →
      Outbound, and confirm IMD accepts those ranges before filing the whitelisting request.
      Render's default egress uses shared regional ranges, not a dedicated static IP.
      See [Render outbound IP documentation](https://render.com/docs/outbound-ip-addresses).
      Postgres will run as a Render private service; backup storage and restore verification remain open. — _owner:_ `<TBD>`
- [ ] **The apps have no UI translation layer.** Switching to हिन्दी localises only text the
      API returns (district, headquarters, department and indicator names, weather conditions —
      11 files call `localise`). Every word written in the app itself is hardcoded English, and
      the website has no localisation at all. For an Uttarakhand audience this reads as "Hindi
      does not work". Decided 2026-09-16 to ship 1.0.0 as-is — the Settings screen already
      scopes the promise to "names and labels from the API" — and to build a real i18n layer
      plus full Hindi copy as the next release. It touches nearly every screen and needs the
      Hindi wording reviewed by a native speaker. — _owner:_ `<TBD>`
- [ ] Default locale: `hi` or `en`? Recommend `hi` for a resident-facing state portal, with
      `/en` available. Affects the root redirect and SEO canonical URLs. — _owner:_ `<TBD>`
- [ ] Is there a state-government stakeholder who can shorten the departmental data requests?
      Four of the eight modules depend on letters with no SLA. — _owner:_ `<TBD>`
