# Static data bundle

`tasks-{ja,en}.json` and `ammo-{ja,en}.json` are the normal boot data source for
TarkovOps. Regenerate them against the live API with:

```sh
npm run fetch-data
```

The script writes only after a complete, non-empty response, so a failed fetch
never destroys the existing files.

## Current bundle

The API endpoint (`https://api.tarkov.dev/graphql`) was returning HTTP 422
("GraphQL server unavailable") when this repository was updated. The committed
files therefore contain the curated early-game seed derived from
`src/data/fallbackData.ts` and are marked with
`"source": "bundled seed (tarkov.dev unavailable)"`.

Run `npm run fetch-data` when tarkov.dev is available again to replace them with
live Japanese/English task and ammunition data, including item `iconLink`,
`gridImageLink`, and category metadata.
