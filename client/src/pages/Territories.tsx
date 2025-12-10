import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Globe, MapPin, CheckCircle2, AlertTriangle, MinusCircle } from "lucide-react";
import type { Composition } from "@shared/schema";

const REGIONS = [
  { code: "NA", name: "North America", countries: ["US", "CA", "MX"] },
  { code: "EU", name: "Europe", countries: ["GB", "DE", "FR", "ES", "IT", "NL", "SE", "NO", "DK", "FI", "AT", "CH", "BE", "IE", "PT", "PL"] },
  { code: "APAC", name: "Asia Pacific", countries: ["JP", "AU", "NZ", "KR", "CN", "IN", "SG", "HK", "TW", "TH", "PH", "MY", "ID", "VN"] },
  { code: "LATAM", name: "Latin America", countries: ["BR", "AR", "CL", "CO", "PE", "VE", "EC", "UY", "PY", "BO"] },
  { code: "MEA", name: "Middle East & Africa", countries: ["ZA", "AE", "SA", "EG", "NG", "KE", "IL", "TR"] },
];

const COUNTRY_NAMES: Record<string, string> = {
  US: "United States", CA: "Canada", MX: "Mexico", GB: "United Kingdom", DE: "Germany",
  FR: "France", ES: "Spain", IT: "Italy", NL: "Netherlands", SE: "Sweden", NO: "Norway",
  DK: "Denmark", FI: "Finland", AT: "Austria", CH: "Switzerland", BE: "Belgium", IE: "Ireland",
  PT: "Portugal", PL: "Poland", JP: "Japan", AU: "Australia", NZ: "New Zealand", KR: "South Korea",
  CN: "China", IN: "India", SG: "Singapore", HK: "Hong Kong", TW: "Taiwan", TH: "Thailand",
  PH: "Philippines", MY: "Malaysia", ID: "Indonesia", VN: "Vietnam", BR: "Brazil", AR: "Argentina",
  CL: "Chile", CO: "Colombia", PE: "Peru", VE: "Venezuela", EC: "Ecuador", UY: "Uruguay",
  PY: "Paraguay", BO: "Bolivia", ZA: "South Africa", AE: "UAE", SA: "Saudi Arabia", EG: "Egypt",
  NG: "Nigeria", KE: "Kenya", IL: "Israel", TR: "Turkey",
};

