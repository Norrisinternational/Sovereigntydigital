import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, Building2, Music, Loader2, AlertCircle } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export default function MLCSearch() {
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState('');

  const { data, isLoading, isError } = useQuery({
    queryKey: ['mlc-search', submitted],
    queryFn: async () => {
      if (!submitted) return null;
      const res = await fetch(`/api/mlc/search?q=${encodeURIComponent(submitted)}`);
      if (!res.ok) throw new Error('Search failed');
      return res.json();
    },
    enabled: !!submitted,
  });

  const handleSubmit = () => {
    if (query.trim()) setSubmitted(query.trim());
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6" data-testid="page-mlc-search">
      <div>
        <h1 className="text-2xl font-bold">Global MLC Search</h1>
        <p className="text-muted-foreground mt-1">
          Search the full MLC repertoire — not limited to Sovereignty Digital's catalog
        </p>
      </div>

      <div className="flex gap-2">
        <Input
          placeholder="Search by title..."
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleSubmit()}
          className="max-w-md"
          data-testid="input-mlc-query"
        />
        <Button onClick={handleSubmit} disabled={!query.trim() || isLoading} data-testid="button-mlc-search">
          <Search className="w-4 h-4 mr-2" />
          Search
        </Button>
      </div>

      {isLoading && (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" />
          Searching MLC database...
        </div>
      )}

      {isError && (
        <div className="flex items-center gap-2 text-destructive">
          <AlertCircle className="w-4 h-4" />
          Search failed. Check MLC connection.
        </div>
      )}

      {data && (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground" data-testid="text-mlc-result-count">
            {data.totalResults.toLocaleString()} total result{data.totalResults !== 1 ? 's' : ''} in MLC
            {data.sdRegisteredCount > 0 && (
              <span className="text-ownership-complete ml-2">
                — {data.sdRegisteredCount} registered under Sovereignty Digital
              </span>
            )}
          </p>
          {data.works.length === 0 && (
            <div className="py-8 text-center text-muted-foreground">
              <Music className="w-8 h-8 mx-auto mb-2 opacity-40" />
              <p>No works found in MLC database for "{submitted}"</p>
            </div>
          )}
          {data.works.map((work: any, idx: number) => (
            <Card key={idx} data-testid={`card-mlc-work-${idx}`}>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2 flex-wrap">
                  <Music className="w-4 h-4 shrink-0" />
                  {work.title || <span className="text-muted-foreground italic">Title not available (non-SD work)</span>}
                  <span className="font-mono text-xs text-muted-foreground ml-auto">{work.mlcSongCode}</span>
                  {work.sdRegistered && (
                    <Badge variant="default" className="text-xs">SD</Badge>
                  )}
                </CardTitle>
              </CardHeader>
              {work.sdRegistered && (
                <CardContent className="space-y-3 text-sm">
                  <div className="grid grid-cols-2 gap-4">
                    {work.iswc && (
                      <div>
                        <span className="text-muted-foreground">ISWC: </span>
                        <span className="font-mono">{work.iswc}</span>
                      </div>
                    )}
                    {work.artists && (
                      <div>
                        <span className="text-muted-foreground">Artists: </span>
                        {work.artists}
                      </div>
                    )}
                  </div>
                  {work.writers?.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {work.writers.map((w: string, i: number) => (
                        <Badge key={i} variant="secondary" className="text-xs">{w}</Badge>
                      ))}
                    </div>
                  )}
                  {work.publishers?.length > 0 && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <Building2 className="w-3 h-3 text-muted-foreground shrink-0" />
                      {work.publishers.map((p: any, i: number) => {
                        const isSD = p.name?.toLowerCase().includes('sovereignty');
                        return (
                          <Badge key={i} variant={isSD ? 'default' : 'outline'} className="text-xs">
                            {p.name}{p.share !== undefined ? ` ${p.share}%` : ''}
                          </Badge>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
