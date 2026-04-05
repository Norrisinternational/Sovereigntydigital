import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { 
  FileText, 
  Search, 
  AlertCircle, 
  CheckCircle2, 
  XCircle, 
  MinusCircle,
  Loader2, 
  Download,
  Upload,
  Music,
  Building2,
  Globe,
  User
} from "lucide-react";
import type { Composition } from "@shared/schema";

interface AuditWork {
  title: string;
  iswc?: string;
  writers?: string[];
  hfaCode?: string;
}

interface MLCPublisher { name: string; share?: number | null; }

interface AuditResult {
  work: AuditWork;
  platforms: {
    youtube: {
      found: boolean;
      assetId?: string;
      source?: string;
      inCatalog?: boolean;
      ownedByOther?: boolean;
      ownerName?: string;
      ratio?: number | null;
      assetType?: string;
    };
    bmi: { found: boolean; workId?: string; status?: string; searchUrl?: string; source?: string };
    ascap: { found: boolean; workId?: string; status?: string; searchUrl?: string; source?: string };
    songview: { found: boolean; workId?: string; status?: string; searchUrl?: string; source?: string };
    mlc: {
      found: boolean;
      workId?: string;
      status?: string;
      source?: string;
      inCatalog?: boolean;
      sdRegistered?: boolean;
      mlcTitle?: string;
      iswc?: string;
      writers?: string[];
      publishers?: MLCPublisher[];
      totalResults?: number;
    };
  };
  missingPlatforms: string[];
  collectionGaps: string[];
  note?: string;
}

interface WriterSearchResult {
  writer: string;
  searchedBy: 'writer' | 'title';
  totalSongs: number;
  songs: Array<{
    id: string;
    title: string;
    ytAssetId?: string;
    iswc?: string;
    writers?: string[];
    mechanicalRights: number;
    performanceRights: number;
    synchronizationRights: number;
    ownershipStatus: string;
    claimers: Array<{
      name: string;
      mechanicalRights: number | null;
      performanceRights: number | null;
      synchronizationRights: number | null;
    }>;
  }>;
  summary: {
    complete: number;
    insufficient: number;
    conflict: number;
  };
}

