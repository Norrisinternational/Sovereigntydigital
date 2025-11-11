import OwnershipStatusPanel from "@/components/OwnershipStatusPanel";
import OwnershipTable from "@/components/OwnershipTable";
import StatusBadge from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { Link, useRoute } from "wouter";
import { useQuery } from "@tanstack/react-query";
import type { Composition, Claimer } from "@shared/schema";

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

      {formattedClaimers.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-2xl font-semibold">Ownership Breakdown</h2>
          <OwnershipTable claimers={formattedClaimers} />
        </div>
      )}
    </div>
  );
}
