import MetricCard from "@/components/MetricCard";
import SongCard from "@/components/SongCard";
import OwnershipCharts from "@/components/OwnershipCharts";
import { Music2, AlertTriangle, TrendingUp, BarChart3 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useQuery, useMutation } from "@tanstack/react-query";
import type { Composition } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useLocation } from "wouter";

export default function Dashboard() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const { data: compositions = [], isLoading } = useQuery<Composition[]>({
    queryKey: ['/api/compositions'],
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

        <TabsContent value="charts" className="mt-4">
          <OwnershipCharts compositions={compositions} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
