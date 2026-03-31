import OwnershipStatusPanel from "@/components/OwnershipStatusPanel";
import OwnershipTable from "@/components/OwnershipTable";
import StatusBadge from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, ExternalLink, Loader2, CheckCircle2, AlertCircle, Building2, User, Globe, Music, RefreshCw, AlertTriangle } from "lucide-react";
import { Link, useRoute } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { Composition, Claimer } from "@shared/schema";

interface MLCData {
  found: boolean;
  registeredWithSD?: boolean;
  mlcSongCode?: string;
  title?: string;
  iswc?: string;
  artists?: string;
  writers?: string[];
  publishers?: { name: string; share?: number }[];
  alternateTitles?: string[];
  allMatches?: { mlcSongCode: string; title: string; iswc: string }[];
  message?: string;
  searchedTitle?: string;
  searchedWriters?: string[];
}

interface TerritoryOwnership {
  territory: string;
  owners: { name: string; ratio: number }[];
}

interface YouTubeOwnershipData {
  found: boolean;
  assetId?: string;
  title?: string;
  type?: string;
  ownership?: {
    general?: TerritoryOwnership[];
    synchronization?: TerritoryOwnership[];
    performance?: TerritoryOwnership[];
    mechanical?: TerritoryOwnership[];
  };
  allTerritories?: string[];
  allOwners?: string[];
  message?: string;
  invalidFormat?: boolean;
}

// Check if asset ID is a valid CMS Asset ID format (starts with 'A' followed by numbers)
const isValidCmsAssetId = (id: string | null | undefined): boolean => {
  if (!id) return false;
  // Sound recordings: A followed by digits (e.g. A974506051335250)
  // Composition shares: AA followed by alphanumeric (e.g. AABLEMHKVE3ABD6)
  return /^A[A-Z0-9]{5,}$/i.test(id);
};

const TERRITORY_NAMES: Record<string, string> = {
  'US': 'United States',
  'GB': 'United Kingdom',
  'IN': 'India',
  'BR': 'Brazil',
  'MX': 'Mexico',
  'ID': 'Indonesia',
  'PH': 'Philippines',
  'CA': 'Canada',
  'BD': 'Bangladesh',
  'FR': 'France',
  'ZA': 'South Africa',
  'PK': 'Pakistan',
  'KR': 'South Korea',
  'DE': 'Germany',
  'CO': 'Colombia',
  'AR': 'Argentina',
  'AU': 'Australia',
  'TR': 'Türkiye',
  'TH': 'Thailand',
  'KE': 'Kenya',
  'IT': 'Italy',
  'ES': 'Spain',
  'JP': 'Japan',
  'WW': 'Worldwide',
};

