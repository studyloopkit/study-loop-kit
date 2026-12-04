# Local conventions (one file per country)

How a country's school books draw things, as data, so no component hard-codes it: `conventions/<country>.json`
(the country code of the lesson ids and curriculum profiles: `dz`, `fr`…), merged over `default.json`.

| Key | Values | Used by |
|---|---|---|
| `timeline_dir` | `"rtl"` (oldest on the right), `"ltr"` (oldest on the left), `"reading"` (the lesson's reading direction) | `sequence` time lines: paper, play, film slide |
| `digits` | `"western"` / `"eastern"` | facts for the assistant (`card --for`); a lesson's own `"digits"` still decides |
| `column_sums` | `{dir: "ltr", sign: "left", carries: "above"}` | facts (`column_arithmetic` draws them left to right with the sign on the left) |
| `division` | `"bracket"` (the number to share on the left, the divisor on the right, the quotient under it) | facts |
| `grid` | `{dir: "reading" \| "ltr" \| "rtl"}`: tables such as «استخرج من النص» columns | facts |
| `decimal_mark` | `","` or `"."` | facts |
| `lang` | `{<lang>: {…the keys above}}`: a part for lessons in that language (Algeria: French lessons run left to right) | merge |

Which file: the lesson's `curriculum` profile names its `country` (`curricula/dz-primary.json` → `dz`), else the
lesson's `country`, else the first part of its id (`dz/3ap/history/t1-d1`); none → `default.json` only (time lines
in the reading direction). Loaders, twins with the same merge: `SLK.conventions` (`conventions/conventions.js`,
bundled into `app/components.js` with the data by `python3 slk.py bundle`) and `tools/slk_conventions.py`. A
component asks `SLK.conventions.timelineDir(ctx)`; `SLK.kit.ctx({lesson})` puts the resolved conventions in
`ctx.conventions`.

## A country adds its file

1. Copy `fr.json` to `conventions/<code>.json`: `"kind": "conventions"`, `"id"` and `"country"` = the file name.
2. Write only what differs from `default.json` (a key left out keeps the default), with a `"lang"` part where a
   language is drawn differently.
3. Its curriculum profile (`curricula/<id>.json`) names the same `"country"`.
4. `python3 slk.py bundle`, then `node tests/run.mjs` and `python3 -m unittest discover tests` (the files are
   checked in `tests/test_conventions.py`).