export default function Audit() {
  const { toast } = useToast();
  const [worksToAudit, setWorksToAudit] = useState<AuditWork[]>([]);
  const [auditResults, setAuditResults] = useState<AuditResult[]>([]);
  const [manualTitle, setManualTitle] = useState("");
  const [manualIswc, setManualIswc] = useState("");
  const [manualWriters, setManualWriters] = useState("");
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditProgress, setAuditProgress] = useState(0);

  // Quick search state
  const [quickTitle, setQuickTitle] = useState("");
  const [quickResult, setQuickResult] = useState<AuditResult | null>(null);
  const [isQuickSearching, setIsQuickSearching] = useState(false);
  
  // Writer search state
  const [writerSearchName, setWriterSearchName] = useState("");
  const [writerSearchQuery, setWriterSearchQuery] = useState("");

  const { data: compositions } = useQuery<Composition[]>({
    queryKey: ["/api/compositions"],
  });

  // Writer search query
  const { data: writerSearchResults, isLoading: isSearchingWriter } = useQuery<WriterSearchResult>({
    queryKey: ["/api/audit/search-writer", writerSearchQuery],
    queryFn: async () => {
      if (!writerSearchQuery) return null;
      const res = await fetch(`/api/audit/search-writer?name=${encodeURIComponent(writerSearchQuery)}`);
      if (!res.ok) throw new Error("Search failed");
      return res.json();
    },
    enabled: !!writerSearchQuery,
  });

  // Load saved audit results
  const { data: savedAuditResults } = useQuery<any[]>({
    queryKey: ["/api/audit/results"],
  });

  // Convert saved results to display format when they load
  const loadedResults: AuditResult[] = (savedAuditResults || []).map((saved: any) => ({
    work: {
      title: saved.title,
      iswc: saved.iswc || undefined,
      writers: saved.writers || undefined,
      hfaCode: saved.hfaCode || undefined,
    },
    platforms: {
      youtube: { found: saved.youtubeFound === "true", assetId: saved.youtubeAssetId || undefined, ownership: saved.youtubeOwnership || undefined, inCatalog: saved.youtubeInCatalog === "true" },
      bmi: { found: saved.bmiFound === "true", workId: saved.bmiWorkId || undefined, status: saved.bmiStatus || undefined },
      ascap: { found: saved.ascapFound === "true", workId: saved.ascapWorkId || undefined, status: saved.ascapStatus || undefined },
      songview: { found: saved.songviewFound === "true", workId: saved.songviewWorkId || undefined, status: saved.songviewStatus || undefined },
      mlc: { found: saved.mlcFound === "true", workId: saved.mlcWorkId || undefined, status: saved.mlcStatus || undefined },
    },
    missingPlatforms: saved.missingPlatforms || [],
    collectionGaps: saved.collectionGaps || [],
    note: saved.note || undefined,
  }));

  // Use loaded results if no current audit results
  const displayResults = auditResults.length > 0 ? auditResults : loadedResults;

  const auditMutation = useMutation({
    mutationFn: async (works: AuditWork[]) => {
      // Clear previous audit results before starting new audit
      await apiRequest("DELETE", "/api/audit/results");
      
      const results: AuditResult[] = [];
      
      for (let i = 0; i < works.length; i++) {
        const work = works[i];
        setAuditProgress(Math.round(((i + 1) / works.length) * 100));
        
        const result: AuditResult = {
          work,
          platforms: {
            youtube: { found: false },
            bmi: { found: false },
            ascap: { found: false },
            songview: { found: false },
            mlc: { found: false },
          },
          missingPlatforms: [],
          collectionGaps: [],
        };
        
        try {
          const res = await apiRequest("POST", "/api/audit/check-work", work);
          const data = await res.json();
          result.platforms = data.platforms;
          result.missingPlatforms = data.missingPlatforms;
          result.collectionGaps = data.collectionGaps;
          
          // Save each result to the database
          await apiRequest("POST", "/api/audit/results", {
            title: work.title,
            iswc: work.iswc || null,
            writers: work.writers || null,
            hfaCode: work.hfaCode || null,
            youtubeFound: data.platforms.youtube.found ? "true" : "false",
            youtubeAssetId: data.platforms.youtube.assetId || null,
            youtubeOwnership: data.platforms.youtube.ownership || null,
            youtubeInCatalog: data.platforms.youtube.inCatalog ? "true" : "false",
            bmiFound: data.platforms.bmi.found ? "true" : "false",
            bmiWorkId: data.platforms.bmi.workId || null,
            bmiStatus: data.platforms.bmi.status || null,
            ascapFound: data.platforms.ascap.found ? "true" : "false",
            ascapWorkId: data.platforms.ascap.workId || null,
            ascapStatus: data.platforms.ascap.status || null,
            songviewFound: data.platforms.songview.found ? "true" : "false",
            songviewWorkId: data.platforms.songview.workId || null,
            songviewStatus: data.platforms.songview.status || null,
            mlcFound: data.platforms.mlc.found ? "true" : "false",
            mlcWorkId: data.platforms.mlc.workId || null,
            mlcStatus: data.platforms.mlc.status || null,
            missingPlatforms: data.missingPlatforms || null,
            collectionGaps: data.collectionGaps || null,
            note: data.note || null,
          });
        } catch (error) {
          console.error("Audit error for work:", work.title, error);
        }
        
        results.push(result);
      }
      
      return results;
    },
    onSuccess: (results) => {
      setAuditResults(results);
      setIsAuditing(false);
      queryClient.invalidateQueries({ queryKey: ["/api/audit/results"] });
      toast({
        title: "Audit Complete",
        description: `Checked ${results.length} works across all platforms`,
      });
    },
    onError: (error: Error) => {
      setIsAuditing(false);
      toast({
        title: "Audit Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Writer search function
  const handleWriterSearch = () => {
    if (!writerSearchName.trim()) {
      toast({
        title: "Writer Name Required",
        description: "Please enter a writer or artist name to search",
        variant: "destructive",
      });
      return;
    }
    setWriterSearchQuery(writerSearchName.trim());
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      const lines = text.split("\n").filter(line => line.trim());
      
      if (lines.length < 2) {
        toast({
          title: "Invalid File",
          description: "CSV must have a header row and at least one data row",
          variant: "destructive",
        });
        return;
      }

      const headers = lines[0].toLowerCase().split(",").map(h => h.trim());
      const titleIdx = headers.findIndex(h => h.includes("title") || h.includes("song"));
      const iswcIdx = headers.findIndex(h => h.includes("iswc"));
      const writersIdx = headers.findIndex(h => h.includes("writer") || h.includes("composer"));
      const hfaIdx = headers.findIndex(h => h.includes("hfa") || h.includes("code"));

      const works: AuditWork[] = [];
      for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(",").map(v => v.trim().replace(/^"|"$/g, ''));
        if (titleIdx >= 0 && values[titleIdx]) {
          works.push({
            title: values[titleIdx],
            iswc: iswcIdx >= 0 ? values[iswcIdx] : undefined,
            writers: writersIdx >= 0 && values[writersIdx] ? values[writersIdx].split(/[;|]/).map(w => w.trim()) : undefined,
            hfaCode: hfaIdx >= 0 ? values[hfaIdx] : undefined,
          });
        }
      }

      setWorksToAudit(works);
      toast({
        title: "File Loaded",
        description: `Found ${works.length} works to audit`,
      });
    };
    reader.readAsText(file);
  };

  const handleAddManualWork = () => {
    if (!manualTitle.trim()) {
      toast({
        title: "Title Required",
        description: "Please enter a song title",
        variant: "destructive",
      });
      return;
    }

    const newWork: AuditWork = {
      title: manualTitle.trim(),
      iswc: manualIswc.trim() || undefined,
      writers: manualWriters.trim() ? manualWriters.split(",").map(w => w.trim()) : undefined,
    };

    setWorksToAudit(prev => [...prev, newWork]);
    setManualTitle("");
    setManualIswc("");
    setManualWriters("");
    
    toast({
      title: "Work Added",
      description: `Added "${newWork.title}" to audit queue`,
    });
  };

  const handleAuditFromCatalog = () => {
    if (!compositions || compositions.length === 0) {
      toast({
        title: "No Compositions",
        description: "Your catalog is empty",
        variant: "destructive",
      });
      return;
    }

    const works: AuditWork[] = compositions.map(c => ({
      title: c.title,
      iswc: c.iswc || undefined,
      writers: c.writers || undefined,
      hfaCode: c.hfaCode || undefined,
    }));

    setWorksToAudit(works);
    toast({
      title: "Catalog Loaded",
      description: `Loaded ${works.length} compositions from your catalog`,
    });
  };

  const handleQuickSearch = async () => {
    if (!quickTitle.trim()) return;
    setIsQuickSearching(true);
    setQuickResult(null);
    try {
      const res = await fetch('/api/audit/check-work', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: quickTitle.trim() }),
      });
      if (!res.ok) throw new Error('Search failed');
      const data = await res.json();
      setQuickResult(data);
    } catch (e) {
      toast({ title: 'Search failed', description: String(e), variant: 'destructive' });
    } finally {
      setIsQuickSearching(false);
    }
  };

  const startAudit = () => {
    if (worksToAudit.length === 0) {
      toast({
        title: "No Works",
        description: "Add works to audit first",
        variant: "destructive",
      });
      return;
    }

    setIsAuditing(true);
    setAuditProgress(0);
    setAuditResults([]);
    auditMutation.mutate(worksToAudit);
  };

  const downloadReport = () => {
    if (displayResults.length === 0) return;

    const headers = ["Title", "ISWC", "Writers", "YouTube", "BMI", "ASCAP", "Songview", "MLC", "Missing Platforms", "Collection Gaps"];
    const rows = displayResults.map(r => [
      r.work.title,
      r.work.iswc || "",
      r.work.writers?.join("; ") || "",
      r.platforms.youtube.found ? "Found" : "Missing",
      r.platforms.bmi.found ? "Found" : "Missing",
      r.platforms.ascap.found ? "Found" : "Missing",
      r.platforms.songview.found ? "Found" : "Missing",
      r.platforms.mlc.found ? "Found" : "Missing",
      r.missingPlatforms.join("; "),
      r.collectionGaps.join("; "),
    ]);

    const csv = [headers.join(","), ...rows.map(r => r.map(v => `"${v}"`).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit-report-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalMissing = displayResults.filter(r => r.missingPlatforms.length > 0).length;
  const fullyRegistered = displayResults.filter(r => r.missingPlatforms.length === 0).length;

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-page-title">Rights Audit</h1>
        <p className="text-muted-foreground">
          Check song registrations across YouTube CMS, MLC, BMI, ASCAP, and Songview
        </p>
      </div>

      {/* Quick Search */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Search className="w-4 h-4" />
            Quick Song Lookup
          </CardTitle>
          <CardDescription>Type any song title to instantly see who owns it and where it's registered</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <Input
              placeholder="e.g. Angel Hair"
              value={quickTitle}
              onChange={e => { setQuickTitle(e.target.value); setQuickResult(null); }}
              onKeyDown={e => e.key === 'Enter' && handleQuickSearch()}
              data-testid="input-quick-search"
              className="flex-1"
            />
            <Button onClick={handleQuickSearch} disabled={isQuickSearching} data-testid="button-quick-search">
              {isQuickSearching ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Search className="w-4 h-4 mr-2" />}
              {isQuickSearching ? 'Searching…' : 'Search'}
            </Button>
          </div>

          {quickResult && (
            <div className="border rounded-md overflow-hidden">
              <div className="bg-muted/40 px-4 py-2 border-b">
                <p className="font-semibold text-sm">{quickResult.work.title}</p>
              </div>
              <div className="divide-y">
                {/* YouTube CMS */}
                <div className="flex items-start gap-3 px-4 py-3">
                  <div className="w-24 shrink-0 text-xs font-medium text-muted-foreground pt-0.5">YouTube CMS</div>
                  {quickResult.platforms.youtube.found ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5">
                        {quickResult.platforms.youtube.inCatalog
                          ? <CheckCircle2 className="w-3.5 h-3.5 text-green-500 shrink-0" />
                          : <AlertCircle className="w-3.5 h-3.5 text-yellow-500 shrink-0" />}
                        <span className={`text-sm font-medium ${quickResult.platforms.youtube.inCatalog ? 'text-green-600' : 'text-yellow-600'}`}>
                          {quickResult.platforms.youtube.inCatalog ? 'In your catalog' : 'Found — owned by another party'}
                        </span>
                      </div>
                      {quickResult.platforms.youtube.ownerName && (
                        <p className="text-sm"><span className="text-muted-foreground">Owner: </span><span className="font-medium">{quickResult.platforms.youtube.ownerName}</span></p>
                      )}
                      {quickResult.platforms.youtube.ratio != null && (
                        <p className="text-sm"><span className="text-muted-foreground">Ownership: </span><span className="font-medium">{quickResult.platforms.youtube.ratio}%</span></p>
                      )}
                      {(quickResult.platforms.youtube.mechanicalRights ||
                        quickResult.platforms.youtube.performanceRights ||
                        quickResult.platforms.youtube.syncRights) && (
                        <div className="mt-1.5">
                          <p className="text-xs text-muted-foreground mb-1">Rights breakdown:</p>
                          <div className="grid grid-cols-3 gap-2 text-xs">
                            {quickResult.platforms.youtube.mechanicalRights && (
                              <div className="bg-muted/40 rounded px-2 py-1.5">
                                <p className="text-muted-foreground">Mechanical</p>
                                {quickResult.platforms.youtube.mechanicalRights.owners.map((o: any, i: number) => (
                                  <p key={i} className="font-medium truncate">{o.name} — {o.ratio}%</p>
                                ))}
                              </div>
                            )}
                            {quickResult.platforms.youtube.performanceRights && (
                              <div className="bg-muted/40 rounded px-2 py-1.5">
                                <p className="text-muted-foreground">Performance</p>
                                {quickResult.platforms.youtube.performanceRights.owners.map((o: any, i: number) => (
                                  <p key={i} className="font-medium truncate">{o.name} — {o.ratio}%</p>
                                ))}
                              </div>
                            )}
                            {quickResult.platforms.youtube.syncRights && (
                              <div className="bg-muted/40 rounded px-2 py-1.5">
                                <p className="text-muted-foreground">Sync</p>
                                {quickResult.platforms.youtube.syncRights.owners.map((o: any, i: number) => (
                                  <p key={i} className="font-medium truncate">{o.name} — {o.ratio}%</p>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                      {quickResult.platforms.youtube.assetId && (
                        <p className="text-xs text-muted-foreground font-mono">{quickResult.platforms.youtube.assetId}</p>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                      <span className="text-sm text-muted-foreground">Not found in YouTube CMS</span>
                    </div>
                  )}
                </div>

                {/* MLC */}
                <div className="flex items-start gap-3 px-4 py-3">
                  <div className="w-24 shrink-0 text-xs font-medium text-muted-foreground pt-0.5">MLC</div>
                  {quickResult.platforms.mlc.found ? (
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-green-500 shrink-0" />
                        <a
                          href={`https://portal.themlc.com/work/${quickResult.platforms.mlc.workId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm font-medium text-green-600 hover:underline"
                        >
                          Registered — {quickResult.platforms.mlc.workId}
                        </a>
                        {quickResult.platforms.mlc.totalResults > 1 && (
                          <span className="text-xs text-muted-foreground">({quickResult.platforms.mlc.totalResults} total matches)</span>
                        )}
                      </div>
                      {quickResult.platforms.mlc.mlcTitle && (
                        <p className="text-sm"><span className="text-muted-foreground">Title: </span>{quickResult.platforms.mlc.mlcTitle}</p>
                      )}
                      {quickResult.platforms.mlc.iswc && (
                        <p className="text-sm font-mono text-muted-foreground">{quickResult.platforms.mlc.iswc}</p>
                      )}
                      {quickResult.platforms.mlc.writers && quickResult.platforms.mlc.writers.length > 0 && (
                        <p className="text-sm"><span className="text-muted-foreground">Writers: </span>{quickResult.platforms.mlc.writers.join(', ')}</p>
                      )}
                      {quickResult.platforms.mlc.publishers && quickResult.platforms.mlc.publishers.length > 0 && (
                        <div>
                          <p className="text-xs text-muted-foreground mb-0.5">Publishers:</p>
                          {quickResult.platforms.mlc.publishers.map((p: any, i: number) => (
                            <p key={i} className="text-sm">{p.name}{p.share != null ? ` — ${p.share}%` : ''}</p>
                          ))}
                        </div>
                      )}
                      {quickResult.platforms.mlc.sdRegistered === false && (
                        <p className="text-xs text-amber-600 italic mt-1">
                          Work exists in MLC but Sovereignty Digital is not listed as a publisher.
                          {quickResult.platforms.mlc.totalResults > 0 && ` (${quickResult.platforms.mlc.totalResults} result${quickResult.platforms.mlc.totalResults > 1 ? 's' : ''} found)`}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                      <span className="text-sm text-muted-foreground">Not found in MLC</span>
                    </div>
                  )}
                </div>

                {/* BMI */}
                <div className="flex items-start gap-3 px-4 py-3">
                  <div className="w-24 shrink-0 text-xs font-medium text-muted-foreground pt-0.5">BMI</div>
                  {quickResult.platforms.bmi.found ? (
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-green-500 shrink-0" />
                      <span className="text-sm font-medium text-green-600">Verified</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <MinusCircle className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                      <span className="text-sm text-muted-foreground">Not verified — </span>
                      {quickResult.platforms.bmi.searchUrl && (
                        <a href={quickResult.platforms.bmi.searchUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-blue-500 hover:underline">
                          Search BMI
                        </a>
                      )}
                    </div>
                  )}
                </div>

                {/* ASCAP */}
                <div className="flex items-start gap-3 px-4 py-3">
                  <div className="w-24 shrink-0 text-xs font-medium text-muted-foreground pt-0.5">ASCAP</div>
                  {quickResult.platforms.ascap.found ? (
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-green-500 shrink-0" />
                      <span className="text-sm font-medium text-green-600">Verified</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <MinusCircle className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                      <span className="text-sm text-muted-foreground">Not verified — </span>
                      {quickResult.platforms.ascap.searchUrl && (
                        <a href={quickResult.platforms.ascap.searchUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-blue-500 hover:underline">
                          Search ASCAP
                        </a>
                      )}
                    </div>
                  )}
                </div>

                {/* Songview */}
                <div className="flex items-start gap-3 px-4 py-3">
                  <div className="w-24 shrink-0 text-xs font-medium text-muted-foreground pt-0.5">Songview</div>
                  {quickResult.platforms.songview.found ? (
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-green-500 shrink-0" />
                      <span className="text-sm font-medium text-green-600">Verified</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <MinusCircle className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                      <span className="text-sm text-muted-foreground">Not verified — </span>
                      {quickResult.platforms.songview.searchUrl && (
                        <a href={quickResult.platforms.songview.searchUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-blue-500 hover:underline">
                          Search Songview
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Tabs defaultValue="writer" className="space-y-4">
        <TabsList>
          <TabsTrigger value="writer" data-testid="tab-writer">
            <User className="w-4 h-4 mr-2" />
            Writer Search
          </TabsTrigger>
          <TabsTrigger value="input" data-testid="tab-input">
            <Upload className="w-4 h-4 mr-2" />
            Input Works
          </TabsTrigger>
          <TabsTrigger value="results" data-testid="tab-results">
            <FileText className="w-4 h-4 mr-2" />
            Audit Results
          </TabsTrigger>
        </TabsList>

        <TabsContent value="writer" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="w-5 h-5" />
                Search by Writer/Artist
              </CardTitle>
              <CardDescription>
                Find all songs where a writer or artist appears and see their registration percentages
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-2">
                <Input
                  placeholder="Enter writer or artist name..."
                  value={writerSearchName}
                  onChange={(e) => setWriterSearchName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleWriterSearch()}
                  data-testid="input-writer-search"
                  className="flex-1"
                />
                <Button 
                  onClick={handleWriterSearch} 
                  disabled={isSearchingWriter}
                  data-testid="button-writer-search"
                >
                  {isSearchingWriter ? (
                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                  ) : (
                    <Search className="w-4 h-4 mr-2" />
                  )}
                  Search
                </Button>
              </div>

              {writerSearchResults && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-lg font-semibold" data-testid="text-writer-name">
                        {writerSearchResults.writer}
                      </h3>
                      <p className="text-muted-foreground">
                        Found <span className="font-semibold">{writerSearchResults.totalSongs}</span> songs
                        {writerSearchResults.searchedBy === 'title' && (
                          <span className="text-xs ml-2">(searched by title - no writer data in YouTube CMS)</span>
                        )}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Badge variant="outline" className="bg-green-500/10 text-green-600">
                        <CheckCircle2 className="w-3 h-3 mr-1" />
                        {writerSearchResults.summary.complete} Complete
                      </Badge>
                      <Badge variant="outline" className="bg-yellow-500/10 text-yellow-600">
                        <AlertCircle className="w-3 h-3 mr-1" />
                        {writerSearchResults.summary.insufficient} Insufficient
                      </Badge>
                      <Badge variant="outline" className="bg-red-500/10 text-red-600">
                        <XCircle className="w-3 h-3 mr-1" />
                        {writerSearchResults.summary.conflict} Conflict
                      </Badge>
                    </div>
                  </div>

                  <div className="border rounded-lg overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Title</TableHead>
                          <TableHead>Writers</TableHead>
                          <TableHead className="text-center">Mechanical</TableHead>
                          <TableHead className="text-center">Performance</TableHead>
                          <TableHead className="text-center">Sync</TableHead>
                          <TableHead className="text-center">Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {writerSearchResults.songs.map((song) => (
                          <TableRow key={song.id} data-testid={`row-song-${song.id}`}>
                            <TableCell className="font-medium">{song.title}</TableCell>
                            <TableCell className="text-muted-foreground text-sm">
                              {song.writers?.join(", ") || "-"}
                            </TableCell>
                            <TableCell className="text-center">
                              <span className={song.mechanicalRights === 100 ? "text-green-600" : song.mechanicalRights > 100 ? "text-red-600" : "text-yellow-600"}>
                                {song.mechanicalRights}%
                              </span>
                            </TableCell>
                            <TableCell className="text-center">
                              <span className={song.performanceRights === 100 ? "text-green-600" : song.performanceRights > 100 ? "text-red-600" : "text-yellow-600"}>
                                {song.performanceRights}%
                              </span>
                            </TableCell>
                            <TableCell className="text-center">
                              <span className={song.synchronizationRights === 100 ? "text-green-600" : song.synchronizationRights > 100 ? "text-red-600" : "text-yellow-600"}>
                                {song.synchronizationRights}%
                              </span>
                            </TableCell>
                            <TableCell className="text-center">
                              {song.ownershipStatus === "complete" && (
                                <Badge variant="outline" className="bg-green-500/10 text-green-600">Complete</Badge>
                              )}
                              {song.ownershipStatus === "insufficient" && (
                                <Badge variant="outline" className="bg-yellow-500/10 text-yellow-600">Insufficient</Badge>
                              )}
                              {song.ownershipStatus === "conflict" && (
                                <Badge variant="outline" className="bg-red-500/10 text-red-600">Conflict</Badge>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}

              {!writerSearchResults && (
                <div className="text-center py-8 text-muted-foreground">
                  <User className="w-12 h-12 mx-auto mb-2 opacity-50" />
                  <p>Enter a writer or artist name to search your catalog</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="input" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Upload className="w-4 h-4" />
                  Upload CSV
                </CardTitle>
                <CardDescription>
                  Upload a CSV file with song works to audit
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Input
                  type="file"
                  accept=".csv"
                  onChange={handleFileUpload}
                  data-testid="input-csv-upload"
                />
                <p className="text-xs text-muted-foreground mt-2">
                  CSV should have columns: Title, ISWC (optional), Writers (optional)
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Music className="w-4 h-4" />
                  From Catalog
                </CardTitle>
                <CardDescription>
                  Audit all compositions in your catalog
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button 
                  onClick={handleAuditFromCatalog}
                  className="w-full"
                  data-testid="button-audit-catalog"
                >
                  Load {compositions?.length || 0} Compositions
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <FileText className="w-4 h-4" />
                  Manual Entry
                </CardTitle>
                <CardDescription>
                  Add individual works to audit
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                <div>
                  <Label>Title</Label>
                  <Input
                    value={manualTitle}
                    onChange={(e) => setManualTitle(e.target.value)}
                    placeholder="Song title"
                    data-testid="input-manual-title"
                  />
                </div>
                <div>
                  <Label>ISWC (optional)</Label>
                  <Input
                    value={manualIswc}
                    onChange={(e) => setManualIswc(e.target.value)}
                    placeholder="T-123.456.789-0"
                    data-testid="input-manual-iswc"
                  />
                </div>
                <div>
                  <Label>Writers (comma-separated)</Label>
                  <Input
                    value={manualWriters}
                    onChange={(e) => setManualWriters(e.target.value)}
                    placeholder="John Doe, Jane Smith"
                    data-testid="input-manual-writers"
                  />
                </div>
                <Button 
                  onClick={handleAddManualWork}
                  size="sm"
                  className="w-full"
                  data-testid="button-add-manual"
                >
                  Add Work
                </Button>
              </CardContent>
            </Card>
          </div>

          {worksToAudit.length > 0 && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base">Works Queue</CardTitle>
                    <CardDescription>{worksToAudit.length} works ready to audit</CardDescription>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      onClick={() => setWorksToAudit([])}
                      data-testid="button-clear-queue"
                    >
                      Clear
                    </Button>
                    <Button
                      onClick={startAudit}
                      disabled={isAuditing}
                      data-testid="button-start-audit"
                    >
                      {isAuditing ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          Auditing...
                        </>
                      ) : (
                        <>
                          <Search className="w-4 h-4 mr-2" />
                          Start Audit
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {isAuditing && (
                  <div className="mb-4">
                    <Progress value={auditProgress} className="h-2" />
                    <p className="text-sm text-muted-foreground mt-1">
                      Checking registrations... {auditProgress}%
                    </p>
                  </div>
                )}
                <div className="max-h-60 overflow-y-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Title</TableHead>
                        <TableHead>ISWC</TableHead>
                        <TableHead>Writers</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {worksToAudit.slice(0, 20).map((work, idx) => (
                        <TableRow key={idx}>
                          <TableCell className="font-medium">{work.title}</TableCell>
                          <TableCell>{work.iswc || "-"}</TableCell>
                          <TableCell>{work.writers?.join(", ") || "-"}</TableCell>
                        </TableRow>
                      ))}
                      {worksToAudit.length > 20 && (
                        <TableRow>
                          <TableCell colSpan={3} className="text-center text-muted-foreground">
                            ...and {worksToAudit.length - 20} more
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="results" className="space-y-4">
          {displayResults.length > 0 ? (
            <>
              <div className="grid gap-4 md:grid-cols-4">
                <Card>
                  <CardContent className="pt-6">
                    <div className="flex items-center gap-2">
                      <FileText className="w-5 h-5 text-muted-foreground" />
                      <div>
                        <p className="text-2xl font-bold">{displayResults.length}</p>
                        <p className="text-sm text-muted-foreground">Works Audited</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="pt-6">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-green-500" />
                      <div>
                        <p className="text-2xl font-bold">{fullyRegistered}</p>
                        <p className="text-sm text-muted-foreground">Fully Registered</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="pt-6">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-5 h-5 text-yellow-500" />
                      <div>
                        <p className="text-2xl font-bold">{totalMissing}</p>
                        <p className="text-sm text-muted-foreground">Missing Registrations</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="pt-6">
                    <Button onClick={downloadReport} className="w-full" data-testid="button-download-report">
                      <Download className="w-4 h-4 mr-2" />
                      Download Report
                    </Button>
                  </CardContent>
                </Card>
              </div>

              <Card className="bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-800">
                <CardContent className="pt-4 pb-3">
                  <div className="text-sm text-blue-700 dark:text-blue-300 space-y-1">
                    <p><strong>Global Search:</strong> Searches ALL records in YouTube CMS and MLC - not just your catalog.</p>
                    <p className="text-xs">
                      <span className="inline-flex items-center gap-1"><CheckCircle2 className="w-3 h-3 text-green-500" /> Owned</span> = in your catalog | 
                      <span className="inline-flex items-center gap-1 ml-2"><AlertCircle className="w-3 h-3 text-yellow-500" /> Found</span> = exists but not claimed by you | 
                      <span className="inline-flex items-center gap-1 ml-2"><XCircle className="w-3 h-3 text-red-500" /></span> = not found
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Detailed Results</CardTitle>
                  <CardDescription>
                    Registration status across all platforms
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Title</TableHead>
                          <TableHead className="text-center">
                            <div className="flex items-center justify-center gap-1">
                              <Globe className="w-3 h-3" />
                              YouTube
                            </div>
                          </TableHead>
                          <TableHead className="text-center">
                            <div className="flex items-center justify-center gap-1">
                              <Building2 className="w-3 h-3" />
                              BMI
                            </div>
                          </TableHead>
                          <TableHead className="text-center">
                            <div className="flex items-center justify-center gap-1">
                              <Building2 className="w-3 h-3" />
                              ASCAP
                            </div>
                          </TableHead>
                          <TableHead className="text-center">
                            <div className="flex items-center justify-center gap-1">
                              <Building2 className="w-3 h-3" />
                              Songview
                            </div>
                          </TableHead>
                          <TableHead className="text-center">
                            <div className="flex items-center justify-center gap-1">
                              <Building2 className="w-3 h-3" />
                              MLC
                            </div>
                          </TableHead>
                          <TableHead>Collection Gaps</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {displayResults.map((result, idx) => (
                          <TableRow key={idx}>
                            <TableCell>
                              <div>
                                <p className="font-medium">{result.work.title}</p>
                                {result.work.iswc && (
                                  <p className="text-xs text-muted-foreground">{result.work.iswc}</p>
                                )}
                              </div>
                            </TableCell>
                            <TableCell>
                              {result.platforms.youtube.found ? (
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-1">
                                    {result.platforms.youtube.inCatalog ? (
                                      <CheckCircle2 className="w-3.5 h-3.5 text-green-500 shrink-0" />
                                    ) : (
                                      <AlertCircle className="w-3.5 h-3.5 text-yellow-500 shrink-0" />
                                    )}
                                    <span className={`text-xs font-medium ${result.platforms.youtube.inCatalog ? 'text-green-600' : 'text-yellow-600'}`}>
                                      {result.platforms.youtube.inCatalog ? 'Owned' : 'Found'}
                                    </span>
                                  </div>
                                  {result.platforms.youtube.ownerName && (
                                    <p className="text-[10px] text-muted-foreground truncate max-w-[120px]" title={result.platforms.youtube.ownerName}>
                                      {result.platforms.youtube.ownerName}
                                    </p>
                                  )}
                                  {result.platforms.youtube.ratio != null && (
                                    <p className="text-[10px] text-muted-foreground">{result.platforms.youtube.ratio}%</p>
                                  )}
                                  {result.platforms.youtube.assetId && (
                                    <p className="font-mono text-[9px] text-muted-foreground/60 truncate max-w-[120px]">{result.platforms.youtube.assetId}</p>
                                  )}
                                </div>
                              ) : (
                                <div className="flex items-center gap-1">
                                  <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                                  <span className="text-[10px] text-muted-foreground">Not found</span>
                                </div>
                              )}
                            </TableCell>
                            <TableCell className="text-center">
                              {result.platforms.bmi.found ? (
                                <CheckCircle2 className="w-4 h-4 text-green-500 mx-auto" />
                              ) : result.platforms.bmi.searchUrl ? (
                                <a 
                                  href={result.platforms.bmi.searchUrl} 
                                  target="_blank" 
                                  rel="noopener noreferrer"
                                  className="text-xs text-blue-500 hover:underline"
                                  data-testid={`link-bmi-search-${idx}`}
                                >
                                  Verify
                                </a>
                              ) : (
                                <XCircle className="w-4 h-4 text-red-500 mx-auto" />
                              )}
                            </TableCell>
                            <TableCell className="text-center">
                              {result.platforms.ascap.found ? (
                                <CheckCircle2 className="w-4 h-4 text-green-500 mx-auto" />
                              ) : result.platforms.ascap.searchUrl ? (
                                <a 
                                  href={result.platforms.ascap.searchUrl} 
                                  target="_blank" 
                                  rel="noopener noreferrer"
                                  className="text-xs text-blue-500 hover:underline"
                                  data-testid={`link-ascap-search-${idx}`}
                                >
                                  Verify
                                </a>
                              ) : (
                                <XCircle className="w-4 h-4 text-red-500 mx-auto" />
                              )}
                            </TableCell>
                            <TableCell className="text-center">
                              {result.platforms.songview.found ? (
                                <CheckCircle2 className="w-4 h-4 text-green-500 mx-auto" />
                              ) : result.platforms.songview.searchUrl ? (
                                <a 
                                  href={result.platforms.songview.searchUrl} 
                                  target="_blank" 
                                  rel="noopener noreferrer"
                                  className="text-xs text-blue-500 hover:underline"
                                  data-testid={`link-songview-search-${idx}`}
                                >
                                  Verify
                                </a>
                              ) : (
                                <XCircle className="w-4 h-4 text-red-500 mx-auto" />
                              )}
                            </TableCell>
                            <TableCell>
                              {result.platforms.mlc.found ? (
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-1">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-green-500 shrink-0" />
                                    <a
                                      href={`https://portal.themlc.com/work/${result.platforms.mlc.workId}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-xs font-medium text-green-600 hover:underline"
                                      onClick={e => e.stopPropagation()}
                                    >
                                      {result.platforms.mlc.workId}
                                    </a>
                                  </div>
                                  {result.platforms.mlc.mlcTitle && (
                                    <p className="text-[10px] text-muted-foreground truncate max-w-[140px]" title={result.platforms.mlc.mlcTitle}>
                                      {result.platforms.mlc.mlcTitle}
                                    </p>
                                  )}
                                  {result.platforms.mlc.iswc && (
                                    <p className="font-mono text-[9px] text-muted-foreground/70">{result.platforms.mlc.iswc}</p>
                                  )}
                                  {result.platforms.mlc.publishers && result.platforms.mlc.publishers.length > 0 && (
                                    <div className="text-[10px] text-muted-foreground space-y-0.5">
                                      {result.platforms.mlc.publishers.slice(0, 3).map((p, pi) => (
                                        <div key={pi}>
                                          {p.name}{p.share != null ? ` ${p.share}%` : ''}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                  {result.platforms.mlc.sdRegistered === false && (
                                    <p className="text-[10px] text-muted-foreground italic">SD not registered</p>
                                  )}
                                </div>
                              ) : (
                                <div className="flex items-center gap-1">
                                  <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                                  <span className="text-[10px] text-muted-foreground">Not found</span>
                                </div>
                              )}
                            </TableCell>
                            <TableCell>
                              {result.collectionGaps.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {result.collectionGaps.map((gap, i) => (
                                    <Badge key={i} variant="outline" className="text-xs">
                                      {gap}
                                    </Badge>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-green-600 text-sm">No gaps</span>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            </>
          ) : (
            <Card>
              <CardContent className="py-12 text-center">
                <FileText className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
                <h3 className="font-semibold">No Audit Results</h3>
                <p className="text-muted-foreground">
                  Add works and run an audit to see results here
                </p>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