export default function Territories() {
  const [selectedRegion, setSelectedRegion] = useState<string | null>(null);

  const { data: compositions = [], isLoading } = useQuery<Composition[]>({
    queryKey: ['/api/compositions'],
  });

  const totalSongs = compositions.length;
  const complete = compositions.filter(c => c.ownershipStatus === "complete").length;
  const conflicts = compositions.filter(c => c.ownershipStatus === "conflict").length;
  const insufficient = compositions.filter(c => c.ownershipStatus === "insufficient").length;

  const getRegionStats = (regionCode: string) => {
    return {
      songs: totalSongs,
      complete: complete,
      conflicts: conflicts,
      insufficient: insufficient,
    };
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-muted-foreground">Loading territory data...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Territory Map</h1>
        <p className="text-muted-foreground mt-1">
          Global view of your music rights ownership by region
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
        {REGIONS.map((region) => {
          const stats = getRegionStats(region.code);
          const hasConflicts = stats.conflicts > 0;
          const hasInsufficient = stats.insufficient > 0;
          
          return (
            <Card 
              key={region.code} 
              className={`cursor-pointer hover-elevate ${selectedRegion === region.code ? 'ring-2 ring-primary' : ''}`}
              onClick={() => setSelectedRegion(selectedRegion === region.code ? null : region.code)}
              data-testid={`card-region-${region.code.toLowerCase()}`}
            >
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <Globe className="w-5 h-5 text-muted-foreground" />
                  {hasConflicts ? (
                    <Badge variant="destructive" className="text-xs">Conflicts</Badge>
                  ) : hasInsufficient ? (
                    <Badge variant="secondary" className="text-xs">Gaps</Badge>
                  ) : stats.complete > 0 ? (
                    <Badge className="text-xs bg-green-500/20 text-green-700 dark:text-green-400">Complete</Badge>
                  ) : null}
                </div>
                <CardTitle className="text-base">{region.name}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.songs}</div>
                <p className="text-xs text-muted-foreground">songs registered</p>
                <div className="mt-2 flex gap-2 text-xs">
                  <span className="text-green-600 dark:text-green-400">{stats.complete} complete</span>
                  {stats.conflicts > 0 && <span className="text-red-600 dark:text-red-400">{stats.conflicts} conflict</span>}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {selectedRegion && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MapPin className="w-5 h-5" />
              {REGIONS.find(r => r.code === selectedRegion)?.name} - Countries
            </CardTitle>
            <CardDescription>
              Rights collection societies and registration status by country
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {REGIONS.find(r => r.code === selectedRegion)?.countries.map((countryCode) => (
                <div 
                  key={countryCode}
                  className="p-3 rounded-md bg-muted/50 hover-elevate"
                  data-testid={`country-${countryCode.toLowerCase()}`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-medium text-sm">{COUNTRY_NAMES[countryCode] || countryCode}</span>
                    <CheckCircle2 className="w-4 h-4 text-green-500" />
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {totalSongs} songs registered
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="overview" className="w-full">
        <TabsList>
          <TabsTrigger value="overview" data-testid="tab-territory-overview">Overview</TabsTrigger>
          <TabsTrigger value="societies" data-testid="tab-societies">Collection Societies</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Global Rights Summary</CardTitle>
              <CardDescription>
                Aggregate ownership status across all territories
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="flex items-center gap-4 p-4 rounded-lg bg-green-500/10">
                  <CheckCircle2 className="w-10 h-10 text-green-500" />
                  <div>
                    <div className="text-2xl font-bold text-green-700 dark:text-green-400">{complete}</div>
                    <div className="text-sm text-muted-foreground">Complete Claims</div>
                  </div>
                </div>
                <div className="flex items-center gap-4 p-4 rounded-lg bg-red-500/10">
                  <AlertTriangle className="w-10 h-10 text-red-500" />
                  <div>
                    <div className="text-2xl font-bold text-red-700 dark:text-red-400">{conflicts}</div>
                    <div className="text-sm text-muted-foreground">Ownership Conflicts</div>
                  </div>
                </div>
                <div className="flex items-center gap-4 p-4 rounded-lg bg-yellow-500/10">
                  <MinusCircle className="w-10 h-10 text-yellow-500" />
                  <div>
                    <div className="text-2xl font-bold text-yellow-700 dark:text-yellow-400">{insufficient}</div>
                    <div className="text-sm text-muted-foreground">Insufficient Claims</div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="societies" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Major Collection Societies</CardTitle>
              <CardDescription>
                Performance Rights Organizations (PROs) and Mechanical Rights Organizations (MROs) by region
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-lg border">
                  <h4 className="font-semibold mb-2">North America</h4>
                  <div className="space-y-1 text-sm text-muted-foreground">
                    <p>BMI, ASCAP, SESAC (Performance - US)</p>
                    <p>MLC (Mechanical - US)</p>
                    <p>SOCAN (Performance - Canada)</p>
                    <p>CMRRA (Mechanical - Canada)</p>
                  </div>
                </div>
                <div className="p-4 rounded-lg border">
                  <h4 className="font-semibold mb-2">Europe</h4>
                  <div className="space-y-1 text-sm text-muted-foreground">
                    <p>PRS (UK), GEMA (Germany), SACEM (France)</p>
                    <p>SGAE (Spain), SIAE (Italy)</p>
                    <p>MCPS (Mechanical - UK)</p>
                  </div>
                </div>
                <div className="p-4 rounded-lg border">
                  <h4 className="font-semibold mb-2">Asia Pacific</h4>
                  <div className="space-y-1 text-sm text-muted-foreground">
                    <p>JASRAC (Japan), APRA AMCOS (Australia)</p>
                    <p>KOMCA (South Korea), CASH (Hong Kong)</p>
                  </div>
                </div>
                <div className="p-4 rounded-lg border">
                  <h4 className="font-semibold mb-2">Latin America</h4>
                  <div className="space-y-1 text-sm text-muted-foreground">
                    <p>ECAD/UBC (Brazil), SADAIC (Argentina)</p>
                    <p>SCD (Chile), ACINPRO (Colombia)</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
