import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface StatusBadgeProps {
  status: "conflict" | "insufficient" | "complete" | "active" | "pending";
  percentage?: number;
  className?: string;
}

export default function StatusBadge({ status, percentage, className }: StatusBadgeProps) {
  const getStatusConfig = () => {
    switch (status) {
      case "conflict":
        return {
          label: percentage ? `${percentage}% Conflicting` : "Conflict",
          color: "bg-ownership-conflict text-white",
        };
      case "insufficient":
        return {
          label: percentage ? `${percentage}% Underclaimed` : "Insufficient",
          color: "bg-ownership-insufficient text-white",
        };
      case "complete":
        return {
          label: percentage ? `${percentage}% Complete` : "Complete",
          color: "bg-ownership-complete text-white",
        };
      case "active":
        return {
          label: "Active",
          color: "bg-primary text-primary-foreground",
        };
      case "pending":
        return {
          label: "Pending",
          color: "bg-muted text-muted-foreground",
        };
    }
  };

  const config = getStatusConfig();

  return (
    <Badge 
      className={cn(
        "text-xs font-medium uppercase tracking-wider",
        config.color,
        className
      )}
      data-testid={`badge-status-${status}`}
    >
      {config.label}
    </Badge>
  );
}
