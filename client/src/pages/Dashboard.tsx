import MetricCard from "@/components/MetricCard";
import SongCard from "@/components/SongCard";
import { Music2, AlertTriangle, DollarSign, TrendingUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useState } from "react";
import { Button } from "@/components/ui/button";

//todo: remove mock functionality
const mockSongs = [
  {
    id: "1",
    title: "BigXthaPlug - The Largest (Official Music Video)",
    ytAssetId: "A737550886833305",
    iswc: "T-323.932.770-5",
    writers: ["Allen Thomas Sylvester", "Anderson Tony Coles", "Brown Harold", "Dickerson Morris Dewayne", "Gaines Krishon O'Brien"],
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
    iswc: "T-456.789.012-3",
    writers: ["Unknown Artist"],
    mechanicalRights: 50,
    performanceRights: 75,
    synchronizationRights: 80,
    ownershipStatus: "insufficient" as const,
  },
];

export default function Dashboard() {
  const [selectedSong, setSelectedSong] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Dashboard</h1>
        <p className="text-muted-foreground mt-1">
          Overview of your royalty collection status
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard title="Total Songs" value={248} icon={Music2} description="+12 this month" />
        <MetricCard title="Active Claims" value={186} icon={TrendingUp} description="75% of catalog" />
        <MetricCard title="Conflicts" value={34} icon={AlertTriangle} description="Needs attention" />
        <MetricCard title="Est. Royalties" value="$124.5K" icon={DollarSign} description="+8.2% vs last month" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-semibold">Recent Songs</h2>
            <Button variant="outline" size="sm" data-testid="button-view-all">
              View All
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-4">
            {mockSongs.map((song) => (
              <SongCard
                key={song.id}
                {...song}
                onViewDetails={() => {
                  setSelectedSong(song.id);
                  console.log('View details for:', song.title);
                }}
              />
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <h2 className="text-2xl font-semibold">Quick Actions</h2>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Sync YouTube Data</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <p className="text-sm text-muted-foreground">
                Last sync: 2 hours ago
              </p>
              <Button className="w-full" data-testid="button-sync-youtube">
                Sync Now
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Conflict Resolution</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <p className="text-sm text-muted-foreground">
                34 conflicts need your attention
              </p>
              <Button variant="outline" className="w-full" data-testid="button-resolve-conflicts">
                Review Conflicts
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recent Activity</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="text-sm">
                <div className="font-medium">New claim detected</div>
                <div className="text-muted-foreground text-xs">2 hours ago</div>
              </div>
              <div className="text-sm">
                <div className="font-medium">Ownership resolved</div>
                <div className="text-muted-foreground text-xs">5 hours ago</div>
              </div>
              <div className="text-sm">
                <div className="font-medium">Sync completed</div>
                <div className="text-muted-foreground text-xs">1 day ago</div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
