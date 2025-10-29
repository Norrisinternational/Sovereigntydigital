import OwnershipStatusPanel from "@/components/OwnershipStatusPanel";
import OwnershipTable from "@/components/OwnershipTable";
import StatusBadge from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { Link } from "wouter";

//todo: remove mock functionality
const mockSongData = {
  title: "BigXthaPlug - The Largest (Official Music Video)",
  ytAssetId: "A737550886833305",
  assetType: "Composition",
  createdOn: "Aug 06 2024, 13:39",
  iswc: "T-323.932.770-5",
  hfaCode: "TB57V4",
  writers: [
    "Allen Thomas Sylvester",
    "Anderson Tony Coles",
    "Brown Harold",
    "Dickerson Morris Dewayne",
    "Gaines Krishon O'Brien",
    "Harrison Rodarrion Rahem",
    "Jordan Leroy",
    "Landum Xavier",
    "Miller Charles",
    "Oskar Lee",
    "Scott Howard E",
  ],
  mechanicalRights: 62.5,
  performanceRights: 107.14,
  synchronizationRights: 100,
  claimers: [
    { name: "ASCAP", performanceRights: 7.14 },
    { name: "BMG Rights Management (US), LLC", performanceRights: 50, synchronizationRights: 50 },
    { name: "BMI - Broadcast Music Inc.", performanceRights: 12.5 },
    { name: "Kobalt Music Publishing", mechanicalRights: 25 },
    { name: "Kobalt Music Publishing - APG Works", synchronizationRights: 12.5 },
    { name: "Sony Music Publishing", mechanicalRights: 37.5, performanceRights: 37.5, synchronizationRights: 37.5 },
  ],
  claimId: "1RymXnM9G1Y",
  claimCreation: "25 SEP 2024 18:31",
  claimStatus: "Active",
};

export default function SongDetail() {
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
              <h1 className="text-3xl font-bold">{mockSongData.title}</h1>
              <p className="text-muted-foreground mt-1">
                Asset ID: {mockSongData.ytAssetId}
              </p>
            </div>
            <Button variant="outline" data-testid="button-view-youtube">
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
            <div className="font-medium">{mockSongData.assetType}</div>
          </div>
          <div>
            <div className="text-sm text-muted-foreground">Created On</div>
            <div className="font-medium">{mockSongData.createdOn}</div>
          </div>
          <div>
            <div className="text-sm text-muted-foreground">ISWC</div>
            <div className="font-mono text-sm">{mockSongData.iswc}</div>
          </div>
          <div>
            <div className="text-sm text-muted-foreground">HFA Code</div>
            <div className="font-mono text-sm">{mockSongData.hfaCode}</div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Writers</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {mockSongData.writers.map((writer, index) => (
              <div key={index} className="text-sm">{writer}</div>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="space-y-2">
        <h2 className="text-2xl font-semibold">Ownership Status</h2>
        <OwnershipStatusPanel
          mechanicalRights={mockSongData.mechanicalRights}
          performanceRights={mockSongData.performanceRights}
          synchronizationRights={mockSongData.synchronizationRights}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Related Claims</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 p-4 bg-muted/50 rounded-md">
            <div>
              <div className="text-sm text-muted-foreground">Claim ID</div>
              <div className="font-mono text-sm">{mockSongData.claimId}</div>
            </div>
            <div>
              <div className="text-sm text-muted-foreground">Creation</div>
              <div className="text-sm">{mockSongData.claimCreation}</div>
            </div>
            <div>
              <div className="text-sm text-muted-foreground">Status</div>
              <StatusBadge status="active" />
            </div>
            <div>
              <div className="text-sm text-muted-foreground">Type</div>
              <div className="text-sm">Audio and Video</div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-2">
        <h2 className="text-2xl font-semibold">Ownership Breakdown</h2>
        <OwnershipTable claimers={mockSongData.claimers} />
      </div>
    </div>
  );
}
