import SearchBar from "@/components/SearchBar";
import FilterBar, { type FilterOption } from "@/components/FilterBar";
import GlobalSearch from "@/components/GlobalSearch";
import StatusBadge from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ChevronDown, ChevronRight, ExternalLink, Loader2 } from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Composition } from "@shared/schema";
import { useLocation } from "wouter";
import { cn } from "@/lib/utils";

interface ClaimerInfo {
  name: string;
  mechanicalShare: number;
  performanceShare: number;
  synchronizationShare: number;
}

interface CompositionWithClaimers extends Composition {
  claimers?: ClaimerInfo[];
}

interface RightsHolder {
  name: string;
  mechanical: number | null;
  performance: number | null;
  synchronization: number | null;
  sources: string[];
  isSD: boolean;
}

interface AllRightsHoldersData {
  found: boolean;
  holders?: RightsHolder[];
  message?: string;
}

const hasUnknownTitle = (title: string, ytAssetId: string) =>
  title === ytAssetId || /^[A-Z0-9]{10,}$/i.test(title);

function pct(val: number) {
  if (val === 0) return <span className="text-muted-foreground">0%</span>;
  return (
    <span className={cn(
      "font-medium tabular-nums",
      val > 100 && "text-red-500",
      val > 0 && val < 100 && "text-yellow-600 dark:text-yellow-400",
      val === 100 && "text-green-600 dark:text-green-400",
    )}>
      {val}%
    </span>
  );
}

function ClaimerPct({ val }: { val: number | null | undefined }) {
  const v = val ?? 0;
  if (v === 0) return <span className="text-muted-foreground text-xs">—</span>;
  return (
    <span className={cn(
      "text-xs tabular-nums font-medium",
      v > 0 && v < 100 && "text-yellow-600 dark:text-yellow-400",
      v === 100 && "text-green-600 dark:text-green-400",
    )}>
      {v}%
    </span>
  );
}

