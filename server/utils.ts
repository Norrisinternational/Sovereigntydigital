export function calculateOwnershipStatus(
  mechanicalRights: number,
  performanceRights: number,
  synchronizationRights: number
): 'conflict' | 'insufficient' | 'complete' {
  const hasConflict = mechanicalRights > 100 || performanceRights > 100 || synchronizationRights > 100;
  const hasInsufficient = mechanicalRights < 100 || performanceRights < 100 || synchronizationRights < 100;
  
  if (hasConflict) return 'conflict';
  if (hasInsufficient) return 'insufficient';
  return 'complete';
}

export function parseWritersFromDescription(description: string): string[] {
  const writerPatterns = [
    /Writers?:\s*([^\n]+)/i,
    /Composed by:\s*([^\n]+)/i,
    /Music by:\s*([^\n]+)/i,
  ];
  
  for (const pattern of writerPatterns) {
    const match = description.match(pattern);
    if (match) {
      return match[1]
        .split(/[,;]/)
        .map(w => w.trim())
        .filter(w => w.length > 0)
        .slice(0, 10);
    }
  }
  
  return [];
}
