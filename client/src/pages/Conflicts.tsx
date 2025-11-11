import SongCard from "@/components/SongCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertTriangle } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import type { Composition } from "@shared/schema";
import { useLocation } from "wouter";

export default function Conflicts() {
  const [, setLocation] = useLocation();

  const { data: compositions = [], isLoading } = useQuery<Composition[]>({
    queryKey: ['/api/compositions'],
  });

  const conflictingSongs = compositions.filter(c => c.ownershipStatus === 'conflict');
  const insufficientSongs = compositions.filter(c => c.ownershipStatus === 'insufficient');

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-muted-foreground">Loading conflicts...</div>
      </div>
    );
  }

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
          {conflictingSongs.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No conflicting ownership found
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {conflictingSongs.map((song) => (
                <SongCard
                  key={song.id}
                  title={song.title}
                  ytAssetId={song.ytAssetId}
                  iswc={song.iswc || undefined}
                  writers={song.writers || []}
                  mechanicalRights={song.mechanicalRights}
                  performanceRights={song.performanceRights}
                  synchronizationRights={song.synchronizationRights}
                  ownershipStatus={song.ownershipStatus as any}
                  onViewDetails={() => setLocation(`/song/${song.id}`)}
                />
              ))}
            </div>
          )}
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
          {insufficientSongs.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No insufficient ownership found
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {insufficientSongs.map((song) => (
                <SongCard
                  key={song.id}
                  title={song.title}
                  ytAssetId={song.ytAssetId}
                  iswc={song.iswc || undefined}
                  writers={song.writers || []}
                  mechanicalRights={song.mechanicalRights}
                  performanceRights={song.performanceRights}
                  synchronizationRights={song.synchronizationRights}
                  ownershipStatus={song.ownershipStatus as any}
                  onViewDetails={() => setLocation(`/song/${song.id}`)}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
