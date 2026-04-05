// ── PATCH: server/routes.ts — replace the app.post("/api/audit/check-work") handler ──
//
// Changes:
//   1. maxResults: 50 on the CMS search (was defaulting to 500 → ~12s per song)
//   2. Forward mechanicalRights / performanceRights / syncRights from bestMatch
//   3. Try exact title match before falling back to first result
//   4. MLC: search first 3 codes instead of 5 (faster, still thorough)

app.post("/api/audit/check-work", async (req, res) => {
  try {
    const { z } = await import("zod");
    const { getSongviewSearchUrl, getASCAPSearchUrl, getBMIRepertoireUrl } = await import("./songview");
    const workSchema = z.object({
      title: z.string().min(1, "Title is required"),
      iswc: z.string().optional(),
      writers: z.array(z.string()).optional(),
      hfaCode: z.string().optional(),
    });
    const parsed = workSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0].message });
    const { title, iswc, writers, hfaCode } = parsed.data;

    const platforms: any = {
      youtube: {
        found: false,
        assetId: undefined,
        source: "catalog",
        inCatalog: false,
        ownedByOther: false,
        ownerName: undefined,
        ratio: null,
        assetType: undefined,
        mechanicalRights: undefined,
        performanceRights: undefined,
        syncRights: undefined,
      },
      bmi: {
        found: false,
        workId: undefined,
        status: undefined,
        searchUrl: getBMIRepertoireUrl(title),
        source: "catalog",
      },
      ascap: {
        found: false,
        workId: undefined,
        status: undefined,
        searchUrl: getASCAPSearchUrl(title, writers?.[0]),
        source: "catalog",
      },
      songview: {
        found: false,
        workId: undefined,
        status: undefined,
        searchUrl: getSongviewSearchUrl(title, writers?.[0]),
        source: "catalog",
      },
      mlc: {
        found: false,
        workId: undefined,
        status: undefined,
        source: "api",
        sdRegistered: false,
        mlcTitle: undefined,
        iswc: undefined,
        writers: undefined,
        publishers: undefined,
        totalResults: 0,
      },
    };

    const missingPlatforms: string[] = [];
    const collectionGaps: string[] = [];

    // ── Step 1: local catalog lookup ─────────────────────────────────────────
    const compositions = await storage.searchAndFilterCompositions(null, null);
    const searchTitle = title.toLowerCase().trim();
    const matchingComp = compositions.find(c => {
      const catalogTitle = c.title.toLowerCase().trim();
      return (
        catalogTitle === searchTitle ||
        catalogTitle.includes(searchTitle) ||
        searchTitle.includes(catalogTitle)
      );
    });

    if (matchingComp) {
      platforms.youtube.found    = true;
      platforms.youtube.assetId  = matchingComp.ytAssetId || undefined;
      platforms.youtube.inCatalog = true;
      if (matchingComp.bmiStatus === "verified")      { platforms.bmi.found = true;      platforms.bmi.status = "verified"; }
      if (matchingComp.ascapStatus === "verified")    { platforms.ascap.found = true;    platforms.ascap.status = "verified"; }
      if (matchingComp.songviewStatus === "verified") { platforms.songview.found = true; platforms.songview.status = "verified"; }
      if (matchingComp.mlcStatus === "verified")      { platforms.mlc.found = true;      platforms.mlc.status = "verified"; }
    }

    // ── Step 2: YouTube CMS global search — capped at 50 results (1 page) ───
    try {
      const cmsResults = await searchCMSAssets(
        {
          query: title,
          type: "COMPOSITION",
          iswc: iswc,
          ownershipRestriction: "NONE",
          maxResults: 50,           // FIX: was defaulting to 500 → ~12s. 50 = 1 page, < 2s.
        },
        new Set()
      );

      if (cmsResults?.assets?.length > 0) {
        // Prefer exact title match, fall back to first result
        const lc = title.toLowerCase().trim();
        const bestMatch =
          cmsResults.assets.find((a: CMSSearchResult) => a.title?.toLowerCase().trim() === lc) ||
          cmsResults.assets[0];

        platforms.youtube.found      = true;
        platforms.youtube.assetId    = bestMatch.id;
        platforms.youtube.source     = "cms";
        platforms.youtube.inCatalog  = !!matchingComp;
        platforms.youtube.ownedByOther = !matchingComp && !bestMatch.inCatalog;
        platforms.youtube.assetType  = bestMatch.type;

        // Resolve owner name from general ownership bucket
        const rawOwnership = bestMatch.ownership;
        if (rawOwnership?.owner) {
          try {
            const nameMap = await resolveContentOwnerNames([rawOwnership.owner]);
            platforms.youtube.ownerName = nameMap.get(rawOwnership.owner) || rawOwnership.owner;
          } catch (_) {
            platforms.youtube.ownerName = rawOwnership.owner;
          }
          platforms.youtube.ratio = rawOwnership.ratio ?? null;
        }

        // FIX: forward per-right-type breakdowns (were computed but never sent)
        if (bestMatch.mechanicalRights)  platforms.youtube.mechanicalRights  = bestMatch.mechanicalRights;
        if (bestMatch.performanceRights) platforms.youtube.performanceRights = bestMatch.performanceRights;
        if (bestMatch.syncRights)        platforms.youtube.syncRights        = bestMatch.syncRights;
      }
    } catch (cmsError) {
      console.log("YouTube CMS search failed:", cmsError);
    }

    // ── Step 3: MLC search ───────────────────────────────────────────────────
    if (title) {
      try {
        const { getMLCIdToken } = await import("./mlc");
        const idToken = await getMLCIdToken();
        const searchResp = await fetch("https://public-api.themlc.com/search/works", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${idToken}`,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({ workTitle: title.trim() }),
        });

        if (searchResp.ok) {
          const searchData = await searchResp.json() as any;
          const codes: string[] = searchData.mlcSongCodes || [];
          platforms.mlc.totalResults = searchData.totalResults || 0;

          if (codes.length > 0) {
            const firstCode = codes[0];
            platforms.mlc.found  = true;
            platforms.mlc.workId = firstCode;
            platforms.mlc.status = "registered";

            // Try to get publisher details — only returns data if SD is registered publisher
            try {
              const sdWorks = await getMultipleMLCWorks(codes.slice(0, 3)); // FIX: was 5
              if (sdWorks.length > 0) {
                const w = sdWorks[0];
                platforms.mlc.mlcTitle    = w.primaryTitle || null;
                platforms.mlc.iswc        = w.iswc || null;
                platforms.mlc.writers     = formatMLCWriters(w.writers);
                platforms.mlc.publishers  = formatMLCPublishers(w.publishers);
                platforms.mlc.sdRegistered = true;
              } else {
                platforms.mlc.sdRegistered = false;
              }
            } catch (_) { /* ignore — MLC /works endpoint failed */ }
          }
        }
      } catch (err) {
        console.log("MLC search failed for:", title);
      }
    }

    // ── Step 4: compute gaps ─────────────────────────────────────────────────
    if (!platforms.youtube.found) { missingPlatforms.push("YouTube CMS"); collectionGaps.push("No YouTube sync licensing"); }
    if (!platforms.bmi.found)      { missingPlatforms.push("BMI");      collectionGaps.push("No BMI performance royalties (verify manually)"); }
    if (!platforms.ascap.found)    { missingPlatforms.push("ASCAP");    collectionGaps.push("No ASCAP performance royalties (verify manually)"); }
    if (!platforms.songview.found) { missingPlatforms.push("Songview"); }
    if (!platforms.mlc.found)      { missingPlatforms.push("MLC");      collectionGaps.push("No MLC mechanical royalties"); }

    res.json({
      work: { title, iswc, writers, hfaCode },
      platforms,
      missingPlatforms,
      collectionGaps,
      note: "BMI/ASCAP/Songview results are based on local catalog verification status. Use the provided search URLs for manual verification.",
    });
  } catch (error: any) {
    console.error("Audit check error:", error);
    res.status(500).json({ error: "Failed to audit work" });
  }
});
