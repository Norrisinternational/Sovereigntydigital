import SearchBar from "@/components/SearchBar";
import FilterBar, { type FilterOption } from "@/components/FilterBar";
import SongCard from "@/components/SongCard";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { useState } from "react";

//todo: remove mock functionality
const mockCatalog = [
  {
    id: "1",
    title: "BigXthaPlug - The Largest (Official Music Video)",
    ytAssetId: "A737550886833305",
    iswc: "T-323.932.770-5",
    writers: ["Allen Thomas Sylvester", "Anderson Tony Coles", "Brown Harold"],
    mechanicalRights: 62.5,
    performanceRights: 107.14,
    synchronizationRights: 100,
    ownershipStatus: "conflict" as const,
  },
  {
    id: "2",
    title: "RAUD & DDOSAMA - RATE FAMOUS GIRLS 1-10",
    ytAssetId: "Ab3V-iWjvaE",
    iswc: "T-924.123.456-7",
    writers: ["RAUD", "DDOSAMA"],
    mechanicalRights: 100,
    performanceRights: 100,
    synchronizationRights: 100,
    ownershipStatus: "complete" as const,
  },
  {
    id: "3",
    title: "They did too much - fraud funny stream viral",
    ytAssetId: "SkCFXojcSZk",
    writers: ["Unknown Artist"],
    mechanicalRights: 50,
    performanceRights: 75,
    synchronizationRights: 80,
    ownershipStatus: "insufficient" as const,
  },
  {
    id: "4",
    title: "RAUD X BRIL - NO MUNCHIES (Official Video)",
    ytAssetId: "K3cYk6bHxMY",
    writers: ["RAUD", "BRIL"],
    mechanicalRights: 100,
    performanceRights: 100,
    synchronizationRights: 100,
    ownershipStatus: "complete" as const,
  },
  {
    id: "5",
    title: "Raud - Bippin In Red (Official Music Video)",
    ytAssetId: "b90tAeJPcOM",
    writers: ["Raud"],
    mechanicalRights: 75,
    performanceRights: 80,
    synchronizationRights: 70,
    ownershipStatus: "insufficient" as const,
  },
  {
    id: "6",
    title: "Summer Vibes Compilation",
    ytAssetId: "pFyYFAAU35M",
    writers: ["Various Artists"],
    mechanicalRights: 105,
    performanceRights: 110,
    synchronizationRights: 100,
    ownershipStatus: "conflict" as const,
  },
];

export default function SongCatalog() {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<FilterOption>("all");

  const filteredSongs = mockCatalog.filter(song => {
    const matchesSearch = 
      song.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      song.ytAssetId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      song.iswc?.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesFilter = 
      activeFilter === "all" || song.ownershipStatus === activeFilter;
    
    return matchesSearch && matchesFilter;
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Song Catalog</h1>
          <p className="text-muted-foreground mt-1">
            {filteredSongs.length} songs in your catalog
          </p>
        </div>
        <Button data-testid="button-add-song">
          <Plus className="w-4 h-4 mr-2" />
          Add Song
        </Button>
      </div>

      <div className="space-y-4">
        <SearchBar onSearch={setSearchQuery} />
        <FilterBar onFilterChange={setActiveFilter} />
      </div>

      {filteredSongs.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-muted-foreground">No songs found matching your criteria</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredSongs.map((song) => (
            <SongCard
              key={song.id}
              {...song}
              onViewDetails={() => console.log('View details for:', song.title)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
