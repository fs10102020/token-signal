# Offer terms for the 13 rows added by the 2026-11-10 snapshot

Status: **applied and shipped** in `dpl_GizS8MyigHrrvb1RD24z3q2RSwsv` (2026-11-16),
pending your review. Any correction below is a one-file edit plus a targeted release.

Source of truth: `Fei2411/real-api-pricing@3d1be6c8bd62a74a3b50c10eeace124b7241a5a9`
(`derived/points.json`), the same revision the pricing rows came from. Each entry in
`data/meta.json` → `offerTerms` carries `classification`, `eligibility`,
`promoPrice`, `renewalPrice`, `startsOn`, `endsOn`, `source`, `checkedAt` and the
decision `notes` that the detail panel renders.

## How the classification was derived

The site's `classification` answers one question: does this row's price differ from
its standing price, or is it gated? Only two values exist in the data today —
`standard` (344 rows) and `promotion` (1 row, the expired Devin SWE-2 promo).

A row is `standard` when upstream publishes a standing monthly fee for the plan, no
`promo_until`, no regional restriction and no renewal step. All 13 rows meet that:
upstream gives `price_usd`, `billing: subscription`, a `data_date` window and a
`confidence`, and none of them carries `promo_until` or a regional caveat. The three
plans involved publish one price each ($100 Pro 10x, $20 Devin Pro, $20 Claude Pro,
$10 OpenCode Go), so every row on a plan shares its fee and the shared allowance pool.

## The thirteen rows

| row | plan | fee | allowance (4 wk) | effective $/MTok | upstream confidence | classification | eligibility | ends |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `chatgpt_pro_10x::gpt-5.6-sol` | ChatGPT Pro 10x | $100 | 61.6B | 0.01623 | medium | standard | — | — |
| `chatgpt_pro_10x::gpt-5.6-luna` | ChatGPT Pro 10x | $100 | 705.81B | 0.00142 | medium | standard | — | — |
| `chatgpt_pro_10x::gpt-5.6-terra` | ChatGPT Pro 10x | $100 | 119.15B | 0.00839 | medium | standard | — | — |
| `chatgpt_pro_10x::gpt-5.5` | ChatGPT Pro 10x | $100 | 47.66B | 0.02098 | medium | standard | — | — |
| `chatgpt_pro_10x::gpt-6-astra` | ChatGPT Pro 10x | $100 | 18.2B | 0.05495 | low | standard | — | — |
| `devin_pro::claude-sonnet-5.5` | Devin Pro | $20 | 6.44B | 0.03106 | medium | standard | — | — |
| `devin_pro::claude-haiku-5.5` | Devin Pro | $20 | 82.09B | 0.00244 | low | standard | — | — |
| `devin_pro::muse-wonder` | Devin Pro | $20 | 2.05B | 0.09756 | medium | standard | — | — |
| `devin_pro::claude-fable-5.1` | Devin Pro | $20 | 1.46B | 0.13699 | medium | standard | — | — |
| `devin_pro::claude-opus-5.5` | Devin Pro | $20 | 2.93B | 0.06826 | high | standard | — | — |
| `claude_pro::claude-fable-5.2` | Claude Pro | $20 | 7.82B | 0.02558 | medium | standard | — | — |
| `opencode_go::kimi-k3.1-pro` | OpenCode Go | $10 | 0.51B | 0.19608 | medium | standard | — | — |
| `opencode_go::minimax-m3.1-flash` | OpenCode Go | $10 | 9.39B | 0.01065 | medium | standard | — | — |

Every row is `standard`, with no eligibility gate, no promo price, no renewal price
and no end date. The rows differ in how solid their allowance is, which is upstream's
`confidence` (not a term-review verdict):

- **high / medium (11 rows)** — measured from the vendor's own usage counters or
  derived from a published credit table on the same plan.
- **low (2 rows)** — `chatgpt_pro_10x::gpt-6-astra` (18.2B) is a ratio carried over
  from the $200 Pro 20x reading, not an Astra measurement on the $100 tier;
  `devin_pro::claude-haiku-5.5` (82.09B) comes from a 2pp move of an integer weekly
  counter, so the honest band is roughly 65.7–109.5B, and ~2% of the tokens in that
  session were a non-Haiku compactor model.

## What I need you to confirm or overrule

1. **Pro 10x: confirmed as a plan-level change, not a promo.** Upstream replaced the
   $100 "Pro 5x" tier with "Pro 10x" at the same fee, doubling every allowance. The owner
   confirmed the history: OpenAI moved the tier 5x → 10x, cut it back to 5x after customer
   backlash, then restored 10x. The five `chatgpt_pro_10x::*` rows stay `standard` and the
   `$200` Pro 20x rows are untouched; the Sol row's note now records the reversion.
2. **Five of those rows are derived, not measured.** Sol and Luna come from the
   measured Plus allowance × 10; Terra, GPT-5.5 and Astra are credit-table ratios off
   the Sol basis. The notes say so on every row. Confirm that wording is enough, or
   whether you want the derived rows visually flagged on the board.
3. **Astra 18.2B and Haiku 82.09B are low confidence.** Both are currently shown at the
   upstream midpoint. Keep, or suppress the allowance and show the row as
   "allowance unpublished"?
4. **Devin Pro: answered — no regional or account-type gate, but a hard one-seat scope.**
   `docs.devin.ai/admin/billing/self-serve` and the pricing page make Pro a single-user plan:
   one member, and subscribers cannot invite additional members; Max is the same. Sharing a
   subscription requires Teams ($80/month minimum plus $40/month per full seat, up to 100
   members). Pro also lets you bill GPT-model usage to a linked ChatGPT Go/Plus/Pro plan
   instead of Devin quota. All five Devin Pro rows now carry that scope in their notes;
   `eligibility` stays empty because the field tracks who may subscribe (region), and every
   consumer plan here is single-user.
5. **`devin_pro::swe-2`: answered — the row stays retired.** Re-checked against Cognition's
   own pages on 2026-11-16: free SWE-2 launched 2026-09-10 "for the next month", the model
   page then listed it free through **2026-11-30**, and on **2026-11-12** Cognition made free
   SWE-2 in Devin Desktop and Devin CLI a **permanent** part of the Pro, Max and Teams plans.
   The 2026-10-31 date in the pinned payload was an adjudicated estimate, and it no longer
   describes the offer. The row still cannot return as a standing inclusion, because the
   payload also supplies the plan label ("promotion through 10/31"), `promo_until`, and the
   `devinPromo` note, and the reviewed layer has no override for those — re-enabling it
   printed "promotion through 10/31" next to "permanent" on the same row. It returns when
   upstream republishes it without the promo framing, or when the reviewed layer gains a
   label/condition override (a runtime change, not yet made).

## What is already proven

- `npm run preflight` → `PREFLIGHT OK` (data, coverage, i18n, deploy allowlist).
- `npm test` → full unit suite green; `npm run verify` inside the release →
  **270 checks, 0 failed, 24 suites**.
- Production verification for `dpl_GizS8MyigHrrvb1RD24z3q2RSwsv`:
  candidate **84 checks / 0 failed**, production **168 checks / 0 failed** across
  `token-signal.vercel.app` and `token-signal-fspersonal.vercel.app`,
  62/62 files byte-identical on both, 120 exclusion probes with 0 leaks,
  integrity 16 files verified.
- Live check after promote: `data/meta.json` serves commit `3d1be6c`, pricing
  `2026-11-10`, `aaVersionV501: 5.0.1`; `data/aa-catalogue.json` is 5.0.1 / 290
  configurations and `data/aa-catalogue-v5.0.json` is 5.0 / 272.
