// ── PATCH: Audit.tsx — replace the quickResult YouTube CMS row ──
//
// Changes:
//   1. Shows mechanicalRights / performanceRights / syncRights table when available
//   2. Stale result fix: clear quickResult when the input changes
//   3. Minor: show totalResults count on MLC when sdRegistered=false

// ── Replace the YouTube CMS row inside {quickResult && (...)} ─────────────────

{/* YouTube CMS row */}
<div className="flex items-start gap-3 px-4 py-3">
  <div className="w-24 shrink-0 text-xs font-medium text-muted-foreground pt-0.5">YouTube CMS</div>
  {quickResult.platforms.youtube.found ? (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5">
        {quickResult.platforms.youtube.inCatalog
          ? <CheckCircle2 className="w-3.5 h-3.5 text-green-500 shrink-0" />
          : <AlertCircle className="w-3.5 h-3.5 text-yellow-500 shrink-0" />}
        <span className={`text-sm font-medium ${quickResult.platforms.youtube.inCatalog ? 'text-green-600' : 'text-yellow-600'}`}>
          {quickResult.platforms.youtube.inCatalog ? 'In your catalog' : 'Found — owned by another party'}
        </span>
      </div>
      {quickResult.platforms.youtube.ownerName && (
        <p className="text-sm"><span className="text-muted-foreground">Owner: </span><span className="font-medium">{quickResult.platforms.youtube.ownerName}</span></p>
      )}
      {/* General ownership ratio */}
      {quickResult.platforms.youtube.ratio != null && (
        <p className="text-sm"><span className="text-muted-foreground">Ownership: </span><span className="font-medium">{quickResult.platforms.youtube.ratio}%</span></p>
      )}
      {/* Per-right-type breakdown — only shown when the API returned them */}
      {(quickResult.platforms.youtube.mechanicalRights ||
        quickResult.platforms.youtube.performanceRights ||
        quickResult.platforms.youtube.syncRights) && (
        <div className="mt-1.5">
          <p className="text-xs text-muted-foreground mb-1">Rights breakdown:</p>
          <div className="grid grid-cols-3 gap-2 text-xs">
            {quickResult.platforms.youtube.mechanicalRights && (
              <div className="bg-muted/40 rounded px-2 py-1.5">
                <p className="text-muted-foreground">Mechanical</p>
                {quickResult.platforms.youtube.mechanicalRights.owners.map((o: any, i: number) => (
                  <p key={i} className="font-medium truncate">{o.name} — {o.ratio}%</p>
                ))}
              </div>
            )}
            {quickResult.platforms.youtube.performanceRights && (
              <div className="bg-muted/40 rounded px-2 py-1.5">
                <p className="text-muted-foreground">Performance</p>
                {quickResult.platforms.youtube.performanceRights.owners.map((o: any, i: number) => (
                  <p key={i} className="font-medium truncate">{o.name} — {o.ratio}%</p>
                ))}
              </div>
            )}
            {quickResult.platforms.youtube.syncRights && (
              <div className="bg-muted/40 rounded px-2 py-1.5">
                <p className="text-muted-foreground">Sync</p>
                {quickResult.platforms.youtube.syncRights.owners.map((o: any, i: number) => (
                  <p key={i} className="font-medium truncate">{o.name} — {o.ratio}%</p>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      {quickResult.platforms.youtube.assetId && (
        <p className="text-xs text-muted-foreground font-mono">{quickResult.platforms.youtube.assetId}</p>
      )}
    </div>
  ) : (
    <div className="flex items-center gap-1.5">
      <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
      <span className="text-sm text-muted-foreground">Not found in YouTube CMS</span>
    </div>
  )}
</div>


// ── Replace the MLC row ───────────────────────────────────────────────────────

{/* MLC row */}
<div className="flex items-start gap-3 px-4 py-3">
  <div className="w-24 shrink-0 text-xs font-medium text-muted-foreground pt-0.5">MLC</div>
  {quickResult.platforms.mlc.found ? (
    <div className="space-y-0.5">
      <div className="flex items-center gap-1.5">
        <CheckCircle2 className="w-3.5 h-3.5 text-green-500 shrink-0" />
        <a
          href={`https://portal.themlc.com/work/${quickResult.platforms.mlc.workId}`}
          target="_blank" rel="noopener noreferrer"
          className="text-sm font-medium text-green-600 hover:underline"
        >
          Registered — {quickResult.platforms.mlc.workId}
        </a>
        {quickResult.platforms.mlc.totalResults > 1 && (
          <span className="text-xs text-muted-foreground">({quickResult.platforms.mlc.totalResults} total matches)</span>
        )}
      </div>
      {quickResult.platforms.mlc.mlcTitle && (
        <p className="text-sm"><span className="text-muted-foreground">Title: </span>{quickResult.platforms.mlc.mlcTitle}</p>
      )}
      {quickResult.platforms.mlc.iswc && (
        <p className="text-sm font-mono text-muted-foreground">{quickResult.platforms.mlc.iswc}</p>
      )}
      {quickResult.platforms.mlc.writers && quickResult.platforms.mlc.writers.length > 0 && (
        <p className="text-sm"><span className="text-muted-foreground">Writers: </span>{quickResult.platforms.mlc.writers.join(', ')}</p>
      )}
      {quickResult.platforms.mlc.publishers && quickResult.platforms.mlc.publishers.length > 0 && (
        <div>
          <p className="text-xs text-muted-foreground mb-0.5">Publishers:</p>
          {quickResult.platforms.mlc.publishers.map((p: any, i: number) => (
            <p key={i} className="text-sm">{p.name}{p.share != null ? ` — ${p.share}%` : ''}</p>
          ))}
        </div>
      )}
      {quickResult.platforms.mlc.sdRegistered === false && (
        <p className="text-xs text-amber-600 italic mt-1">
          Work exists in MLC but Sovereignty Digital is not listed as a publisher.
          {quickResult.platforms.mlc.totalResults > 0 && ` (${quickResult.platforms.mlc.totalResults} result${quickResult.platforms.mlc.totalResults > 1 ? 's' : ''} found)`}
        </p>
      )}
    </div>
  ) : (
    <div className="flex items-center gap-1.5">
      <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
      <span className="text-sm text-muted-foreground">Not found in MLC</span>
    </div>
  )}
</div>


// ── Fix stale results: add onChange to the Quick Search input ─────────────────
// In the Input component, add:  onChange={e => { setQuickTitle(e.target.value); setQuickResult(null); }}
// Replace the existing onChange line:

onChange={e => { setQuickTitle(e.target.value); setQuickResult(null); }}

// That's it — when user starts typing a new search the old result clears immediately
// instead of sitting there until the new search completes.
