import SearchBar from "@/components/SearchBar";
import FilterBar, { type FilterOption } from "@/components/FilterBar";
import SongCard from "@/components/SongCard";
import GlobalSearch from "@/components/GlobalSearch";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Composition } from "@shared/schema";
import { useLocation } from "wouter";

export default function SongCatalog() {
  const [, setLocation] = useLocation();
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<FilterOption>("all");

  const queryParams = new URLSearchParams();
  if (searchQuery) queryParams.set('search', searchQuery);
  if (activeFilter !== 'all') queryParams.set('filter', activeFilter);
  queryParams.set('includeClaimers', 'true');
  const queryString = queryParams.toString();
  const queryUrl = `/api/compositions?${queryString}`;

  interface ClaimerInfo {
    name: string;
    mechanicalShare: number;
    performanceShare: number;
    synchronizationShare: number;
  }
  
  interface CompositionWithClaimers extends Composition {
    claimers?: ClaimerInfo[];
  }

  const { data: compositions = [], isLoading } = useQuery<CompositionWithClaimers[]>({
    queryKey: [queryUrl],
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-muted-foreground">Loading catalog...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Song Catalog</h1>
          <p className="text-muted-foreground mt-1">
            {compositions.length} song{compositions.length !== 1 ? 's' : ''} in your catalog
          </p>
        </div>
        <div className="flex gap-2">
          <GlobalSearch />
          <Button data-testid="button-add-song" onClick={() => console.log('Add song functionality coming soon')}>
            <Plus className="w-4 h-4 mr-2" />
            Add Song
          </Button>
        </div>
      </div>

      <div className="space-y-4">
        <SearchBar onSearch={setSearchQuery} />
        <FilterBar onFilterChange={setActiveFilter} />
      </div>

      {compositions.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-muted-foreground">
            {searchQuery || activeFilter !== 'all' 
              ? 'No songs found matching your criteria' 
              : 'No songs in your catalog yet. Sync from YouTube to get started.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {compositions.map((song) => (
            <SongCard
              key={song.id}
              compositionId={song.id}
              title={song.title}
              ytAssetId={song.ytAssetId}
              iswc={song.iswc || undefined}
              writers={song.writers || []}
              publishers={song.claimers}
              mechanicalRights={song.mechanicalRights}
              performanceRights={song.performanceRights}
              synchronizationRights={song.synchronizationRights}
              ownershipStatus={song.ownershipStatus as any}
              bmiStatus={song.bmiStatus || undefined}
              bmiNotes={song.bmiNotes || undefined}
              mlcStatus={song.mlcStatus || undefined}
              mlcNotes={song.mlcNotes || undefined}
              onViewDetails={() => setLocation(`/song/${song.id}`)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
