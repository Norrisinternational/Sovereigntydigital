import SearchBar from "@/components/SearchBar";
import FilterBar, { type FilterOption } from "@/components/FilterBar";
import GlobalSearch from "@/components/GlobalSearch";
import StatusBadge from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ChevronDown, ChevronRight, ExternalLink, Loader2, CheckCircle2, XCircle, MinusCircle, Pencil, Check, X } from "lucide-react";
import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import type { Composition } from "@shared/schema";
import { useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { apiRequest, queryClient } from "@/lib/queryClient";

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

function SharePct({ val }: { val: number | null | undefined }) {
  const v = val ?? null;
  if (v === null) return <span className="text-muted-foreground text-xs">—</span>;
  if (v === 0) return <span className="text-muted-foreground text-xs">0%</span>;
  return (
    <span className={cn(
      "text-xs tabular-nums font-medium",
      v > 100 && "text-red-500",
      v > 0 && v < 100 && "text-yellow-600 dark:text-yellow-400",
      v === 100 && "text-green-600 dark:text-green-400",
    )}>
      {v}%
    </span>
  );
}

function PlatformStatus({ status }: { status: string | null | undefined }) {
  if (status === 'verified' || status === 'registered') {
    return <CheckCircle2 className="w-3.5 h-3.5 text-green-500 inline" />;
  }
  if (status === 'conflict' || status === 'error') {
    return <XCircle className="w-3.5 h-3.5 text-red-500 inline" />;
  }
  return <MinusCircle className="w-3.5 h-3.5 text-muted-foreground/50 inline" />;
}

function sourceLabel(sources: string[]): string {
  const labels: string[] = [];
  if (sources.some(s => s.startsWith('youtube'))) labels.push('YouTube CMS');
  if (sources.includes('mlc')) labels.push('MLC');
  if (sources.includes('local')) labels.push('Catalog');
  return labels.join(', ') || 'Unknown';
}

function ExpandedPanel({ song, holders, loading }: {
  song: CompositionWithClaimers;
  holders: RightsHolder[];
  loading: boolean;
}) {
  const hasYouTube = !!song.ytAssetId;
  const sdYTMech = song.mechanicalRights ?? 0;
  const sdYTPerf = song.performanceRights ?? 0;
  const sdYTSync = song.synchronizationRights ?? 0;
  const hasSDYouTube = sdYTMech > 0 || sdYTPerf > 0 || sdYTSync > 0;

  return (
    <div className="py-3 pr-4 space-y-4">
      {/* Platform Registration */}
      <div>
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
          Platform Registration
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {/* YouTube CMS */}
          <div className="rounded-md border bg-background px-3 py-2">
            <div className="flex items-center gap-1.5 mb-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-green-500 shrink-0" />
              <span className="text-xs font-medium">YouTube CMS</span>
            </div>
            <p className="font-mono text-[10px] text-muted-foreground truncate" title={song.ytAssetId}>
              {song.ytAssetId}
            </p>
            {hasSDYouTube && (
              <p className="text-[10px] text-muted-foreground mt-0.5">
                SD: {sdYTMech}% / {sdYTPerf}% / {sdYTSync}%
              </p>
            )}
          </div>

          {/* MLC */}
          <div className="rounded-md border bg-background px-3 py-2">
            <div className="flex items-center gap-1.5 mb-1">
              <PlatformStatus status={song.mlcStatus} />
              <span className="text-xs font-medium">MLC</span>
            </div>
            <p className="text-[10px] text-muted-foreground">
              {song.mlcStatus === 'verified' ? 'Registered' :
               song.mlcStatus === 'not_found' ? 'Not found' :
               'Not checked'}
            </p>
            {song.iswc && <p className="font-mono text-[10px] text-muted-foreground">{song.iswc}</p>}
          </div>

          {/* BMI */}
          <div className="rounded-md border bg-background px-3 py-2">
            <div className="flex items-center gap-1.5 mb-1">
              <PlatformStatus status={song.bmiStatus} />
              <span className="text-xs font-medium">BMI</span>
            </div>
            <p className="text-[10px] text-muted-foreground">
              {song.bmiStatus === 'verified' ? 'Registered' :
               song.bmiStatus === 'conflict' ? 'Conflict' :
               'Not verified'}
            </p>
          </div>

          {/* ASCAP */}
          <div className="rounded-md border bg-background px-3 py-2">
            <div className="flex items-center gap-1.5 mb-1">
              <PlatformStatus status={song.ascapStatus} />
              <span className="text-xs font-medium">ASCAP</span>
            </div>
            <p className="text-[10px] text-muted-foreground">
              {song.ascapStatus === 'verified' ? 'Registered' :
               song.ascapStatus === 'conflict' ? 'Conflict' :
               'Not verified'}
            </p>
          </div>

          {/* Songview */}
          <div className="rounded-md border bg-background px-3 py-2">
            <div className="flex items-center gap-1.5 mb-1">
              <PlatformStatus status={song.songviewStatus} />
              <span className="text-xs font-medium">Songview</span>
            </div>
            <p className="text-[10px] text-muted-foreground">
              {song.songviewStatus === 'verified' ? 'Registered' :
               song.songviewStatus === 'conflict' ? 'Conflict' :
               'Not verified'}
            </p>
          </div>
        </div>
      </div>

      {/* Rights Holders */}
      <div>
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
          Rights Holders
        </p>
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground py-1">
            <Loader2 className="w-3 h-3 animate-spin" />
            Loading rights holder data…
          </div>
        ) : holders.length === 0 ? (
          <p className="text-sm text-muted-foreground py-1">
            No rights holder data found in YouTube CMS, MLC, or catalog records
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-muted-foreground border-b border-border/50">
                <th className="text-left font-medium pb-1.5 pr-4">Rights Holder</th>
                <th className="text-center font-medium pb-1.5 pr-4">Mechanical</th>
                <th className="text-center font-medium pb-1.5 pr-4">Performance</th>
                <th className="text-center font-medium pb-1.5 pr-4">Sync</th>
                <th className="text-left font-medium pb-1.5">Registered On</th>
              </tr>
            </thead>
            <tbody>
              {holders.map((h, i) => (
                <tr
                  key={i}
                  className={cn(
                    "border-b border-border/30",
                    h.isSD && "bg-green-500/5"
                  )}
                  data-testid={`row-holder-${song.ytAssetId}-${i}`}
                >
                  <td className={cn(
                    "py-1.5 pr-4 font-medium text-sm",
                    h.isSD && "text-green-700 dark:text-green-400"
                  )}>
                    {h.name}
                    {h.isSD && (
                      <span className="ml-1.5 text-[10px] text-green-600 dark:text-green-500 font-normal">(SD)</span>
                    )}
                  </td>
                  <td className="py-1.5 pr-4 text-center"><SharePct val={h.mechanical} /></td>
                  <td className="py-1.5 pr-4 text-center"><SharePct val={h.performance} /></td>
                  <td className="py-1.5 pr-4 text-center"><SharePct val={h.synchronization} /></td>
                  <td className="py-1.5 text-xs text-muted-foreground">
                    {sourceLabel(h.sources)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function SongRow({ song, onViewDetails }: { song: CompositionWithClaimers; onViewDetails: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");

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

  const titleMutation = useMutation({
    mutationFn: async (title: string) => {
      const res = await apiRequest('PATCH', `/api/compositions/${song.id}/title`, { title });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/compositions'] });
      setEditingTitle(false);
    },
  });

  const startEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    setDraftTitle("");
    setEditingTitle(true);
  };

  const saveEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (draftTitle.trim()) titleMutation.mutate(draftTitle.trim());
  };

  const cancelEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingTitle(false);
  };

  const holders = allHolders?.holders ?? [];
  const localClaimers = song.claimers ?? [];

  return (
    <>
      <tr
        className="border-b hover-elevate cursor-pointer"
        data-testid={`row-song-${song.ytAssetId}`}
        onClick={() => !editingTitle && setExpanded(e => !e)}
      >
        <td className="pl-3 pr-1 py-3 w-8">
          {expanded
            ? <ChevronDown className="w-4 h-4 text-muted-foreground" />
            : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
        </td>

        <td className="py-3 pr-3 max-w-xs">
          {editingTitle ? (
            <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
              <Input
                autoFocus
                className="h-7 text-sm py-0 px-2"
                placeholder="Enter song title…"
                value={draftTitle}
                onChange={e => setDraftTitle(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && draftTitle.trim()) titleMutation.mutate(draftTitle.trim());
                  if (e.key === 'Escape') setEditingTitle(false);
                }}
              />
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7 shrink-0"
                disabled={!draftTitle.trim() || titleMutation.isPending}
                onClick={saveEdit}
                data-testid={`button-save-title-${song.ytAssetId}`}
              >
                {titleMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3 text-green-600" />}
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7 shrink-0"
                onClick={cancelEdit}
                data-testid={`button-cancel-title-${song.ytAssetId}`}
              >
                <X className="w-3 h-3 text-muted-foreground" />
              </Button>
            </div>
          ) : (
            <div className="flex items-start gap-1.5 group/title">
              <div className="min-w-0">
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
              </div>
              {isUnknown && (
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-6 w-6 shrink-0 opacity-0 group-hover/title:opacity-100 mt-0.5"
                  onClick={startEdit}
                  title="Set song title"
                  data-testid={`button-edit-title-${song.ytAssetId}`}
                >
                  <Pencil className="w-3 h-3" />
                </Button>
              )}
            </div>
          )}
        </td>

        <td className="py-3 pr-3 hidden lg:table-cell">
          <span className="font-mono text-xs text-muted-foreground">{song.ytAssetId}</span>
        </td>

        <td className="py-3 pr-3 text-center">{pct(song.mechanicalRights)}</td>
        <td className="py-3 pr-3 text-center">{pct(song.synchronizationRights)}</td>

        <td className="py-3 pr-3 text-center hidden md:table-cell">
          {localClaimers.length > 0 ? (
            <Badge variant="secondary" className="text-xs">{localClaimers.length}</Badge>
          ) : (
            <span className="text-muted-foreground text-xs">—</span>
          )}
        </td>

        <td className="py-3 pr-3 hidden sm:table-cell">
          <StatusBadge status={song.ownershipStatus as any} />
        </td>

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

      {expanded && (
        <tr className="bg-muted/20 border-b" data-testid={`row-owners-${song.ytAssetId}`}>
          <td />
          <td colSpan={7}>
            <ExpandedPanel song={song} holders={holders} loading={loadingOwnership} />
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
    queryKey: ['/api/compositions', searchQuery, activeFilter, 'withClaimers'],
    queryFn: async () => {
      const res = await fetch(queryUrl, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch compositions');
      return res.json();
    },
    staleTime: 0,
  });

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-6 py-4 border-b shrink-0">
        <div>
          <h1 className="text-2xl font-bold">Song Catalog</h1>
          <p className="text-muted-foreground text-sm mt-0.5">
            {isLoading ? "Loading…" : `${compositions.length} song${compositions.length !== 1 ? "s" : ""}`}
          </p>
        </div>
        <GlobalSearch />
      </div>

      <div className="px-6 py-3 border-b shrink-0 space-y-2">
        <SearchBar onSearch={setSearchQuery} />
        <FilterBar onFilterChange={setActiveFilter} />
      </div>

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
