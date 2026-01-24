import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Search as SearchIcon, Plus, Check, Music2, FileAudio, Globe, MapPin, DollarSign, Users } from "lucide-react";
import { useLocation } from "wouter";

interface RightTypeOwnership {
  totalRatio: number;
  owners: {
    name: string;
    ratio: number;
    territories?: string[];
  }[];
}

interface CMSSearchResult {
  id: string;
  type: string;
  title: string;
  description?: string;
  customId?: string;
  iswc?: string;
  isrc?: string;
  hfaCode?: string;
  label?: string;
  artists?: string[];
  writers?: string[];
  album?: string;
  releaseDate?: string;
  territory?: string[];
  inCatalog: boolean;
  compositionId?: string;
  ownership?: {
    territories?: string[];
    owner?: string;
    ratio?: number;
  };
  mechanicalRights?: RightTypeOwnership;
  performanceRights?: RightTypeOwnership;
  syncRights?: RightTypeOwnership;
}

interface SearchResponse {
  assets: CMSSearchResult[];
  total: number;
  inCatalogCount: number;
  notInCatalogCount: number;
  nextPageToken?: string;
}

export default function Search() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [assetType, setAssetType] = useState("all");
  const [isrcFilter, setIsrcFilter] = useState("");
  const [iswcFilter, setIswcFilter] = useState("");
  const [artistFilter, setArtistFilter] = useState("");
  const [ownershipFilter, setOwnershipFilter] = useState("MINE"); // MINE = my assets, NONE = all assets
  const [hasSearched, setHasSearched] = useState(false);

  const buildSearchParams = () => {
    const params = new URLSearchParams();
    if (searchQuery) params.append("query", searchQuery);
    if (assetType && assetType !== "all") params.append("type", assetType);
    if (isrcFilter) params.append("isrc", isrcFilter);
    if (iswcFilter) params.append("iswc", iswcFilter);
    if (artistFilter) params.append("artist", artistFilter);
    if (ownershipFilter) params.append("ownership", ownershipFilter);
    return params.toString();
  };

  const { data: searchResults, isLoading, refetch } = useQuery<SearchResponse>({
    queryKey: ['/api/youtube/search', searchQuery, assetType, isrcFilter, iswcFilter, artistFilter, ownershipFilter],
    queryFn: async () => {
      const params = buildSearchParams();
      const res = await fetch(`/api/youtube/search?${params}`);
      if (!res.ok) throw new Error('Search failed');
      return res.json();
    },
    enabled: hasSearched,
  });

  const importMutation = useMutation({
    mutationFn: async (asset: CMSSearchResult) => {
      const res = await apiRequest('POST', '/api/youtube/import-asset', {
        assetId: asset.id,
        title: asset.title,
        iswc: asset.iswc,
        hfaCode: asset.hfaCode,
        writers: asset.writers,
        type: asset.type,
      });
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/compositions'] });
      queryClient.invalidateQueries({ queryKey: ['/api/youtube/search'] });
      toast({
        title: "Asset Imported",
        description: data.message || "Successfully added to your catalog",
      });
      refetch();
    },
    onError: (error: any) => {
      toast({
        title: "Import Failed",
        description: error?.message || "Could not import asset",
        variant: "destructive",
      });
    },
  });

  const handleSearch = () => {
    setHasSearched(true);
    refetch();
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSearch();
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type?.toLowerCase()) {
      case 'composition':
        return <Music2 className="h-4 w-4" />;
      case 'sound_recording':
        return <FileAudio className="h-4 w-4" />;
      default:
        return <Music2 className="h-4 w-4" />;
    }
  };

  const getTypeLabel = (type: string) => {
    switch (type?.toLowerCase()) {
      case 'composition':
        return 'Composition';
      case 'sound_recording':
        return 'Sound Recording';
      case 'music_video':
        return 'Music Video';
      default:
        return type || 'Unknown';
    }
  };

  const formatTerritories = (territories?: string[]) => {
    if (!territories || territories.length === 0) return null;
    
    const domesticTerritories = ['US', 'USA', 'United States'];
    const hasDomestic = territories.some(t => domesticTerritories.includes(t.toUpperCase()));
    const hasInternational = territories.some(t => !domesticTerritories.includes(t.toUpperCase()));
    const isWorldwide = territories.includes('WW') || territories.includes('worldwide') || territories.length > 10;
    
    if (isWorldwide) {
      return { domestic: true, international: true, label: 'Worldwide' };
    }
    return { domestic: hasDomestic, international: hasInternational, label: territories.slice(0, 3).join(', ') + (territories.length > 3 ? ` +${territories.length - 3}` : '') };
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">YouTube CMS Search</h1>
        <p className="text-muted-foreground mt-1">
          Search assets across the YouTube Content Manager
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <SearchIcon className="h-5 w-5" />
            Search Filters
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="text-sm font-medium mb-2 block">Assets to Show</label>
              <Select value={ownershipFilter} onValueChange={setOwnershipFilter}>
                <SelectTrigger data-testid="select-ownership">
                  <SelectValue placeholder="My assets" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="MINE">My assets</SelectItem>
                  <SelectItem value="NONE">All assets</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div>
              <label className="text-sm font-medium mb-2 block">Asset Type</label>
              <Select value={assetType} onValueChange={setAssetType}>
                <SelectTrigger data-testid="select-asset-type">
                  <SelectValue placeholder="All Types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="composition">Compositions</SelectItem>
                  <SelectItem value="sound_recording">Sound Recordings</SelectItem>
                  <SelectItem value="music_video">Music Videos</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div className="lg:col-span-2">
              <label className="text-sm font-medium mb-2 block">Search (title, artist, ID)</label>
              <Input
                placeholder="Search by title, artist, or custom ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyPress={handleKeyPress}
                data-testid="input-search-query"
              />
            </div>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="text-sm font-medium mb-2 block">Artist Name</label>
              <Input
                placeholder="Filter by artist..."
                value={artistFilter}
                onChange={(e) => setArtistFilter(e.target.value)}
                onKeyPress={handleKeyPress}
                data-testid="input-artist"
              />
            </div>
            
            <div>
              <label className="text-sm font-medium mb-2 block">ISRC</label>
              <Input
                placeholder="e.g. USRC17607839"
                value={isrcFilter}
                onChange={(e) => setIsrcFilter(e.target.value)}
                onKeyPress={handleKeyPress}
                data-testid="input-isrc"
              />
            </div>
            
            <div>
              <label className="text-sm font-medium mb-2 block">ISWC</label>
              <Input
                placeholder="e.g. T-123.456.789-0"
                value={iswcFilter}
                onChange={(e) => setIswcFilter(e.target.value)}
                onKeyPress={handleKeyPress}
                data-testid="input-iswc"
              />
            </div>
            
            <div className="flex items-end">
              <Button onClick={handleSearch} disabled={isLoading} className="w-full" data-testid="button-search">
                <SearchIcon className="h-4 w-4 mr-2" />
                {isLoading ? 'Searching...' : 'Search CMS'}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {hasSearched && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between flex-wrap gap-2">
              <CardTitle>Search Results</CardTitle>
              {searchResults && (
                <div className="flex items-center gap-2">
                  <Badge variant="outline" data-testid="badge-total-results">
                    {searchResults.total} found
                  </Badge>
                  <Badge variant="default" data-testid="badge-in-catalog">
                    {searchResults.inCatalogCount} in catalog
                  </Badge>
                  <Badge variant="secondary" data-testid="badge-not-in-catalog">
                    {searchResults.notInCatalogCount} not imported
                  </Badge>
                </div>
              )}
            </div>
            {searchResults && (
              <p className="text-xs text-muted-foreground mt-1">
                {ownershipFilter === 'NONE' 
                  ? 'Searching all assets across YouTube CMS. Use ISRC or ISWC for exact matches.'
                  : 'Searching your assets. Switch to "All assets" to find other publishers\' songs.'}
              </p>
            )}
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex items-center justify-center py-8">
                <div className="text-muted-foreground">Searching YouTube CMS...</div>
              </div>
            ) : !searchResults?.assets?.length ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <SearchIcon className="h-12 w-12 text-muted-foreground mb-4" />
                <p className="text-muted-foreground">No assets found matching your search criteria</p>
                <p className="text-sm text-muted-foreground mt-1">Try adjusting your filters or search terms</p>
              </div>
            ) : (
              <div className="space-y-4">
                {searchResults.assets.map((asset) => {
                  const territoryInfo = formatTerritories(asset.ownership?.territories || asset.territory);
                  
                  return (
                    <Card key={asset.id} className={asset.inCatalog ? 'border-primary/30 bg-primary/5' : ''} data-testid={`search-result-${asset.id}`}>
                      <CardContent className="p-4">
                        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                          <div className="flex-1 space-y-2">
                            <div className="flex items-start gap-2 flex-wrap">
                              {getTypeIcon(asset.type)}
                              <h3 className="font-semibold text-lg leading-tight">{asset.title}</h3>
                              <Badge variant="outline" className="ml-auto lg:ml-2">
                                {getTypeLabel(asset.type)}
                              </Badge>
                              {asset.inCatalog && (
                                <Badge variant="default" className="flex items-center gap-1">
                                  <Check className="h-3 w-3" />
                                  In Catalog
                                </Badge>
                              )}
                            </div>
                            
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 text-sm">
                              {asset.artists && asset.artists.length > 0 && (
                                <div className="flex items-center gap-1 text-muted-foreground">
                                  <Users className="h-3 w-3" />
                                  <span>Artists: {asset.artists.join(', ')}</span>
                                </div>
                              )}
                              {asset.writers && asset.writers.length > 0 && (
                                <div className="flex items-center gap-1 text-muted-foreground">
                                  <Users className="h-3 w-3" />
                                  <span>Writers: {asset.writers.slice(0, 2).join(', ')}{asset.writers.length > 2 ? ` +${asset.writers.length - 2}` : ''}</span>
                                </div>
                              )}
                              {asset.isrc && (
                                <div className="text-muted-foreground">
                                  <span className="font-medium">ISRC:</span> {asset.isrc}
                                </div>
                              )}
                              {asset.iswc && (
                                <div className="text-muted-foreground">
                                  <span className="font-medium">ISWC:</span> {asset.iswc}
                                </div>
                              )}
                              {asset.label && (
                                <div className="text-muted-foreground">
                                  <span className="font-medium">Label:</span> {asset.label}
                                </div>
                              )}
                            </div>
                            
                            <Tabs defaultValue="rights" className="mt-3">
                              <TabsList className="h-8">
                                <TabsTrigger value="rights" className="text-xs h-7" data-testid={`tab-rights-${asset.id}`}>Rights</TabsTrigger>
                                <TabsTrigger value="performance" className="text-xs h-7" data-testid={`tab-performance-${asset.id}`}>Performance</TabsTrigger>
                              </TabsList>
                              
                              <TabsContent value="rights" className="mt-2">
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                  <div className="p-3 rounded-md bg-muted/50">
                                    <div className="flex items-center justify-between mb-1">
                                      <div className="flex items-center gap-2">
                                        <DollarSign className="h-4 w-4 text-primary" />
                                        <span className="font-medium text-sm">Mechanical</span>
                                      </div>
                                      {asset.mechanicalRights && (
                                        <Badge variant={asset.mechanicalRights.totalRatio === 100 ? "default" : asset.mechanicalRights.totalRatio > 100 ? "destructive" : "secondary"}>
                                          {asset.mechanicalRights.totalRatio}%
                                        </Badge>
                                      )}
                                    </div>
                                    {asset.mechanicalRights ? (
                                      <div className="text-xs text-muted-foreground space-y-0.5">
                                        {asset.mechanicalRights.owners.slice(0, 3).map((owner, i) => (
                                          <div key={i}>{owner.name}: {owner.ratio}%</div>
                                        ))}
                                        {asset.mechanicalRights.owners.length > 3 && (
                                          <div>+{asset.mechanicalRights.owners.length - 3} more</div>
                                        )}
                                      </div>
                                    ) : (
                                      <p className="text-xs text-muted-foreground">No claims</p>
                                    )}
                                  </div>
                                  
                                  <div className="p-3 rounded-md bg-muted/50">
                                    <div className="flex items-center justify-between mb-1">
                                      <div className="flex items-center gap-2">
                                        <Music2 className="h-4 w-4 text-primary" />
                                        <span className="font-medium text-sm">Performance</span>
                                      </div>
                                      {asset.performanceRights && (
                                        <Badge variant={asset.performanceRights.totalRatio === 100 ? "default" : asset.performanceRights.totalRatio > 100 ? "destructive" : "secondary"}>
                                          {asset.performanceRights.totalRatio}%
                                        </Badge>
                                      )}
                                    </div>
                                    {asset.performanceRights ? (
                                      <div className="text-xs text-muted-foreground space-y-0.5">
                                        {asset.performanceRights.owners.slice(0, 3).map((owner, i) => (
                                          <div key={i}>{owner.name}: {owner.ratio}%</div>
                                        ))}
                                        {asset.performanceRights.owners.length > 3 && (
                                          <div>+{asset.performanceRights.owners.length - 3} more</div>
                                        )}
                                      </div>
                                    ) : (
                                      <p className="text-xs text-muted-foreground">No claims</p>
                                    )}
                                  </div>
                                  
                                  <div className="p-3 rounded-md bg-muted/50">
                                    <div className="flex items-center justify-between mb-1">
                                      <div className="flex items-center gap-2">
                                        <FileAudio className="h-4 w-4 text-primary" />
                                        <span className="font-medium text-sm">Sync</span>
                                      </div>
                                      {asset.syncRights && (
                                        <Badge variant={asset.syncRights.totalRatio === 100 ? "default" : asset.syncRights.totalRatio > 100 ? "destructive" : "secondary"}>
                                          {asset.syncRights.totalRatio}%
                                        </Badge>
                                      )}
                                    </div>
                                    {asset.syncRights ? (
                                      <div className="text-xs text-muted-foreground space-y-0.5">
                                        {asset.syncRights.owners.slice(0, 3).map((owner, i) => (
                                          <div key={i}>{owner.name}: {owner.ratio}%</div>
                                        ))}
                                        {asset.syncRights.owners.length > 3 && (
                                          <div>+{asset.syncRights.owners.length - 3} more</div>
                                        )}
                                      </div>
                                    ) : (
                                      <p className="text-xs text-muted-foreground">No claims</p>
                                    )}
                                  </div>
                                </div>
                              </TabsContent>
                              
                              <TabsContent value="performance" className="mt-2">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                  <div className="p-3 rounded-md bg-muted/50">
                                    <div className="flex items-center gap-2 mb-1">
                                      <MapPin className="h-4 w-4 text-primary" />
                                      <span className="font-medium text-sm">Domestic (US)</span>
                                    </div>
                                    <p className="text-xs text-muted-foreground">
                                      {territoryInfo?.domestic ? (
                                        <Badge variant="default" className="text-xs">Active</Badge>
                                      ) : (
                                        <Badge variant="secondary" className="text-xs">Not claimed</Badge>
                                      )}
                                    </p>
                                  </div>
                                  
                                  <div className="p-3 rounded-md bg-muted/50">
                                    <div className="flex items-center gap-2 mb-1">
                                      <Globe className="h-4 w-4 text-primary" />
                                      <span className="font-medium text-sm">International</span>
                                    </div>
                                    <p className="text-xs text-muted-foreground">
                                      {territoryInfo?.international ? (
                                        <Badge variant="default" className="text-xs">Active</Badge>
                                      ) : (
                                        <Badge variant="secondary" className="text-xs">Not claimed</Badge>
                                      )}
                                    </p>
                                    {territoryInfo?.label && (
                                      <p className="text-xs text-muted-foreground mt-1">
                                        Territories: {territoryInfo.label}
                                      </p>
                                    )}
                                  </div>
                                </div>
                              </TabsContent>
                            </Tabs>
                          </div>
                          
                          <div className="flex flex-col gap-2 lg:w-32">
                            {asset.inCatalog ? (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setLocation(`/song/${asset.compositionId}`)}
                                data-testid={`button-view-${asset.id}`}
                              >
                                View Details
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                onClick={() => importMutation.mutate(asset)}
                                disabled={importMutation.isPending}
                                data-testid={`button-import-${asset.id}`}
                              >
                                <Plus className="h-4 w-4 mr-1" />
                                Import
                              </Button>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