function SongRow({ song, onViewDetails }: { song: CompositionWithClaimers; onViewDetails: () => void }) {
  const [expanded, setExpanded] = useState(false);

  const isUnknown = hasUnknownTitle(song.title, song.ytAssetId);

  const { data: allHolders, isLoading: loadingOwnership } = useQuery<AllRightsHoldersData>({
    queryKey: ['/api/compositions', song.id, 'all-rights-holders'],
    queryFn: async () => {
      const res = await fetch(`/api/compositions/${song.id}/all-rights-holders`);
      if (!res.ok) throw new Error('Failed to fetch');
      return res.json();
    },
    enabled: expanded,
    staleTime: 5 * 60 * 1000,
  });

  const holders = allHolders?.holders ?? [];
  const localClaimers = song.claimers ?? [];

  const handleRowClick = () => setExpanded(e => !e);

  return (
    <>
      <tr
        className="border-b hover-elevate cursor-pointer"
        data-testid={`row-song-${song.ytAssetId}`}
        onClick={handleRowClick}
      >
        {/* Expand toggle */}
        <td className="pl-3 pr-1 py-3 w-8">
          {expanded
            ? <ChevronDown className="w-4 h-4 text-muted-foreground" />
            : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
        </td>

        {/* Song name */}
        <td className="py-3 pr-3 max-w-xs">
          <div className={cn(
            "font-medium leading-tight",
            isUnknown && "font-mono text-xs text-muted-foreground"
          )} data-testid={`text-song-title-${song.ytAssetId}`}>
            {isUnknown ? song.ytAssetId : song.title}
          </div>
          {song.writers && song.writers.length > 0 && (
            <div className="text-xs text-muted-foreground mt-0.5 truncate">
              {song.writers.slice(0, 2).join(", ")}
              {song.writers.length > 2 && ` +${song.writers.length - 2}`}
            </div>
          )}
        </td>

        {/* Asset ID */}
        <td className="py-3 pr-3 hidden lg:table-cell">
          <span className="font-mono text-xs text-muted-foreground">{song.ytAssetId}</span>
        </td>

        {/* Mechanical */}
        <td className="py-3 pr-3 text-center">
          {pct(song.mechanicalRights)}
        </td>

        {/* Sync */}
        <td className="py-3 pr-3 text-center">
          {pct(song.synchronizationRights)}
        </td>

        {/* Local claimer count as hint */}
        <td className="py-3 pr-3 text-center hidden md:table-cell">
          {localClaimers.length > 0 ? (
            <Badge variant="secondary" className="text-xs">
              {localClaimers.length}
            </Badge>
          ) : (
            <span className="text-muted-foreground text-xs">—</span>
          )}
        </td>

        {/* Status */}
        <td className="py-3 pr-3 hidden sm:table-cell">
          <StatusBadge status={song.ownershipStatus as any} />
        </td>

        {/* View details */}
        <td className="py-3 pr-3">
          <Button
            variant="ghost"
            size="icon"
            data-testid={`button-view-${song.ytAssetId}`}
            onClick={e => { e.stopPropagation(); onViewDetails(); }}
            title="View details"
          >
            <ExternalLink className="w-4 h-4" />
          </Button>
        </td>
      </tr>

      {/* Expanded rights holders panel */}
      {expanded && (
        <tr className="bg-muted/30 border-b" data-testid={`row-owners-${song.ytAssetId}`}>
          <td />
          <td colSpan={7} className="py-3 pr-4">
            {loadingOwnership ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground py-1">
                <Loader2 className="w-3 h-3 animate-spin" />
                Loading rights holder data…
              </div>
            ) : holders.length === 0 ? (
              <p className="text-sm text-muted-foreground py-1">
                No rights holder data found in YouTube CMS, MLC, or local records
              </p>
            ) : (
              <div>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-muted-foreground">
                      <th className="text-left font-medium pb-1.5 pr-6">Rights Holder</th>
                      <th className="text-center font-medium pb-1.5 pr-6">Mechanical</th>
                      <th className="text-center font-medium pb-1.5 pr-6">Performance</th>
                      <th className="text-center font-medium pb-1.5 pr-6">Sync</th>
                      <th className="text-left font-medium pb-1.5">Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {holders.map((h, i) => (
                      <tr
                        key={i}
                        className={cn("border-t border-border/50", h.isSD && "bg-green-500/5")}
                        data-testid={`row-holder-${song.ytAssetId}-${i}`}
                      >
                        <td className={cn("py-1.5 pr-6 font-medium", h.isSD && "text-green-700 dark:text-green-400")}>
                          {h.name}
                        </td>
                        <td className="py-1.5 pr-6 text-center"><ClaimerPct val={h.mechanical} /></td>
                        <td className="py-1.5 pr-6 text-center"><ClaimerPct val={h.performance} /></td>
                        <td className="py-1.5 pr-6 text-center"><ClaimerPct val={h.synchronization} /></td>
                        <td className="py-1.5 text-xs text-muted-foreground">
                          {h.sources.includes('mlc') && <span className="mr-1">MLC</span>}
                          {h.sources.some(s => s.startsWith('youtube')) && <span className="mr-1">YouTube</span>}
                          {h.sources.includes('local') && <span>Local</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  );
}

export default function SongCatalog() {
  const [, setLocation] = useLocation();
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<FilterOption>("all");

  const queryParams = new URLSearchParams();
  if (searchQuery) queryParams.set('search', searchQuery);
  if (activeFilter !== 'all') queryParams.set('filter', activeFilter);
  queryParams.set('includeClaimers', 'true');
  const queryUrl = `/api/compositions?${queryParams.toString()}`;

  const { data: compositions = [], isLoading } = useQuery<CompositionWithClaimers[]>({
    queryKey: [queryUrl],
  });

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b shrink-0">
        <div>
          <h1 className="text-2xl font-bold">Song Catalog</h1>
          <p className="text-muted-foreground text-sm mt-0.5">
            {isLoading ? "Loading…" : `${compositions.length} song${compositions.length !== 1 ? "s" : ""}`}
          </p>
        </div>
        <GlobalSearch />
      </div>

      {/* Filters */}
      <div className="px-6 py-3 border-b shrink-0 space-y-2">
        <SearchBar onSearch={setSearchQuery} />
        <FilterBar onFilterChange={setActiveFilter} />
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto">
        {isLoading ? (
          <div className="flex items-center justify-center h-40">
            <div className="text-muted-foreground">Loading catalog…</div>
          </div>
        ) : compositions.length === 0 ? (
          <div className="flex items-center justify-center h-40">
            <p className="text-muted-foreground">
              {searchQuery || activeFilter !== "all"
                ? "No songs found matching your criteria"
                : "No songs in your catalog yet. Sync from YouTube to get started."}
            </p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-background border-b z-10">
              <tr className="text-xs text-muted-foreground">
                <th className="w-8" />
                <th className="text-left font-medium py-2 pr-3 pl-1">Song Name</th>
                <th className="text-left font-medium py-2 pr-3 hidden lg:table-cell">Asset ID</th>
                <th className="text-center font-medium py-2 pr-3">Mechanical</th>
                <th className="text-center font-medium py-2 pr-3">Sync</th>
                <th className="text-center font-medium py-2 pr-3 hidden md:table-cell">Synced</th>
                <th className="text-left font-medium py-2 pr-3 hidden sm:table-cell">Status</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {compositions.map(song => (
                <SongRow
                  key={song.id}
                  song={song}
                  onViewDetails={() => setLocation(`/song/${song.id}`)}
                />
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
