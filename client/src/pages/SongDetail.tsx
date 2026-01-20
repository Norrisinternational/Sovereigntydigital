import OwnershipStatusPanel from "@/components/OwnershipStatusPanel";
import OwnershipTable from "@/components/OwnershipTable";
import StatusBadge from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, ExternalLink, Loader2, CheckCircle2, AlertCircle, Building2, User } from "lucide-react";
import { Link, useRoute } from "wouter";
import { useQuery } from "@tanstack/react-query";
import type { Composition, Claimer } from "@shared/schema";

interface MLCData {
  found: boolean;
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

export default function SongDetail() {
  const [, params] = useRoute("/song/:id");
  const songId = params?.id;

  const { data: composition, isLoading: compositionLoading } = useQuery<Composition>({
    queryKey: ['/api/compositions', songId],
    enabled: !!songId,
  });

  const { data: claimers = [], isLoading: claimersLoading } = useQuery<Claimer[]>({
    queryKey: ['/api/compositions', songId, 'claimers'],
    enabled: !!songId,
  });

  // Auto-fetch MLC data when viewing details
  const { data: mlcData, isLoading: mlcLoading, error: mlcError } = useQuery<MLCData>({
    queryKey: ['/api/compositions', songId, 'mlc'],
    enabled: !!songId,
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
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
              <h1 className="text-3xl font-bold">{composition.title}</h1>
              <p className="text-muted-foreground mt-1">
                Asset ID: {composition.ytAssetId}
              </p>
            </div>
            <Button 
              variant="outline" 
              data-testid="button-view-youtube"
              onClick={() => window.open(`https://www.youtube.com/watch?v=${composition.ytAssetId}`, '_blank')}
            >
              <ExternalLink className="w-4 h-4 mr-2" />
              View on YouTube
            </Button>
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

      <div className="space-y-2">
        <h2 className="text-2xl font-semibold">Ownership Status</h2>
        <OwnershipStatusPanel
          mechanicalRights={composition.mechanicalRights}
          performanceRights={composition.performanceRights}
          synchronizationRights={composition.synchronizationRights}
        />
      </div>

      {/* Rights Tabs */}
      <Tabs defaultValue="mechanicals" className="w-full" data-testid="tabs-rights">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="mechanicals" data-testid="tab-mechanicals">Mechanicals (MLC)</TabsTrigger>
          <TabsTrigger value="performance" data-testid="tab-performance">Performance</TabsTrigger>
          <TabsTrigger value="sync" data-testid="tab-sync">Sync</TabsTrigger>
        </TabsList>

        <TabsContent value="mechanicals" className="mt-4">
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
                  {/* MLC Match Info */}
                  <div className="flex items-center gap-2 text-ownership-complete">
                    <CheckCircle2 className="w-5 h-5" />
                    <span className="font-medium">Work found in MLC database</span>
                  </div>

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

                  {/* Publishers with Collection Shares */}
                  {mlcData.publishers && mlcData.publishers.length > 0 && (
                    <div>
                      <h4 className="text-sm font-semibold mb-2 flex items-center gap-2">
                        <Building2 className="w-4 h-4" />
                        Publishers (Collection Shares)
                      </h4>
                      <div className="border rounded-md">
                        <table className="w-full text-sm">
                          <thead className="bg-muted/50">
                            <tr>
                              <th className="text-left p-2 font-medium">Publisher</th>
                              <th className="text-right p-2 font-medium">Share %</th>
                            </tr>
                          </thead>
                          <tbody>
                            {mlcData.publishers.map((pub, idx) => (
                              <tr key={idx} className="border-t" data-testid={`row-publisher-${idx}`}>
                                <td className="p-2">{pub.name}</td>
                                <td className="p-2 text-right font-mono">
                                  {pub.share !== undefined ? `${pub.share}%` : 'N/A'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* MLC Writers */}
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

                  {/* Alternate Titles */}
                  {mlcData.alternateTitles && mlcData.alternateTitles.length > 0 && (
                    <div>
                      <h4 className="text-sm font-semibold mb-2">Alternate Titles</h4>
                      <div className="flex flex-wrap gap-2">
                        {mlcData.alternateTitles.map((title, idx) => (
                          <Badge key={idx} variant="outline" data-testid={`badge-alt-title-${idx}`}>
                            {title}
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
                  {mlcData?.searchedTitle && (
                    <p className="text-xs text-muted-foreground mt-2">
                      Searched: "{mlcData.searchedTitle}" 
                      {mlcData.searchedWriters && mlcData.searchedWriters.length > 0 && 
                        ` by ${mlcData.searchedWriters.join(', ')}`
                      }
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="performance" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Performance Rights</CardTitle>
              <CardDescription>
                BMI, ASCAP, and other PRO registration data
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 border rounded-md">
                  <h4 className="font-medium mb-2">BMI</h4>
                  <div className="text-sm text-muted-foreground">
                    Status: {composition.bmiStatus ? (
                      <Badge variant={composition.bmiStatus === 'verified' ? 'default' : 'secondary'}>
                        {composition.bmiStatus}
                      </Badge>
                    ) : (
                      <span>Not verified</span>
                    )}
                  </div>
                  {composition.bmiNotes && (
                    <p className="text-xs text-muted-foreground mt-2">{composition.bmiNotes}</p>
                  )}
                </div>
                <div className="p-4 border rounded-md">
                  <h4 className="font-medium mb-2">ASCAP</h4>
                  <div className="text-sm text-muted-foreground">
                    Status: {composition.ascapStatus ? (
                      <Badge variant={composition.ascapStatus === 'verified' ? 'default' : 'secondary'}>
                        {composition.ascapStatus}
                      </Badge>
                    ) : (
                      <span>Not verified</span>
                    )}
                  </div>
                  {composition.ascapNotes && (
                    <p className="text-xs text-muted-foreground mt-2">{composition.ascapNotes}</p>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="sync" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Synchronization Rights</CardTitle>
              <CardDescription>
                YouTube CMS and sync licensing information
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="text-sm text-muted-foreground">YouTube Asset ID</div>
                  <div className="font-mono text-sm">{composition.ytAssetId}</div>
                </div>
                <div>
                  <div className="text-sm text-muted-foreground">Sync Rights Claimed</div>
                  <div className={`font-semibold ${
                    composition.synchronizationRights === 100 
                      ? 'text-ownership-complete' 
                      : composition.synchronizationRights > 100
                        ? 'text-ownership-conflict'
                        : 'text-ownership-insufficient'
                  }`}>
                    {composition.synchronizationRights}%
                  </div>
                </div>
              </div>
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
