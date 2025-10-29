import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { X, Filter } from "lucide-react";
import { useState } from "react";

export type FilterOption = "all" | "conflict" | "insufficient" | "complete";

interface FilterBarProps {
  onFilterChange?: (filter: FilterOption) => void;
}

export default function FilterBar({ onFilterChange }: FilterBarProps) {
  const [activeFilter, setActiveFilter] = useState<FilterOption>("all");

  const filters: { value: FilterOption; label: string }[] = [
    { value: "all", label: "All Songs" },
    { value: "conflict", label: "Conflicts" },
    { value: "insufficient", label: "Insufficient" },
    { value: "complete", label: "Complete" },
  ];

  const handleFilterClick = (filter: FilterOption) => {
    setActiveFilter(filter);
    onFilterChange?.(filter);
    console.log('Filter changed to:', filter);
  };

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <Filter className="h-4 w-4 text-muted-foreground" />
      <div className="flex gap-2 flex-wrap">
        {filters.map((filter) => (
          <Badge
            key={filter.value}
            variant={activeFilter === filter.value ? "default" : "outline"}
            className="cursor-pointer hover-elevate"
            onClick={() => handleFilterClick(filter.value)}
            data-testid={`filter-${filter.value}`}
          >
            {filter.label}
            {activeFilter === filter.value && filter.value !== "all" && (
              <X className="ml-1 h-3 w-3" />
            )}
          </Badge>
        ))}
      </div>
    </div>
  );
}
