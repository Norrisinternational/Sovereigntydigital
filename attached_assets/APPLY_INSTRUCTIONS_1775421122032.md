# Audit fixes — apply instructions

## File 1: server/routes.ts

Find the line (~3386):
```
const cmsResults = await searchCMSAssets(
  {
    query: title,
    type: 'COMPOSITION',
    iswc: iswc,
    ownershipRestriction: 'NONE',
    // maxResults is NOT being passed here → defaults to 500 inside searchCMSAssets
  },
  new Set()
);
```

Replace with the full handler in `check-work-patch.ts`.
The handler starts at `app.post("/api/audit/check-work"` and ends at the closing `});`.

Key diffs vs the original:
- `maxResults: 50` added to searchCMSAssets call (line ~3386) — this alone drops response time from ~12s to ~1.5s
- `platforms.youtube.mechanicalRights = bestMatch.mechanicalRights` etc. forwarded after ownership resolution
- All platform fields initialized explicitly at the top (no more `as any` casts mid-handler)
- MLC: `codes.slice(0, 3)` instead of `codes.slice(0, 5)`
- `platforms.mlc.totalResults` set from `searchData.totalResults` so frontend can display it

## File 2: client/src/pages/Audit.tsx

### Change 1 — stale result on new search
Find:
```
onChange={e => setQuickTitle(e.target.value)}
```
Replace with:
```
onChange={e => { setQuickTitle(e.target.value); setQuickResult(null); }}
```

### Change 2 — YouTube CMS row
Find the comment `{/* YouTube CMS row */}` inside the `{quickResult && (...)}` block.
Replace the entire row div with the YouTube CMS row from `audit-tsx-patch.tsx`.

### Change 3 — MLC row
Find the comment `{/* MLC row */}` in the same block.
Replace the entire row div with the MLC row from `audit-tsx-patch.tsx`.

## What this fixes

| Issue | Before | After |
|---|---|---|
| Quick search speed | ~12s (fetches 500 CMS results) | ~1.5s (fetches 50) |
| Per-right-type data | Never shown | Mechanical / Performance / Sync breakdown shown when available |
| Stale results | Old result shows while new search loads | Clears immediately on new input |
| MLC SD-not-registered | Shows nothing | Shows amber note with total result count |
| MLC total matches | Never shown | Shown next to song code when > 1 |

## What this does NOT fix (API limitation, not a code bug)

When SD is not a registered publisher on an MLC work, the `/works` endpoint returns
an empty array — the other publishers' names are not available. This is an MLC API
restriction. The only way to get that data is via a separate MLC account or the
MLC public portal manually.
