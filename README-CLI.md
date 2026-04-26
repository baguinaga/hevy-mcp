# hevy-export CLI

`hevy-export` exports Hevy workouts and optional body-weight entries to a structured JSON file suitable for LLM use.

## Authentication

The API key is resolved in the following order:

1. `--hevy-api-key=KEY` (or `--hevyApiKey=KEY`)
2. `HEVY_API_KEY` environment variable

Prefer the environment variable or `node --env-file` on shared machines, as CLI values may appear in shell history.

## Usage

```bash
# Last 2 weeks of workouts
hevy-export --last 2w

# 8 most recent workouts with a note
hevy-export --last-n 8 --note "Active cut"

# Date range with body weight
hevy-export --from 2026-01-01 --to 2026-03-31 --with-bodyweight 4
```

### With an npm script (local clone)

The `hevy-export` npm script passes `node --env-file .env` automatically, so a `.env` in the project root is loaded. Use `--` to forward flags:

```bash
npm run hevy-export -- --last 2w
npm run hevy-export -- --hevy-api-key=YOUR_KEY --last 2w
```

pnpm and Yarn follow the same convention:

```bash
pnpm run hevy-export -- --last 2w
```

### Directly from the build

```bash
node --env-file .env dist/hevy-export.mjs --last 2w
```

## Scope (required, pick one)

| Flag                  | Description                                                 |
| --------------------- | ----------------------------------------------------------- |
| `--last-n <n>`        | The `n` most recent workouts by count (`n >= 1`).           |
| `--last <period>`     | Relative window ending today, e.g. `14d`, `2w`, `3m`, `1y`. |
| `--from <YYYY-MM-DD>` | Start of a date range. `--to` defaults to today if omitted. |

## Options

| Flag                    | Default                    | Description                                                           |
| ----------------------- | -------------------------- | --------------------------------------------------------------------- |
| `--to <YYYY-MM-DD>`     | today                      | End of range. Only valid with `--from`.                               |
| `--output <path>`       | `exports/<auto-name>.json` | Output file or directory. Directory is created if missing.            |
| `--units kg\|lbs`       | `lbs`                      | Unit for weight fields in the output.                                 |
| `--with-bodyweight <n>` | —                          | Append `n` most recent body-weight entries, sorted by date ascending. |
| `--exclude-warmups`     | —                          | Emit only `normal` sets; omits warmup, failure, and dropset.          |
| `--note "<text>"`       | —                          | Written to `export_context.user_note` in the output.                  |
| `--hevy-api-key <key>`  | —                          | API key. Overrides `HEVY_API_KEY`.                                    |

## Output file naming

When `--output` is a directory or omitted, the file is named automatically and placed in `exports/` (created if needed). To write to a specific file, pass a path ending in `.json`.

| Scope      | Pattern                        |
| ---------- | ------------------------------ |
| `--from`   | `hevy-<from>-to-<to>.json`     |
| `--last`   | `hevy-<from>-to-<today>.json`  |
| `--last-n` | `hevy-recent-<n>-<today>.json` |

`<today>` is the current calendar day in the resolved time zone.

## Time zone

The CLI works in calendar dates; the Hevy API returns full timestamps. A single IANA time zone is applied across the whole run to convert timestamps to dates and to resolve "today". Resolution order:

1. `HEVY_EXPORT_TZ`
2. `TZ`
3. System default (`Intl`)

Set `HEVY_EXPORT_TZ=UTC` in CI for reproducible output.

## Output format notes

- `null` values are omitted. Missing fields should be treated as absent.
- `biometrics` is only present when `--with-bodyweight` is passed. Entries are not limited to the workout date range.

---

# hevy-routine-post CLI

Creates a **routine** in Hevy (`POST /v1/routines`) from a JSON file (same field conventions as the MCP `create-routine` tool: weights in **kg**).

## Authentication

Same as `hevy-export`: `HEVY_API_KEY` or `--hevy-api-key=KEY`.

## Usage

```bash
npm run hevy-routine-post -- path/to/routine.json
npm run hevy-routine-post -- --dry-run path/to/routine.json
node --env-file .env dist/hevy-routine-post.mjs --help
```

## JSON fields

- `title` (required), `notes` (optional).
- `folderId`: numeric id, or `null` for the default “My Routines” folder. If omitted, you can set **`folderName`** (exact string); the CLI lists folders and picks a match (if several share a title, the **newest** by `created_at` wins).
- `exercises[]`: each entry needs `sets[]` (same shape as MCP `create-routine`) and **either** `exerciseTemplateId` **or** `exerciseTitle` (exact Hevy template title, including custom exercises).

Use `--dry-run` to print the resolved API body without calling Hevy.
