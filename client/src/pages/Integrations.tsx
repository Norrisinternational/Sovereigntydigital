import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  Search, 
  ExternalLink, 
  Loader2, 
  Music, 
  Users, 
  FileText,
  CheckCircle2,
  AlertCircle,
  Database,
  Link as LinkIcon
} from "lucide-react";

interface MLCResult {
  mlcSongCode?: string;
  title?: string | null;
  iswc?: string | null;
  writers?: string[];
  sdRegistered?: boolean;
}

interface SearchResponse {
  mlc: {
    results: MLCResult[];
    count: number;
    source: string;
    status: string;
  };
  bmi: {
    searchUrl: string;
    source: string;
    status: string;
    message: string;
  };
  ascap: {
    searchUrl: string;
    source: string;
    status: string;
    message: string;
  };
  songview: {
    searchUrl: string;
    source: string;
    status: string;
    message: string;
  };
}

interface MLCWorkDetails {
  mlcSongCode?: string;
  title?: string;
  iswc?: string;
  artists?: string;
  writers?: string[];
  publishers?: { name: string; share?: number }[];
  alternateTitles?: string[];
}

export default function Integrations() {
  const [searchQuery, setSearchQuery] = useState("");
  const [writerQuery, setWriterQuery] = useState("");
  const [selectedWork, setSelectedWork] = useState<MLCResult | null>(null);
  const [workDetails, setWorkDetails] = useState<MLCWorkDetails | null>(null);

  const searchMutation = useMutation({
    mutationFn: async ({ title, writers }: { title: string; writers?: string[] }): Promise<SearchResponse> => {
      const response = await apiRequest("POST", "/api/search/all", { title, writers });
      return response.json();
    },
  });

  const workDetailsMutation = useMutation({
    mutationFn: async (mlcSongCode: string): Promise<MLCWorkDetails> => {
      const response = await fetch(`/api/search/mlc/work/${mlcSongCode}`);
      if (!response.ok) throw new Error("Failed to fetch work details");
      return response.json();
    },
    onSuccess: (data) => {
      setWorkDetails(data);
    },
  });

  const handleSearch = () => {
    if (searchQuery.trim()) {
      setWorkDetails(null);
      setSelectedWork(null);
      const writers = writerQuery.trim() ? writerQuery.split(',').map(w => w.trim()).filter(Boolean) : undefined;
      searchMutation.mutate({ title: searchQuery.trim(), writers });
    }
  };

  const handleViewDetails = (result: MLCResult) => {
    setSelectedWork(result);
    if (result.mlcSongCode) {
      workDetailsMutation.mutate(result.mlcSongCode);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Music Rights Databases</h1>
        <p className="text-muted-foreground mt-1">
          Search across MLC, BMI, ASCAP, and Songview to find ownership information
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <Card className="hover-elevate">
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <Database className="w-5 h-5 text-blue-500" />
              <CardTitle className="text-sm font-medium">MLC</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Mechanical Licensing Collective</p>
            <Badge variant="outline" className="mt-2 text-xs">API Connected</Badge>
          </CardContent>
        </Card>

        <Card className="hover-elevate">
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <Database className="w-5 h-5 text-green-500" />
              <CardTitle className="text-sm font-medium">BMI</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Broadcast Music, Inc.</p>
            <Badge variant="secondary" className="mt-2 text-xs">Manual Search</Badge>
          </CardContent>
        </Card>

        <Card className="hover-elevate">
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <Database className="w-5 h-5 text-orange-500" />
              <CardTitle className="text-sm font-medium">ASCAP</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">ACE Repertory</p>
            <Badge variant="secondary" className="mt-2 text-xs">Manual Search</Badge>
          </CardContent>
        </Card>

        <Card className="hover-elevate">
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <LinkIcon className="w-5 h-5 text-purple-500" />
              <CardTitle className="text-sm font-medium">Songview</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">ASCAP + BMI Combined</p>
            <Badge variant="secondary" className="mt-2 text-xs">Manual Search</Badge>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Search className="w-5 h-5" />
            Search All Databases
          </CardTitle>
          <CardDescription>
            Enter a song title to search across all connected music rights databases
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-3">
            <div className="flex gap-2">
              <Input
                placeholder="Song title (e.g., 'Shape of You')"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                data-testid="input-integration-search"
                className="flex-1"
              />
              <Button 
                onClick={handleSearch} 
                disabled={searchMutation.isPending || !searchQuery.trim()}
                data-testid="button-integration-search"
              >
                {searchMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                ) : (
                  <Search className="w-4 h-4 mr-2" />
                )}
                Search
              </Button>
            </div>
            <div className="flex gap-2 items-center">
              <Input
                placeholder="Writer name (required for MLC, e.g., 'Ed Sheeran')"
                value={writerQuery}
                onChange={(e) => setWriterQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                data-testid="input-integration-writer"
                className="flex-1"
              />
              <span className="text-xs text-muted-foreground whitespace-nowrap">Required for MLC</span>
            </div>
          </div>

          {searchMutation.data && (
            <Tabs defaultValue="mlc" className="w-full">
              <TabsList className="grid w-full grid-cols-4">
                <TabsTrigger value="mlc" className="gap-1" data-testid="tab-mlc">
                  MLC
                  <Badge variant="secondary" className="ml-1">
                    {searchMutation.data.mlc.count}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger value="bmi" data-testid="tab-bmi">BMI</TabsTrigger>
                <TabsTrigger value="ascap" data-testid="tab-ascap">ASCAP</TabsTrigger>
                <TabsTrigger value="songview" data-testid="tab-songview">Songview</TabsTrigger>
              </TabsList>

              <TabsContent value="mlc" className="space-y-3 mt-4">
                <div className="p-3 bg-muted rounded-md text-sm">
                  <p className="font-medium">MLC Public Search API</p>
                  <p className="text-muted-foreground text-xs mt-1">
                    Searches the Mechanical Licensing Collective database for song registrations and ownership shares.
                    {searchMutation.data.mlc.count === 0 && (
                      <span className="block mt-1 text-yellow-600 dark:text-yellow-400">
                        Note: MLC search requires both a song title AND a writer name. Please enter a writer name above to search MLC.
                      </span>
                    )}
                  </p>
                </div>

                {searchMutation.data.mlc.count === 0 ? (
                  <Card>
                    <CardContent className="pt-6 text-center text-muted-foreground">
                      <FileText className="w-12 h-12 mx-auto mb-2 opacity-50" />
                      <p>No results found in MLC database</p>
                      <p className="text-sm mt-1">Try a different search term or check other platforms</p>
                    </CardContent>
                  </Card>
                ) : (
                  searchMutation.data.mlc.results.map((result, index) => (
                    <Card key={result.mlcSongCode || index} className="hover-elevate cursor-pointer">
                      <CardContent className="pt-4">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <Music className="w-4 h-4 text-primary shrink-0" />
                              <span className="font-medium">
                                {result.title || result.mlcSongCode || "Untitled"}
                              </span>
                              {!result.title && (
                                <Badge variant="outline" className="text-xs text-amber-600 border-amber-500">
                                  SD not publisher
                                </Badge>
                              )}
                            </div>
                            {result.writers && result.writers.length > 0 && (
                              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                <Users className="w-3 h-3" />
                                <span>{result.writers.join(", ")}</span>
                              </div>
                            )}
                            <div className="flex gap-2 mt-2">
                              {result.mlcSongCode && (
                                <Badge variant="outline" className="text-xs">
                                  MLC: {result.mlcSongCode}
                                </Badge>
                              )}
                              {result.iswc && (
                                <Badge variant="outline" className="text-xs">
                                  ISWC: {result.iswc}
                                </Badge>
                              )}
                            </div>
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleViewDetails(result)}
                            disabled={workDetailsMutation.isPending}
                            data-testid={`button-view-mlc-details-${index}`}
                          >
                            {workDetailsMutation.isPending && selectedWork?.mlcSongCode === result.mlcSongCode ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              "View Details"
                            )}
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))
                )}

                {workDetails && selectedWork && (
                  <Card className="border-primary">
                    <CardHeader>
                      <CardTitle className="text-lg flex items-center gap-2">
                        <CheckCircle2 className="w-5 h-5 text-green-500" />
                        {workDetails.title}
                      </CardTitle>
                      <CardDescription>Full MLC Work Details</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <div className="text-sm font-medium text-muted-foreground">MLC Song Code</div>
                          <div className="font-mono">{workDetails.mlcSongCode || "N/A"}</div>
                        </div>
                        <div>
                          <div className="text-sm font-medium text-muted-foreground">ISWC</div>
                          <div className="font-mono">{workDetails.iswc || "N/A"}</div>
                        </div>
                      </div>

                      {workDetails.artists && (
                        <div>
                          <div className="text-sm font-medium text-muted-foreground mb-1">Artists</div>
                          <div>{workDetails.artists}</div>
                        </div>
                      )}

                      {workDetails.writers && workDetails.writers.length > 0 && (
                        <div>
                          <div className="text-sm font-medium text-muted-foreground mb-1">Writers</div>
                          <div className="flex flex-wrap gap-1">
                            {workDetails.writers.map((writer, i) => (
                              <Badge key={i} variant="secondary">{writer}</Badge>
                            ))}
                          </div>
                        </div>
                      )}

                      {workDetails.publishers && workDetails.publishers.length > 0 && (
                        <div>
                          <div className="text-sm font-medium text-muted-foreground mb-1">Publishers</div>
                          <div className="space-y-1">
                            {workDetails.publishers.map((pub, i) => (
                              <div key={i} className="flex justify-between text-sm">
                                <span>{pub.name}</span>
                                {pub.share && <span className="text-muted-foreground">{pub.share}%</span>}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {workDetails.alternateTitles && workDetails.alternateTitles.length > 0 && (
                        <div>
                          <div className="text-sm font-medium text-muted-foreground mb-1">Alternate Titles</div>
                          <div className="text-sm text-muted-foreground">
                            {workDetails.alternateTitles.join(", ")}
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )}
              </TabsContent>

              <TabsContent value="bmi" className="mt-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Database className="w-5 h-5 text-green-500" />
                      BMI Repertoire
                    </CardTitle>
                    <CardDescription>
                      {searchMutation.data.bmi.message}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground mb-4">
                      BMI does not offer a public API. Click below to search their online repertoire directly.
                    </p>
                    <Button
                      variant="default"
                      className="w-full justify-between"
                      onClick={() => window.open(searchMutation.data.bmi.searchUrl, "_blank")}
                      data-testid="button-open-bmi"
                    >
                      <span>Search "{searchQuery}" on BMI</span>
                      <ExternalLink className="w-4 h-4" />
                    </Button>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="ascap" className="mt-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Database className="w-5 h-5 text-orange-500" />
                      ASCAP ACE Repertory
                    </CardTitle>
                    <CardDescription>
                      {searchMutation.data.ascap.message}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground mb-4">
                      ASCAP does not offer a public API. Click below to search their ACE database directly.
                    </p>
                    <Button
                      variant="default"
                      className="w-full justify-between"
                      onClick={() => window.open(searchMutation.data.ascap.searchUrl, "_blank")}
                      data-testid="button-open-ascap"
                    >
                      <span>Search "{searchQuery}" on ASCAP</span>
                      <ExternalLink className="w-4 h-4" />
                    </Button>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="songview" className="mt-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <LinkIcon className="w-5 h-5 text-purple-500" />
                      Songview (ASCAP + BMI)
                    </CardTitle>
                    <CardDescription>
                      {searchMutation.data.songview.message}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground mb-4">
                      Songview combines data from both ASCAP and BMI, showing reconciled ownership information across both PROs.
                    </p>
                    <Button
                      variant="default"
                      className="w-full justify-between"
                      onClick={() => window.open(searchMutation.data.songview.searchUrl, "_blank")}
                      data-testid="button-open-songview"
                    >
                      <span>Search "{searchQuery}" on Songview</span>
                      <ExternalLink className="w-4 h-4" />
                    </Button>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          )}

          {!searchMutation.data && !searchMutation.isPending && (
            <div className="text-center py-8 text-muted-foreground">
              <Search className="w-12 h-12 mx-auto mb-4 opacity-30" />
              <p>Enter a song title above to search across all databases</p>
            </div>
          )}

          {searchMutation.error && (
            <Card className="border-destructive">
              <CardContent className="pt-6 text-center text-destructive">
                <AlertCircle className="w-12 h-12 mx-auto mb-2" />
                <p>Search failed. Please try again.</p>
              </CardContent>
            </Card>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
