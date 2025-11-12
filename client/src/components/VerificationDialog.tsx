import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ExternalLink, CheckCircle2, AlertCircle, XCircle, Clock } from "lucide-react";
import { useState, useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

interface VerificationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  compositionId: string;
  songTitle: string;
  platform: "bmi" | "mlc";
  currentStatus?: string;
  currentNotes?: string;
}

const PLATFORM_CONFIG = {
  bmi: {
    name: "BMI",
    url: "https://repertoire.bmi.com/",
    description: "Search for performance rights data on BMI Repertoire",
  },
  mlc: {
    name: "MLC",
    url: "https://portal.themlc.com/",
    description: "Search for mechanical rights data on MLC Portal",
  },
};

const STATUS_OPTIONS = [
  { value: "verified", label: "Verified", icon: CheckCircle2, color: "text-ownership-complete" },
  { value: "conflict", label: "Conflict Detected", icon: AlertCircle, color: "text-ownership-conflict" },
  { value: "not_found", label: "Not Found", icon: XCircle, color: "text-muted-foreground" },
  { value: "pending", label: "Pending Review", icon: Clock, color: "text-ownership-insufficient" },
];

export default function VerificationDialog({
  open,
  onOpenChange,
  compositionId,
  songTitle,
  platform,
  currentStatus,
  currentNotes,
}: VerificationDialogProps) {
  const { toast } = useToast();
  const [status, setStatus] = useState(currentStatus || "pending");
  const [notes, setNotes] = useState(currentNotes || "");

  useEffect(() => {
    setStatus(currentStatus || "pending");
    setNotes(currentNotes || "");
  }, [platform, currentStatus, currentNotes]);

  const config = PLATFORM_CONFIG[platform];

  const updateMutation = useMutation({
    mutationFn: async () => {
      return apiRequest("PATCH", `/api/compositions/${compositionId}/verify/${platform}`, { status, notes });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ 
        predicate: (query) => {
          const firstKey = query.queryKey[0];
          return typeof firstKey === 'string' && firstKey.startsWith('/api/compositions');
        }
      });
      toast({
        title: "Verification Updated",
        description: `${config.name} verification status has been updated.`,
      });
      onOpenChange(false);
    },
    onError: () => {
      toast({
        title: "Update Failed",
        description: `Failed to update ${config.name} verification status.`,
        variant: "destructive",
      });
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]" data-testid={`dialog-verify-${platform}`}>
        <DialogHeader>
          <DialogTitle>Verify on {config.name}</DialogTitle>
          <DialogDescription>{config.description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div>
            <div className="text-sm font-medium mb-2">Song</div>
            <div className="text-sm text-muted-foreground">{songTitle}</div>
          </div>

          <div>
            <Button
              variant="outline"
              className="w-full justify-between"
              onClick={() => window.open(config.url, "_blank")}
              data-testid={`button-open-${platform}`}
            >
              <span>Open {config.name} Portal</span>
              <ExternalLink className="w-4 h-4" />
            </Button>
            <p className="text-xs text-muted-foreground mt-1">
              Search for "{songTitle}" on {config.name} to verify ownership information
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor={`${platform}-status`}>Verification Status</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger id={`${platform}-status`} data-testid={`select-${platform}-status`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((option) => {
                  const Icon = option.icon;
                  return (
                    <SelectItem key={option.value} value={option.value}>
                      <div className="flex items-center gap-2">
                        <Icon className={`w-4 h-4 ${option.color}`} />
                        <span>{option.label}</span>
                      </div>
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor={`${platform}-notes`}>Notes (Optional)</Label>
            <Textarea
              id={`${platform}-notes`}
              placeholder="Add any relevant notes about the verification..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              data-testid={`input-${platform}-notes`}
              className="min-h-20"
            />
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            data-testid="button-cancel"
          >
            Cancel
          </Button>
          <Button
            onClick={() => updateMutation.mutate()}
            disabled={updateMutation.isPending}
            data-testid="button-save"
          >
            {updateMutation.isPending ? "Saving..." : "Save Status"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function getVerificationBadge(status?: string) {
  if (!status) return null;
  
  const option = STATUS_OPTIONS.find((o) => o.value === status);
  if (!option) return null;
  
  const Icon = option.icon;
  return (
    <Badge variant="outline" className="gap-1">
      <Icon className={`w-3 h-3 ${option.color}`} />
      {option.label}
    </Badge>
  );
}

export { getVerificationBadge };
