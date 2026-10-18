# Local CLI (offline)

`cli/token-signal.mjs` is a thin, dependency-free command-line interface over
the bundled dataset in `data/`. It imports the site's own `model.js` read-only,
so every ranking, filter, score, condition and CSV cell it prints comes from the
same functions the app runs — the CLI cannot drift from the site.

The CLI is **offline-only**: it never makes a network request and always reads
the bundled `data/points.json`, `data/meta.json` and (for configuration
expansion) `data/board-configurations.json` that ship with the repository. It
requires Node.js >= 20 and has no dependencies.

```sh
npm run cli -- --help
npm run cli -- price --limit 10
npm run cli -- allowance --company Anthropic --fee-band 0-30
npm run cli -- show 'devin_pro::swe-2'
```

Or call it directly: `node cli/token-signal.mjs price --limit 10`.
`package.json` also exposes it as the `token-signal` bin entry.

## Commands

| Command | Behavior |
|---|---|
| `price [options]` | Rank subscriptions by effective $/MTok, cheapest first (`model.js` state `sort=value`). |
| `allowance [options]` | Rank subscriptions with a known monthly allowance, largest usable tokens first (excludes metered APIs and unmetered promotions). |
| `query [options]` | Same filters; honors `--sort`, `--frontier`, `--scored`, `--api` and `--configuration all`. |
| `list [kind]` | Discover IDs: `models` (default), `plans`, `companies`, `vendors`, `boards`. |
| `show <point-id>` | Detail for one point: cost, allowance, benchmark match, conditions, evidence. Also resolves expanded `plan::model::config` ids. |
| `compare <id> <id> [...]` | Side-by-side comparison of two or more points. |

Point ids are `plan::model`, e.g. `claude_max_5x::claude-opus-5.5`. `-h/--help`
and `-V/--version` never load data.

## Options

| Option | Meaning |
|---|---|
| `--format table\|json\|csv` | Output format, default `table`. JSON/CSV go to stdout alone so they can be piped. |
| `--board <key>` | Benchmark board from `list boards`, default `aa-intelligence-4.3.2`. Legacy aliases (`current`, `v42`, `v43`, `archive`, `coding`) are accepted. |
| `--q <text>` | Free-text search over model, plan, provider and company. |
| `--provider <name>` | Provider/vendor filter, repeatable (OR). |
| `--company <name>` | Model developer/company filter, repeatable (OR). |
| `--model <id>` / `--plan <id>` | Exact model or plan filter, repeatable (OR), case-insensitive; accepts ids or display labels. |
| `--min-score` / `--max-score` | Benchmark score bounds for the selected board. |
| `--min-price` / `--max-price` | Monthly fee bounds in USD (aliases `--min-fee` / `--max-fee`). |
| `--fee-band <band>` | `0-30`, `30-100`, `100-300` or `all`. Bands are `[0,30]`, `(30,100]`, `(100,300]` like the upstream CLI. |
| `--confidence high\|medium` | Allowance confidence floor (`medium` keeps high and medium). |
| `--scored` | Hide rows without a score on the selected board. |
| `--special`, `--intro` | Include special offers (existing customers, future, historical, ended, unreviewed) / only introductory offers. |
| `--scenario <name>` | `peak`, `offpeak`, `midpoint` (default) or `all`. |
| `--frontier` | Only Pareto-frontier rows for the current selection. |
| `--api` | Append metered API references after the subscription rows (sorted by list price). |
| `--configuration best\|all` | `all` expands every archived board configuration per model; expanded ids are `plan::model::configuration_id`. |
| `--sort value\|monthly\|intelligence\|allowance` | Ranking order; defaults per command. |
| `--usage <1-100>` | Utilization percent for effective cost and usable tokens, default 100. |
| `--limit <n>` | Keep the first `n` rows after filtering and sorting. |
| `--as-of <YYYY-MM-DD>` | Evaluate offer state (promotions, expiry, special offers) at this date; default today. |
| `--data <path>` | Read `points.json` (or a directory containing it and `meta.json`) instead of the bundled `data/`. |

## Output

- **table** — aligned columns; a provenance line (`matching count`, board,
  snapshot date, commit prefix) goes to **stderr** so stdout stays pipeable.
- **json** — `schemaVersion: 1` envelope: `command`, `benchmark`,
  `usagePercent`, `configuration`, `dataset` (point count, pricing date, pinned
  commit) and `total` (matches before `--limit`) plus `rows`/`points`. Every
  value is a JSON number, string, boolean or null.
- **csv** — for `price`, `allowance`, `query` and `compare` this is the site's
  own `model.js` `csvFor()` export (the same 35 columns as the site's ranking
  download);
  `show` emits `field,value` pairs. Cells are quoted and formula-injection
  hardened exactly like the site export.

Exit codes: `0` success (empty results are still 0), `1` data or runtime error,
`2` usage error. Errors print `token-signal: <message>` to stderr.

## Relationship to the upstream `rap` CLI

This CLI is deliberately thin. The upstream
[`real-api-pricing`](https://github.com/FeiZhuLulu/real-api-pricing) project —
the dataset source pinned in `data/meta.json` — ships its own full TypeScript
CLI ([`cli/README.md`](https://github.com/FeiZhuLulu/real-api-pricing/blob/5262576201a2d5b02c3cec79845ed85aecf97401/cli/README.md)),
executable `rap` (package `real-api-pricing`, currently 0.1.0):

```sh
npm --prefix cli ci
npm --prefix cli run build
node cli/dist/main.js price --company Anthropic
node cli/dist/main.js allowance --company Anthropic --fee-band 0-30
```

The upstream CLI requires Node.js 22.12+, queries the live website dataset with
cached/bundled fallback, and adds channels, company/channel discovery, evidence
excerpts and translation-aware details. Use it when you want live data or the
full command surface; use `cli/token-signal.mjs` when you want the numbers
exactly as this site shows them, fully offline, on Node >= 20.

## Notes and limitations

- The CLI reads the bundled snapshot only. To refresh it, follow
  `docs/data-update.md` and re-adopt a revision; the table provenance line and
  the JSON `dataset` block report the snapshot date and commit actually in use.
- `--api` rows are matched against the same base predicate as subscriptions
  (search, provider, price, score bounds, company/model/plan, fee band), but
  they are not part of the site's graded ranking, so they carry no grade.
- `cli/`, like `scripts/` and `tests/`, is excluded from the Vercel deploy
  allowlist (see `.vercelignore`); the CLI is a local tool and is not shipped
  with the site.