function TerritoryOwnershipTable({ 
  data, 
  owners,
  rightType 
}: { 
  data: TerritoryOwnership[];
  owners: string[];
  rightType: string;
}) {
  if (!data || data.length === 0) {
    return (
      <div className="text-center py-4 text-muted-foreground">
        No {rightType} ownership data available
      </div>
    );
  }

  return (
    <div className="border rounded-md overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-muted/50">
          <tr>
            <th className="text-left p-2 font-medium sticky left-0 bg-muted/50 min-w-[140px]">Territory</th>
            {owners.map((owner, idx) => (
              <th key={idx} className="text-center p-2 font-medium min-w-[100px] whitespace-nowrap">
                {owner.length > 15 ? `${owner.substring(0, 12)}...` : owner}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, idx) => (
            <tr key={row.territory} className={idx % 2 === 0 ? 'bg-background' : 'bg-muted/20'} data-testid={`row-territory-${row.territory}`}>
              <td className="p-2 sticky left-0 bg-inherit font-medium">
                <div className="flex items-center gap-2">
                  <span className="text-xs opacity-60">{row.territory}</span>
                  <span>{TERRITORY_NAMES[row.territory] || row.territory}</span>
                </div>
              </td>
              {owners.map((owner, ownerIdx) => {
                const ownerData = row.owners.find(o => o.name === owner);
                return (
                  <td key={ownerIdx} className="p-2 text-center font-mono text-sm">
                    {ownerData ? (
                      <span className={ownerData.ratio === 100 ? 'text-ownership-complete font-semibold' : ''}>
                        {ownerData.ratio}%
                      </span>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function SongDetail() {
  const [, params] = useRoute("/song/:id");
  const songId = params?.id;
  const { toast } = useToast();

  const { data: composition, isLoading: compositionLoading } = useQuery<Composition>({
    queryKey: ['/api/compositions', songId],
    enabled: !!songId,
  });

  const syncOwnershipMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest('POST', `/api/compositions/${songId}/sync-youtube-ownership`);
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/compositions', songId] });
      queryClient.invalidateQueries({ queryKey: ['/api/compositions', songId, 'claimers'] });
      queryClient.invalidateQueries({ queryKey: ['/api/compositions', songId, 'youtube-ownership'] });
      toast({
        title: "Ownership synced",
        description: data.message || `Synced ${data.claimers?.length || 0} claimers from YouTube CMS`,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Sync failed",
        description: error.message || "Could not sync ownership data from YouTube CMS",
        variant: "destructive",
      });
    },
  });

  const { data: claimers = [], isLoading: claimersLoading } = useQuery<Claimer[]>({
    queryKey: ['/api/compositions', songId, 'claimers'],
    enabled: !!songId,
  });

  const { data: mlcData, isLoading: mlcLoading, error: mlcError } = useQuery<MLCData>({
    queryKey: ['/api/compositions', songId, 'mlc'],
    enabled: !!songId,
    staleTime: 5 * 60 * 1000,
  });

  // Use direct asset ownership endpoint if we have a valid CMS asset ID
  const ytAssetId = composition?.ytAssetId;
  const hasValidAssetId = isValidCmsAssetId(ytAssetId);
  
  const { data: ytOwnership, isLoading: ytOwnershipLoading, error: ytOwnershipError } = useQuery<YouTubeOwnershipData>({
    queryKey: hasValidAssetId 
      ? [`/api/youtube/asset-ownership/${ytAssetId}`]
      : ['/api/compositions', songId, 'youtube-ownership'],
    enabled: !!composition && !!ytAssetId,
    staleTime: 5 * 60 * 1000,
  });

  const { data: globalOwnership, isLoading: globalOwnershipLoading } = useQuery({
    queryKey: ['/api/compositions', songId, 'youtube-global-ownership'],
    queryFn: async () => {
      const res = await fetch(`/api/compositions/${songId}/youtube-global-ownership`);
      if (!res.ok) throw new Error('Failed to fetch');
      return res.json();
    },
    enabled: !!songId && !!ytAssetId,
    staleTime: 5 * 60 * 1000,
  });

  if (compositionLoading || claimersLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-muted-foreground">Loading composition details...</div>
      </div>
    );
  }

  if (!composition) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-muted-foreground">Composition not found</div>
      </div>
    );
  }

  const formattedClaimers = claimers.map(c => ({
    name: c.name,
    mechanicalRights: c.mechanicalRights ?? undefined,
    performanceRights: c.performanceRights ?? undefined,
    synchronizationRights: c.synchronizationRights ?? undefined,
  }));

  const getOwnerList = (type: 'performance' | 'synchronization' | 'mechanical') => {
    if (!ytOwnership?.ownership?.[type]) return [];
    const owners = new Set<string>();
    ytOwnership.ownership[type]?.forEach(t => {
      t.owners.forEach(o => owners.add(o.name));
    });
    return Array.from(owners).sort();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/catalog">
          <Button variant="ghost" size="icon" data-testid="button-back">
            <ArrowLeft className="w-5 h-5" />
          </Button>
        </Link>
        <div className="flex-1">
          <div className="flex items-start justify-between gap-4">
            <div>
              {composition.title === composition.ytAssetId || (composition.ytAssetId && /^[A-Z0-9]{10,}$/i.test(composition.title)) ? (
                <>
                  <div className="flex items-center gap-2 mb-1">
                    <AlertTriangle className="w-4 h-4 text-yellow-500" />
                    <span className="text-sm text-yellow-600 dark:text-yellow-400">No metadata in CMS</span>
                  </div>
                  <h1 className="text-2xl font-bold font-mono text-muted-foreground">{composition.ytAssetId}</h1>
                </>
              ) : (
                <h1 className="text-3xl font-bold">{composition.title}</h1>
              )}
              <p className="text-muted-foreground mt-1">
                Asset ID: {composition.ytAssetId}
              </p>
            </div>
            <div className="flex gap-2">
              {hasValidAssetId && (
                <Button 
                  variant="default"
                  data-testid="button-sync-youtube"
                  onClick={() => syncOwnershipMutation.mutate()}
                  disabled={syncOwnershipMutation.isPending}
                >
                  {syncOwnershipMutation.isPending ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4 mr-2" />
                  )}
                  Sync from CMS
                </Button>
              )}
              <Button 
                variant="outline" 
                data-testid="button-view-youtube"
                onClick={() => window.open(`https://studio.youtube.com/asset/${composition.ytAssetId}`, '_blank')}
              >
                <ExternalLink className="w-4 h-4 mr-2" />
                View in CMS
              </Button>
            </div>
          </div>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Composition Details</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <div className="text-sm text-muted-foreground">Asset Type</div>
            <div className="font-medium">Composition</div>
          </div>
          <div>
            <div className="text-sm text-muted-foreground">Created On</div>
            <div className="font-medium">
              {new Date(composition.createdAt).toLocaleDateString('en-US', { 
                year: 'numeric', 
                month: 'short', 
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit'
              })}
            </div>
          </div>
          {composition.iswc && (
            <div>
              <div className="text-sm text-muted-foreground">ISWC</div>
              <div className="font-mono text-sm">{composition.iswc}</div>
            </div>
          )}
          {composition.hfaCode && (
            <div>
              <div className="text-sm text-muted-foreground">HFA Code</div>
              <div className="font-mono text-sm">{composition.hfaCode}</div>
            </div>
          )}
        </CardContent>
      </Card>

      {composition.writers && composition.writers.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Writers</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
              {composition.writers.map((writer, index) => (
                <div key={index} className="text-sm">{writer}</div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {hasValidAssetId &&
        composition.mechanicalRights === 0 &&
        composition.performanceRights === 0 &&
        composition.synchronizationRights === 0 && (
        <Card className="border-orange-500/40 bg-orange-500/5">
          <CardContent className="flex items-start gap-4 pt-4">
            <AlertTriangle className="w-5 h-5 text-orange-500 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="font-medium text-sm">No ownership data recorded</p>
              <p className="text-xs text-muted-foreground mt-1">
                This composition has a valid YouTube CMS asset ID but shows 0% for all rights types. 
                Sync from CMS to pull the current ownership claims.
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => syncOwnershipMutation.mutate()}
              disabled={syncOwnershipMutation.isPending}
              data-testid="button-sync-banner"
            >
              {syncOwnershipMutation.isPending ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4 mr-2" />
              )}
              Sync Now
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="space-y-2">
        <h2 className="text-2xl font-semibold">Ownership Status</h2>
        <OwnershipStatusPanel
          mechanicalRights={composition.mechanicalRights}
          performanceRights={composition.performanceRights}
          synchronizationRights={composition.synchronizationRights}
        />
      </div>

      <Tabs defaultValue="mechanicals" className="w-full" data-testid="tabs-rights">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="mechanicals" data-testid="tab-mechanicals">Mechanicals</TabsTrigger>
          <TabsTrigger value="performance" data-testid="tab-performance">Performance</TabsTrigger>
          <TabsTrigger value="sync" data-testid="tab-sync">Sync</TabsTrigger>
          <TabsTrigger value="all-rights" data-testid="tab-all-rights">All Rights Holders</TabsTrigger>
        </TabsList>

        <TabsContent value="mechanicals" className="mt-4 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="w-5 h-5" />
                MLC Registry Data
              </CardTitle>
              <CardDescription>
                Mechanical licensing information from The MLC database
              </CardDescription>
            </CardHeader>
            <CardContent>
              {mlcLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin mr-2" />
                  <span className="text-muted-foreground">Fetching MLC data...</span>
                </div>
              ) : mlcError ? (
                <div className="flex items-center gap-2 text-destructive py-4">
                  <AlertCircle className="w-5 h-5" />
                  <span>Failed to load MLC data. Please try again later.</span>
                </div>
              ) : mlcData?.found ? (
                <div className="space-y-6">
                  {mlcData.registeredWithSD ? (
                    <div className="flex items-center gap-2 text-ownership-complete">
                      <CheckCircle2 className="w-5 h-5" />
                      <span className="font-medium">Work found in MLC — Sovereignty Digital is a registered publisher</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-amber-500">
                      <AlertCircle className="w-5 h-5" />
                      <span className="font-medium">Work found in MLC — Sovereignty Digital is not listed as a publisher</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <div className="text-sm text-muted-foreground">MLC Song Code</div>
                      <div className="font-mono text-sm" data-testid="text-mlc-song-code">
                        {mlcData.mlcSongCode || 'N/A'}
                      </div>
                    </div>
                    <div>
                      <div className="text-sm text-muted-foreground">ISWC</div>
                      <div className="font-mono text-sm" data-testid="text-mlc-iswc">
                        {mlcData.iswc || 'N/A'}
                      </div>
                    </div>
                    <div>
                      <div className="text-sm text-muted-foreground">MLC Title</div>
                      <div className="font-medium" data-testid="text-mlc-title">
                        {mlcData.title || 'N/A'}
                      </div>
                    </div>
                    {mlcData.artists && (
                      <div>
                        <div className="text-sm text-muted-foreground">Artists</div>
                        <div className="text-sm">{mlcData.artists}</div>
                      </div>
                    )}
                  </div>

                  {mlcData.publishers && mlcData.publishers.length > 0 && (
                    <div>
                      <h4 className="text-sm font-semibold mb-2 flex items-center gap-2">
                        <Building2 className="w-4 h-4" />
                        All Publishers on Record (MLC)
                      </h4>
                      <div className="border rounded-md">
                        <table className="w-full text-sm">
                          <thead className="bg-muted/50">
                            <tr>
                              <th className="text-left p-2 font-medium">Publisher</th>
                              <th className="text-right p-2 font-medium">Share %</th>
                              <th className="text-right p-2 font-medium">SD?</th>
                            </tr>
                          </thead>
                          <tbody>
                            {mlcData.publishers.map((pub, idx) => {
                              const isSD = pub.name?.toLowerCase().includes('sovereignty');
                              return (
                                <tr key={idx} className={`border-t ${isSD ? 'bg-green-50 dark:bg-green-950' : ''}`} data-testid={`row-publisher-${idx}`}>
                                  <td className="p-2">
                                    <span className="flex items-center gap-2">
                                      {isSD && <CheckCircle2 className="w-3 h-3 text-ownership-complete shrink-0" />}
                                      {pub.name}
                                    </span>
                                  </td>
                                  <td className="p-2 text-right font-mono">
                                    {pub.share !== undefined ? `${pub.share}%` : 'N/A'}
                                  </td>
                                  <td className="p-2 text-right">
                                    {isSD ? <Badge variant="default" className="text-xs">SD</Badge> : null}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {mlcData.writers && mlcData.writers.length > 0 && (
                    <div>
                      <h4 className="text-sm font-semibold mb-2 flex items-center gap-2">
                        <User className="w-4 h-4" />
                        Writers (from MLC)
                      </h4>
                      <div className="flex flex-wrap gap-2">
                        {mlcData.writers.map((writer, idx) => (
                          <Badge key={idx} variant="secondary" data-testid={`badge-mlc-writer-${idx}`}>
                            {writer}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-4 text-center">
                  <AlertCircle className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                  <p className="text-muted-foreground">
                    {mlcData?.message || 'No matching work found in MLC database'}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {ytOwnership?.found && ytOwnership?.ownership?.mechanical && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Globe className="w-5 h-5" />
                  YouTube CMS Mechanical Rights by Territory
                </CardTitle>
                <CardDescription>
                  Ownership claims registered in YouTube Content ID
                </CardDescription>
              </CardHeader>
              <CardContent>
                <TerritoryOwnershipTable 
                  data={ytOwnership.ownership.mechanical} 
                  owners={getOwnerList('mechanical')}
                  rightType="mechanical"
                />
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="performance" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Globe className="w-5 h-5" />
                Performance Rights by Territory
              </CardTitle>
              <CardDescription>
                Global performance registrations from YouTube CMS (PROs like BMI, ASCAP, AMRA, etc.)
              </CardDescription>
            </CardHeader>
            <CardContent>
              {ytOwnershipLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin mr-2" />
                  <span className="text-muted-foreground">Fetching YouTube CMS ownership data...</span>
                </div>
              ) : ytOwnershipError ? (
                <div className="flex items-center gap-2 text-destructive py-4">
                  <AlertCircle className="w-5 h-5" />
                  <span>Failed to load ownership data. Check YouTube authorization in Settings.</span>
                </div>
              ) : ytOwnership?.found && ytOwnership?.ownership?.performance ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-ownership-complete">
                    <CheckCircle2 className="w-5 h-5" />
                    <span className="font-medium">
                      {ytOwnership.ownership.performance.length} territories with performance claims
                    </span>
                  </div>
                  <TerritoryOwnershipTable 
                    data={ytOwnership.ownership.performance} 
                    owners={getOwnerList('performance')}
                    rightType="performance"
                  />
                </div>
              ) : (
                <div className="py-8 text-center">
                  <Music className="w-12 h-12 mx-auto mb-4 text-muted-foreground opacity-50" />
                  <p className="text-muted-foreground">
                    {ytOwnership?.message || 'No performance ownership data available'}
                  </p>
                  {ytOwnership?.invalidFormat ? (
                    <p className="text-xs text-muted-foreground mt-2">
                      This song was synced using a video ID. Import it from YouTube CMS Search to get proper ownership data.
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground mt-2">
                      Connect to YouTube in Settings to view global performance registrations
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="sync" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Globe className="w-5 h-5" />
                Synchronization Rights by Territory
              </CardTitle>
              <CardDescription>
                Sync licensing ownership from YouTube CMS
              </CardDescription>
            </CardHeader>
            <CardContent>
              {ytOwnershipLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin mr-2" />
                  <span className="text-muted-foreground">Fetching YouTube CMS ownership data...</span>
                </div>
              ) : ytOwnershipError ? (
                <div className="flex items-center gap-2 text-destructive py-4">
                  <AlertCircle className="w-5 h-5" />
                  <span>Failed to load ownership data. Check YouTube authorization in Settings.</span>
                </div>
              ) : ytOwnership?.found && ytOwnership?.ownership?.synchronization ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-ownership-complete">
                    <CheckCircle2 className="w-5 h-5" />
                    <span className="font-medium">
                      {ytOwnership.ownership.synchronization.length} territories with sync claims
                    </span>
                  </div>
                  <TerritoryOwnershipTable 
                    data={ytOwnership.ownership.synchronization} 
                    owners={getOwnerList('synchronization')}
                    rightType="synchronization"
                  />
                </div>
              ) : (
                <div className="py-8 text-center">
                  <Music className="w-12 h-12 mx-auto mb-4 text-muted-foreground opacity-50" />
                  <p className="text-muted-foreground">
                    {ytOwnership?.message || 'No synchronization ownership data available'}
                  </p>
                  {ytOwnership?.invalidFormat ? (
                    <p className="text-xs text-muted-foreground mt-2">
                      This song was synced using a video ID. Import it from YouTube CMS Search to get proper ownership data.
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground mt-2">
                      Connect to YouTube in Settings to view sync ownership by territory
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="all-rights" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Globe className="w-5 h-5" />
                All Rights Holders — YouTube CMS Global View
              </CardTitle>
              <CardDescription>
                All claimants across mechanical, performance, and sync rights including competing claims
              </CardDescription>
            </CardHeader>
            <CardContent>
              {globalOwnershipLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin mr-2" />
                  <span className="text-muted-foreground">Fetching global ownership data...</span>
                </div>
              ) : !globalOwnership?.found ? (
                <div className="py-8 text-center">
                  <Music className="w-12 h-12 mx-auto mb-4 text-muted-foreground opacity-50" />
                  <p className="text-muted-foreground">
                    {globalOwnership?.message || 'No global ownership data available'}
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  {globalOwnership.usesGeneralRights && (
                    <div className="flex items-center gap-2 text-muted-foreground bg-muted/50 p-3 rounded-md text-sm">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>This is a sound recording asset — YouTube stores ownership as general rights covering mechanical, performance, and sync equally.</span>
                    </div>
                  )}

                  {globalOwnership.hasConflicts && (
                    <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950 p-3 rounded-md">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span className="text-sm font-medium">Ownership conflicts detected on this asset</span>
                    </div>
                  )}

                  {globalOwnership.claimants?.length > 0 && (
                    <div>
                      <h4 className="text-sm font-semibold mb-2 flex items-center gap-2">
                        <Building2 className="w-4 h-4" />
                        All Claimants
                      </h4>
                      <div className="border rounded-md overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead className="bg-muted/50">
                            <tr>
                              <th className="text-left p-2 font-medium">Rights Holder</th>
                              <th className="text-center p-2 font-medium">Mechanical</th>
                              <th className="text-center p-2 font-medium">Performance</th>
                              <th className="text-center p-2 font-medium">Sync</th>
                              <th className="text-left p-2 font-medium">Territories</th>
                              <th className="text-center p-2 font-medium">Source</th>
                            </tr>
                          </thead>
                          <tbody>
                            {globalOwnership.claimants.map((c: any, idx: number) => {
                              const isSD = c.name?.toLowerCase().includes('sovereignty');
                              return (
                                <tr
                                  key={idx}
                                  className={`border-t ${isSD ? 'bg-green-50 dark:bg-green-950/40' : ''}`}
                                  data-testid={`row-global-claimant-${idx}`}
                                >
                                  <td className="p-2 font-medium">
                                    <span className="flex items-center gap-2">
                                      {isSD && <CheckCircle2 className="w-3 h-3 text-green-600 dark:text-green-400 shrink-0" />}
                                      {c.name}
                                    </span>
                                  </td>
                                  <td className="p-2 text-center font-mono">
                                    {c.mechanical !== undefined ? `${c.mechanical}%` : <span className="text-muted-foreground">—</span>}
                                  </td>
                                  <td className="p-2 text-center font-mono">
                                    {c.performance !== undefined ? `${c.performance}%` : <span className="text-muted-foreground">—</span>}
                                  </td>
                                  <td className="p-2 text-center font-mono">
                                    {c.synchronization !== undefined ? `${c.synchronization}%` : <span className="text-muted-foreground">—</span>}
                                  </td>
                                  <td className="p-2 text-xs text-muted-foreground max-w-[200px]">
                                    {c.territories.length > 5
                                      ? `${c.territories.slice(0, 5).join(', ')} +${c.territories.length - 5} more`
                                      : c.territories.join(', ') || '—'}
                                  </td>
                                  <td className="p-2 text-center">
                                    <Badge
                                      variant={c.source === 'conflict' ? 'destructive' : c.source === 'both' ? 'outline' : 'secondary'}
                                      className="text-xs"
                                    >
                                      {c.source === 'conflict' ? 'Conflict' : c.source === 'both' ? 'Both' : 'Effective'}
                                    </Badge>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {globalOwnership.societies?.length > 0 && (
                    <div>
                      <h4 className="text-sm font-semibold mb-2">Registered Societies</h4>
                      <div className="flex flex-wrap gap-2">
                        {globalOwnership.societies.map((s: any, idx: number) => (
                          <Badge key={idx} variant="outline" className="text-xs">
                            {typeof s === 'string' ? s : s.name || JSON.stringify(s)}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {formattedClaimers.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-2xl font-semibold">Ownership Breakdown</h2>
          <OwnershipTable claimers={formattedClaimers} />
        </div>
      )}
    </div>
  );
}
