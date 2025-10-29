import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

export interface Claimer {
  name: string;
  mechanicalRights?: number;
  performanceRights?: number;
  synchronizationRights?: number;
}

interface OwnershipTableProps {
  claimers: Claimer[];
}

export default function OwnershipTable({ claimers }: OwnershipTableProps) {
  const totals = claimers.reduce(
    (acc, claimer) => ({
      mechanical: acc.mechanical + (claimer.mechanicalRights || 0),
      performance: acc.performance + (claimer.performanceRights || 0),
      synchronization: acc.synchronization + (claimer.synchronizationRights || 0),
    }),
    { mechanical: 0, performance: 0, synchronization: 0 }
  );

  const getStatusColor = (value: number) => {
    if (value > 100) return "text-ownership-conflict";
    if (value < 100) return "text-ownership-insufficient";
    return "text-ownership-complete";
  };

  const getStatusLabel = (value: number) => {
    if (value > 100) return "[Conflicting]";
    if (value < 100) return "[Underclaimed]";
    return "";
  };

  const formatPercentage = (value?: number) => {
    if (value === undefined || value === null) return "-";
    return `${value}%`;
  };

  return (
    <div className="border rounded-md">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="font-semibold">Claimer</TableHead>
            <TableHead className="text-center font-semibold">Mechanical Rights</TableHead>
            <TableHead className="text-center font-semibold">Performance Rights</TableHead>
            <TableHead className="text-center font-semibold">Synchronization Rights</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {claimers.map((claimer, index) => (
            <TableRow 
              key={index}
              data-testid={`row-claimer-${index}`}
            >
              <TableCell className="font-medium">{claimer.name}</TableCell>
              <TableCell className="text-center">{formatPercentage(claimer.mechanicalRights)}</TableCell>
              <TableCell className="text-center">{formatPercentage(claimer.performanceRights)}</TableCell>
              <TableCell className="text-center">{formatPercentage(claimer.synchronizationRights)}</TableCell>
            </TableRow>
          ))}
          <TableRow className="bg-muted/50 font-semibold">
            <TableCell>Total</TableCell>
            <TableCell className={cn("text-center", getStatusColor(totals.mechanical))}>
              {totals.mechanical}% {getStatusLabel(totals.mechanical)}
            </TableCell>
            <TableCell className={cn("text-center", getStatusColor(totals.performance))}>
              {totals.performance}% {getStatusLabel(totals.performance)}
            </TableCell>
            <TableCell className={cn("text-center", getStatusColor(totals.synchronization))}>
              {totals.synchronization}% {getStatusLabel(totals.synchronization)}
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>
  );
}
