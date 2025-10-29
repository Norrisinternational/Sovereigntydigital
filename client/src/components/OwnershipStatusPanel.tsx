import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import StatusBadge from "./StatusBadge";
import { cn } from "@/lib/utils";

interface OwnershipStatusPanelProps {
  mechanicalRights: number;
  performanceRights: number;
  synchronizationRights: number;
}

export default function OwnershipStatusPanel({
  mechanicalRights,
  performanceRights,
  synchronizationRights,
}: OwnershipStatusPanelProps) {
  const getStatus = (percentage: number) => {
    if (percentage > 100) return "conflict";
    if (percentage < 100) return "insufficient";
    return "complete";
  };

  const RightsCard = ({ 
    title, 
    percentage 
  }: { 
    title: string; 
    percentage: number;
  }) => {
    const status = getStatus(percentage);
    
    return (
      <Card data-testid={`card-rights-${title.toLowerCase()}`}>
        <CardHeader className="space-y-0 pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            {title}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex items-baseline gap-2">
            <div className="text-4xl font-bold" data-testid={`text-percentage-${title.toLowerCase()}`}>
              {percentage}%
            </div>
          </div>
          <StatusBadge status={status} />
          <Progress 
            value={Math.min(percentage, 100)} 
            className={cn(
              "h-2",
              percentage > 100 && "bg-ownership-conflict/20",
              percentage < 100 && "bg-ownership-insufficient/20",
              percentage === 100 && "bg-ownership-complete/20"
            )}
            data-testid={`progress-${title.toLowerCase()}`}
          />
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <RightsCard title="Mechanical Rights" percentage={mechanicalRights} />
      <RightsCard title="Performance Rights" percentage={performanceRights} />
      <RightsCard title="Synchronization Rights" percentage={synchronizationRights} />
    </div>
  );
}
