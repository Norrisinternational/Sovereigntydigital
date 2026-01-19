import MetricCard from "@/components/MetricCard";
import SongCard from "@/components/SongCard";
import OwnershipCharts from "@/components/OwnershipCharts";
import { Music2, AlertTriangle, TrendingUp, BarChart3, Youtube, Building2, FileCheck, Database } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useQuery, useMutation } from "@tanstack/react-query";
import type { Composition } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useLocation } from "wouter";

interface PlatformStats {
  total: number;
  youtube: number;
  bmi: { verified: number; conflict: number; notFound: number; pending: number; };
  ascap: { verified: number; conflict: number; notFound: number; pending: number; };
  songview: { verified: number; conflict: number; notFound: number; pending: number; };
  mlc: { verified: number; conflict: number; notFound: number; pending: number; };
  ownership: { complete: number; insufficient: number; conflict: number; };
}

export default function Dashboard() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const { data: compositions = [], isLoading } = useQuery<Composition[]>({
    queryKey: ['/api/compositions'],
  });

  const { data: platformStats } = useQuery<PlatformStats>({
    queryKey: ['/api/stats/platforms'],
  });

  const syncMutation = useMutation({
    mutationFn: async () => {
      // Use enhanced sync that properly handles CMS assets
      const res = await apiRequest('POST', '/api/youtube/sync-enhanced');
      return res.json();
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['/api/compositions'] });
      const count = data.synced || data.created || 0;
      toast({
        title: "Sync Complete",
        description: `Synced ${count} compositions from YouTube CMS`,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Sync Failed",
        description: error?.message || "Could not sync YouTube data. Please try again.",
        variant: "destructive",
      });
    },
  });

  const recentSongs = compositions.slice(0, 3);
  const conflicts = compositions.filter(c => c.ownershipStatus === 'conflict').length;
  const totalSongs = compositions.length;
  const complete = compositions.filter(c => c.ownershipStatus === 'complete').length;
  const insufficient = compositions.filter(c => c.ownershipStatus === 'insufficient').length;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-muted-foreground">Loading dashboard...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Dashboard</h1>
        <p className="text-muted-foreground mt-1">
          Overview of your royalty collection status
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard title="Total Songs" value={totalSongs} icon={Music2} description="In your catalog" />
        <MetricCard title="Complete" value={complete} icon={TrendingUp} description={`${totalSongs > 0 ? Math.round((complete / totalSongs) * 100) : 0}% fully claimed`} />
        <MetricCard title="Conflicts" value={conflicts} icon={AlertTriangle} description={conflicts > 0 ? "Over-claimed" : "All clear"} />
        <MetricCard title="Insufficient" value={insufficient} icon={BarChart3} description={insufficient > 0 ? "Under-claimed" : "All clear"} />
      </div>

      <Tabs defaultValue="overview" className="w-full">
        <TabsList>
          <TabsTrigger value="overview" data-testid="tab-overview">Overview</TabsTrigger>
          <TabsTrigger value="platforms" data-testid="tab-platforms">Platforms</TabsTrigger>
          <TabsTrigger value="charts" data-testid="tab-charts">Charts & Analytics</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold">Recent Songs</h2>
                <Button 
                  variant="outline" 
                  size="sm" 
                  data-testid="button-view-all"
                  onClick={() => setLocation('/catalog')}
                >
                  View All
                </Button>
              </div>
              {recentSongs.length === 0 ? (
                <Card>
                  <CardContent className="pt-6 text-center text-muted-foreground">
                    No songs yet. Click "Sync Now" to import from YouTube.
                  </CardContent>
                </Card>
              ) : (
                <div className="grid grid-cols-1 gap-4">
                  {recentSongs.map((song) => (
                    <SongCard
                      key={song.id}
                      compositionId={song.id}
                      title={song.title}
                      ytAssetId={song.ytAssetId}
                      iswc={song.iswc || undefined}
                      writers={song.writers || []}
                      mechanicalRights={song.mechanicalRights}
                      performanceRights={song.performanceRights}
                      synchronizationRights={song.synchronizationRights}
                      ownershipStatus={song.ownershipStatus as any}
                      bmiStatus={song.bmiStatus || undefined}
                      mlcStatus={song.mlcStatus || undefined}
                      onViewDetails={() => setLocation(`/song/${song.id}`)}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-4">
              <h2 className="text-xl font-semibold">Quick Actions</h2>
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Sync YouTube Data</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <p className="text-sm text-muted-foreground">
                    Import your videos from YouTube
                  </p>
                  <Button 
                    className="w-full" 
                    data-testid="button-sync-youtube"
                    onClick={() => syncMutation.mutate()}
                    disabled={syncMutation.isPending}
                  >
                    {syncMutation.isPending ? 'Syncing...' : 'Sync Now'}
                  </Button>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Conflict Resolution</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <p className="text-sm text-muted-foreground">
                    {conflicts} conflict{conflicts !== 1 ? 's' : ''} {conflicts > 0 ? 'need' : 'needs'} your attention
                  </p>
                  <Button 
                    variant="outline" 
                    className="w-full" 
                    data-testid="button-resolve-conflicts"
                    onClick={() => setLocation('/conflicts')}
                  >
                    Review Conflicts
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="platforms" className="mt-4">
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">YouTube CMS</CardTitle>
                  <Youtube className="h-4 w-4 text-red-500" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{platformStats?.youtube || 0}</div>
                  <p className="text-xs text-muted-foreground">Assets synced</p>
                </CardContent>
              </Card>
              
              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">BMI</CardTitle>
                  <Building2 className="h-4 w-4 text-blue-500" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{platformStats?.bmi?.verified || 0}</div>
                  <p className="text-xs text-muted-foreground">Verified works</p>
                  <div className="mt-2">
                    <Progress value={platformStats?.total ? ((platformStats?.bmi?.verified || 0) / platformStats.total) * 100 : 0} className="h-2" />
                  </div>
                </CardContent>
              </Card>
              
              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">ASCAP</CardTitle>
                  <FileCheck className="h-4 w-4 text-green-500" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{platformStats?.ascap?.verified || 0}</div>
                  <p className="text-xs text-muted-foreground">Verified works</p>
                  <div className="mt-2">
                    <Progress value={platformStats?.total ? ((platformStats?.ascap?.verified || 0) / platformStats.total) * 100 : 0} className="h-2" />
                  </div>
                </CardContent>
              </Card>
              
              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">MLC</CardTitle>
                  <Database className="h-4 w-4 text-purple-500" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{platformStats?.mlc?.verified || 0}</div>
                  <p className="text-xs text-muted-foreground">Verified works</p>
                  <div className="mt-2">
                    <Progress value={platformStats?.total ? ((platformStats?.mlc?.verified || 0) / platformStats.total) * 100 : 0} className="h-2" />
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>Platform Collection Status</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Youtube className="h-4 w-4 text-red-500" />
                        <span className="text-sm font-medium">YouTube CMS</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="secondary">{platformStats?.youtube || 0} assets</Badge>
                      </div>
                    </div>
                    
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Building2 className="h-4 w-4 text-blue-500" />
                        <span className="text-sm font-medium">BMI</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="default" className="bg-green-500">{platformStats?.bmi?.verified || 0}</Badge>
                        {(platformStats?.bmi?.conflict || 0) > 0 && (
                          <Badge variant="destructive">{platformStats?.bmi?.conflict} conflicts</Badge>
                        )}
                        <Badge variant="outline">{platformStats?.bmi?.pending || 0} pending</Badge>
                      </div>
                    </div>
                    
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <FileCheck className="h-4 w-4 text-green-500" />
                        <span className="text-sm font-medium">ASCAP</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="default" className="bg-green-500">{platformStats?.ascap?.verified || 0}</Badge>
                        {(platformStats?.ascap?.conflict || 0) > 0 && (
                          <Badge variant="destructive">{platformStats?.ascap?.conflict} conflicts</Badge>
                        )}
                        <Badge variant="outline">{platformStats?.ascap?.pending || 0} pending</Badge>
                      </div>
                    </div>
                    
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Building2 className="h-4 w-4 text-orange-500" />
                        <span className="text-sm font-medium">Songview</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="default" className="bg-green-500">{platformStats?.songview?.verified || 0}</Badge>
                        {(platformStats?.songview?.conflict || 0) > 0 && (
                          <Badge variant="destructive">{platformStats?.songview?.conflict} conflicts</Badge>
                        )}
                        <Badge variant="outline">{platformStats?.songview?.pending || 0} pending</Badge>
                      </div>
                    </div>
                    
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Database className="h-4 w-4 text-purple-500" />
                        <span className="text-sm font-medium">MLC</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="default" className="bg-green-500">{platformStats?.mlc?.verified || 0}</Badge>
                        {(platformStats?.mlc?.conflict || 0) > 0 && (
                          <Badge variant="destructive">{platformStats?.mlc?.conflict} conflicts</Badge>
                        )}
                        <Badge variant="outline">{platformStats?.mlc?.pending || 0} pending</Badge>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Import Data</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-sm text-muted-foreground">
                    Upload CSV exports from BMI, ASCAP, Songview, or MLC to match against your catalog and update verification status.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" size="sm" onClick={() => setLocation('/settings')} data-testid="button-import-bmi">
                      <Building2 className="h-4 w-4 mr-2" />
                      Import BMI
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setLocation('/settings')} data-testid="button-import-ascap">
                      <FileCheck className="h-4 w-4 mr-2" />
                      Import ASCAP
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setLocation('/settings')} data-testid="button-import-songview">
                      <Building2 className="h-4 w-4 mr-2" />
                      Import Songview
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setLocation('/settings')} data-testid="button-import-mlc">
                      <Database className="h-4 w-4 mr-2" />
                      Import MLC
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="charts" className="mt-4">
          <OwnershipCharts compositions={compositions} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
