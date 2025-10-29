import SongCard from "@/components/SongCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertTriangle } from "lucide-react";

//todo: remove mock functionality
const conflictingSongs = [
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

const insufficientSongs = [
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
    id: "5",
    title: "Raud - Bippin In Red (Official Music Video)",
    ytAssetId: "b90tAeJPcOM",
    writers: ["Raud"],
    mechanicalRights: 75,
    performanceRights: 80,
    synchronizationRights: 70,
    ownershipStatus: "insufficient" as const,
  },
];

export default function Conflicts() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Ownership Conflicts</h1>
        <p className="text-muted-foreground mt-1">
          Songs requiring attention for ownership resolution
        </p>
      </div>

      <Card className="border-ownership-conflict">
        <CardHeader>
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-ownership-conflict" />
            <CardTitle className="text-ownership-conflict">Conflicting Ownership</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-4">
            These songs have ownership claims exceeding 100%. Revenue may be frozen until resolved.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {conflictingSongs.map((song) => (
              <SongCard
                key={song.id}
                {...song}
                onViewDetails={() => console.log('View details for:', song.title)}
              />
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="border-ownership-insufficient">
        <CardHeader>
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-ownership-insufficient" />
            <CardTitle className="text-ownership-insufficient">Insufficient Ownership</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-4">
            These songs have ownership below 100%. Unclaimed shares go to local PROs as residuals.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {insufficientSongs.map((song) => (
              <SongCard
                key={song.id}
                {...song}
                onViewDetails={() => console.log('View details for:', song.title)}
              />
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
