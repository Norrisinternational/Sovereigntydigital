// Songview/BMI/ASCAP Search Integration
// Note: These services don't have public APIs, so we use web scraping
// This provides basic search functionality that opens in background

export interface SongviewSearchResult {
  title: string;
  writers: string[];
  publishers: string[];
  proAffiliation: string; // 'BMI', 'ASCAP', or 'BOTH'
  workId?: string;
  iswc?: string;
  hasConflict?: boolean;
}

// Since Songview/BMI don't have public APIs, we'll need to inform the user
// and provide direct links for manual verification
// However, we can still provide a structured search interface

export function getSongviewSearchUrl(title: string, writer?: string): string {
  const params = new URLSearchParams();
  params.set('searchWord', title);
  if (writer) {
    params.set('writerName', writer);
  }
  return `https://repertoire.bmi.com/Search/Search?${params.toString()}`;
}

export function getASCAPSearchUrl(title: string, writer?: string): string {
  const params = new URLSearchParams();
  params.set('query', title);
  if (writer) {
    params.set('writerName', writer);
  }
  return `https://www.ascap.com/repertory#/ace/search/title/${encodeURIComponent(title)}`;
}

export function getBMIRepertoireUrl(title: string): string {
  return `https://repertoire.bmi.com/Search/Search?searchWord=${encodeURIComponent(title)}`;
}

// Format ownership data from manual verification
export interface VerificationResult {
  platform: 'bmi' | 'ascap' | 'songview';
  found: boolean;
  workId?: string;
  iswc?: string;
  writers?: string[];
  publishers?: { name: string; share?: number }[];
  performanceShare?: number;
  notes?: string;
}

// Generate comparison between MLC data and PRO data
export function compareOwnershipData(
  mlcWriters: string[],
  proWriters: string[],
  mlcPublishers: { name: string; share?: number }[],
  proPublishers: { name: string; share?: number }[]
): {
  writerMatch: boolean;
  publisherMatch: boolean;
  discrepancies: string[];
} {
  const discrepancies: string[] = [];

  // Normalize names for comparison
  const normalizeName = (name: string) => 
    name.toLowerCase().replace(/[^a-z0-9]/g, '').trim();

  const mlcWriterNorm = new Set(mlcWriters.map(normalizeName));
  const proWriterNorm = new Set(proWriters.map(normalizeName));

  // Check writer matches
  const missingInMLC = proWriters.filter(w => !mlcWriterNorm.has(normalizeName(w)));
  const missingInPRO = mlcWriters.filter(w => !proWriterNorm.has(normalizeName(w)));

  if (missingInMLC.length > 0) {
    discrepancies.push(`Writers in PRO but not MLC: ${missingInMLC.join(', ')}`);
  }
  if (missingInPRO.length > 0) {
    discrepancies.push(`Writers in MLC but not PRO: ${missingInPRO.join(', ')}`);
  }

  // Check publisher matches
  const mlcPubNorm = new Set(mlcPublishers.map(p => normalizeName(p.name)));
  const proPubNorm = new Set(proPublishers.map(p => normalizeName(p.name)));

  const pubMissingInMLC = proPublishers.filter(p => !mlcPubNorm.has(normalizeName(p.name)));
  const pubMissingInPRO = mlcPublishers.filter(p => !proPubNorm.has(normalizeName(p.name)));

  if (pubMissingInMLC.length > 0) {
    discrepancies.push(`Publishers in PRO but not MLC: ${pubMissingInMLC.map(p => p.name).join(', ')}`);
  }
  if (pubMissingInPRO.length > 0) {
    discrepancies.push(`Publishers in MLC but not PRO: ${pubMissingInPRO.map(p => p.name).join(', ')}`);
  }

  return {
    writerMatch: missingInMLC.length === 0 && missingInPRO.length === 0,
    publisherMatch: pubMissingInMLC.length === 0 && pubMissingInPRO.length === 0,
    discrepancies,
  };
}
