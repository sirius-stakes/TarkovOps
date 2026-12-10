# Static data bundle

`tasks-{ja,en}.json`, `items-{ja,en}.json`, `barters-{ja,en}.json` and
`ammo-{ja,en}.json` are the normal boot data source for TarkovOps. Regenerate
them from the public `json.tarkov.dev` static endpoints with:

```sh
npm run fetch-data
```

The script writes only after a complete, non-empty response, so a failed fetch
never destroys the existing files.

## Source endpoints

- `/regular/tasks` + `/regular/tasks_{ja,en}` — task graph, objectives and
  localized objective text
- `/regular/items` + `/regular/items_{ja,en}` — item names, icons, types and
  cash purchase offers
- `/regular/traders` + `/regular/traders_{ja,en}` — trader names
- `/regular/maps` + `/regular/maps_{ja,en}` — map names
- `/regular/barters` — barter offers (`requiredItems` / `offeredItem` by id)

The fetch script resolves ids and translation keys into the slim shape the app
normalizes at runtime. Only items referenced by tasks or barters are written,
which keeps the bundle small. Item icons fall back to
`https://assets.tarkov.dev/<itemId>-icon.webp` when `iconLink` is missing.

## Current bundle

The bundle was generated against `https://json.tarkov.dev/regular/*` and
contains the full regular-mode task graph (506 tasks), task/barter item index
(4,166 items), barter offers (887) and ammunition (200).

Japanese task **descriptions** are localized through `/regular/tasks_ja`.
Upstream does not currently provide Japanese task **names** in that file, so
task names fall back to the English value (or a readable `normalizedName`).
Trader nicknames are also returned in English by the upstream translation file.
This is a data-source limitation; the app never fabricates translated names.
