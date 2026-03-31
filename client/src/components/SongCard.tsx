import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import StatusBadge from "./StatusBadge";
import VerificationDialog, { getVerificationBadge } from "./VerificationDialog";
import { Eye, MoreVertical, Shield, AlertTriangle } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

const hasUnknownTitle = (title: string, ytAssetId: string) =>
  title === ytAssetId || /^[A-Z0-9]{10,}$/i.test(title);

interface ClaimerInfo {
  name: string;
  mechanicalShare: number;
  performanceShare: number;
  synchronizationShare: number;
}

interface SongCardProps {
  compositionId: string;
  title: string;
  ytAssetId: string;
  iswc?: string;
  writers: string[];
  publishers?: ClaimerInfo[];
  mechanicalRights: number;
  performanceRights: number;
  synchronizationRights: number;
  ownershipStatus: "conflict" | "insufficient" | "complete";
  bmiStatus?: string;
  bmiNotes?: string;
  mlcStatus?: string;
  mlcNotes?: string;
  onViewDetails?: () => void;
}

export default function SongCard({
  compositionId,
  title,
  ytAssetId,
  iswc,
  writers,
  publishers,
  mechanicalRights,
  performanceRights,
  synchronizationRights,
  ownershipStatus,
  bmiStatus,
  bmiNotes,
  mlcStatus,
  mlcNotes,
  onViewDetails,
}: SongCardProps) {
  const [showAllWriters, setShowAllWriters] = useState(false);
  const [verifyDialogOpen, setVerifyDialogOpen] = useState(false);
  const [verifyPlatform, setVerifyPlatform] = useState<"bmi" | "mlc">("bmi");
  
  const displayWriters = showAllWriters ? writers : writers.slice(0, 3);
  const isUnknownTitle = hasUnknownTitle(title, ytAssetId);
  
  const handleVerify = (platform: "bmi" | "mlc") => {
    setVerifyPlatform(platform);
    setVerifyDialogOpen(true);
  };
  
  return (
    <>
      <VerificationDialog
        open={verifyDialogOpen}
        onOpenChange={setVerifyDialogOpen}
        compositionId={compositionId}
        songTitle={title}
        platform={verifyPlatform}
        currentStatus={verifyPlatform === "bmi" ? bmiStatus : mlcStatus}
        currentNotes={verifyPlatform === "bmi" ? bmiNotes : mlcNotes}
      />
      <Card className="hover-elevate" data-testid={`card-song-${ytAssetId}`}>
      <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0 pb-2">
        <div className="flex-1 min-w-0">
          <CardTitle className={cn("text-lg font-semibold line-clamp-2", isUnknownTitle && "text-muted-foreground font-mono text-sm")}>
            {isUnknownTitle ? ytAssetId : title}
          </CardTitle>
          {isUnknownTitle && (
            <div className="flex items-center gap-1 mt-1">
              <AlertTriangle className="w-3 h-3 text-yellow-500" />
              <span className="text-xs text-yellow-600 dark:text-yellow-400">No metadata in CMS</span>
            </div>
          )}
        </div>
        <StatusBadge status={ownershipStatus} />
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div>
            <div className="text-muted-foreground">Asset ID</div>
            <div className="font-mono text-xs" data-testid="text-asset-id">{ytAssetId}</div>
          </div>
          {iswc && (
            <div>
              <div className="text-muted-foreground">ISWC</div>
              <div className="font-mono text-xs" data-testid="text-iswc">{iswc}</div>
            </div>
          )}
        </div>
        
        <div>
          <div className="text-sm text-muted-foreground mb-1">Writers</div>
          <div className="text-xs space-y-1">
            {displayWriters.map((writer, i) => (
              <div key={i} className="line-clamp-1">{writer}</div>
            ))}
            {writers.length > 3 && !showAllWriters && (
              <button
                onClick={() => setShowAllWriters(true)}
                className="text-primary hover:underline"
                data-testid="button-show-more-writers"
              >
                +{writers.length - 3} more
              </button>
            )}
          </div>
        </div>

        {publishers && publishers.length > 0 && (
          <div>
            <div className="text-sm text-muted-foreground mb-1">Publishers</div>
            <div className="text-xs space-y-1">
              {publishers.slice(0, 3).map((pub, i) => (
                <div key={i} className="flex items-center justify-between gap-2">
                  <span className="line-clamp-1 flex-1" data-testid={`text-publisher-${i}`}>{pub.name}</span>
                  <span className="text-muted-foreground shrink-0">{pub.mechanicalShare}%</span>
                </div>
              ))}
              {publishers.length > 3 && (
                <span className="text-muted-foreground">+{publishers.length - 3} more</span>
              )}
            </div>
          </div>
        )}

        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div>
              <div className="text-muted-foreground">Mechanical</div>
              <div className={cn(
                "font-semibold",
                mechanicalRights > 100 && "text-ownership-conflict",
                mechanicalRights < 100 && "text-ownership-insufficient",
                mechanicalRights === 100 && "text-ownership-complete"
              )}>
                {mechanicalRights}%
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">Performance</div>
              <div className={cn(
                "font-semibold",
                performanceRights > 100 && "text-ownership-conflict",
                performanceRights < 100 && "text-ownership-insufficient",
                performanceRights === 100 && "text-ownership-complete"
              )}>
                {performanceRights}%
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">Sync</div>
              <div className={cn(
                "font-semibold",
                synchronizationRights > 100 && "text-ownership-conflict",
                synchronizationRights < 100 && "text-ownership-insufficient",
                synchronizationRights === 100 && "text-ownership-complete"
              )}>
                {synchronizationRights}%
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleVerify("bmi")}
              data-testid="button-verify-bmi"
              className="flex-1 min-w-0 text-xs h-7"
            >
              <Shield className="w-3 h-3 mr-1" />
              BMI
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleVerify("mlc")}
              data-testid="button-verify-mlc"
              className="flex-1 min-w-0 text-xs h-7"
            >
              <Shield className="w-3 h-3 mr-1" />
              MLC
            </Button>
          </div>

          {(bmiStatus || mlcStatus) && (
            <div className="flex flex-wrap gap-2 text-xs">
              {bmiStatus && (
                <div className="flex items-center gap-1">
                  <span className="text-muted-foreground">BMI:</span>
                  {getVerificationBadge(bmiStatus)}
                </div>
              )}
              {mlcStatus && (
                <div className="flex items-center gap-1">
                  <span className="text-muted-foreground">MLC:</span>
                  {getVerificationBadge(mlcStatus)}
                </div>
              )}
            </div>
          )}
        </div>
      </CardContent>
      <CardFooter className="flex justify-between gap-2 pt-0">
        <Button 
          variant="outline" 
          size="sm" 
          onClick={onViewDetails}
          data-testid="button-view-details"
          className="flex-1"
        >
          <Eye className="w-4 h-4 mr-2" />
          View Details
        </Button>
        <Button 
          variant="ghost" 
          size="icon"
          data-testid="button-more-options"
        >
          <MoreVertical className="w-4 h-4" />
        </Button>
      </CardFooter>
    </Card>
    </>
  );
}
