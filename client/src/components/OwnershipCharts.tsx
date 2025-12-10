import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from "recharts";
import type { Composition } from "@shared/schema";

interface OwnershipChartsProps {
  compositions: Composition[];
}

const STATUS_COLORS = {
  complete: "hsl(var(--chart-2))",
  insufficient: "hsl(var(--chart-4))",
  conflict: "hsl(var(--chart-1))",
};

const RIGHTS_COLORS = {
  mechanical: "hsl(var(--chart-3))",
  performance: "hsl(var(--chart-2))",
  sync: "hsl(var(--chart-5))",
};

export default function OwnershipCharts({ compositions }: OwnershipChartsProps) {
  const statusData = [
    { name: "Complete", value: compositions.filter(c => c.ownershipStatus === "complete").length, color: STATUS_COLORS.complete },
    { name: "Insufficient", value: compositions.filter(c => c.ownershipStatus === "insufficient").length, color: STATUS_COLORS.insufficient },
    { name: "Conflict", value: compositions.filter(c => c.ownershipStatus === "conflict").length, color: STATUS_COLORS.conflict },
  ].filter(d => d.value > 0);

  const avgMechanical = compositions.length > 0 
    ? Math.round(compositions.reduce((sum, c) => sum + c.mechanicalRights, 0) / compositions.length)
    : 0;
  const avgPerformance = compositions.length > 0
    ? Math.round(compositions.reduce((sum, c) => sum + c.performanceRights, 0) / compositions.length)
    : 0;
  const avgSync = compositions.length > 0
    ? Math.round(compositions.reduce((sum, c) => sum + c.synchronizationRights, 0) / compositions.length)
    : 0;

  const rightsData = [
    { name: "Mechanical", value: avgMechanical, fill: RIGHTS_COLORS.mechanical },
    { name: "Performance", value: avgPerformance, fill: RIGHTS_COLORS.performance },
    { name: "Sync", value: avgSync, fill: RIGHTS_COLORS.sync },
  ];

  const topSongsByRights = compositions
    .map(c => ({
      title: c.title.length > 20 ? c.title.substring(0, 20) + "..." : c.title,
      mechanical: c.mechanicalRights,
      performance: c.performanceRights,
      sync: c.synchronizationRights,
    }))
    .slice(0, 5);

  if (compositions.length === 0) {
    return (
      <Card>
        <CardContent className="pt-6 text-center text-muted-foreground">
          No data available. Sync your YouTube catalog to see charts.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Ownership Status Distribution</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                  label={({ name, value }) => `${name}: ${value}`}
                >
                  {statusData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Average Rights Ownership (%)</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rightsData} layout="vertical">
                <XAxis type="number" domain={[0, 100]} />
                <YAxis type="category" dataKey="name" width={100} />
                <Tooltip formatter={(value) => `${value}%`} />
                <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                  {rightsData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {topSongsByRights.length > 0 && (
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Rights Breakdown by Song</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topSongsByRights}>
                  <XAxis dataKey="title" tick={{ fontSize: 12 }} />
                  <YAxis domain={[0, 100]} />
                  <Tooltip formatter={(value) => `${value}%`} />
                  <Legend />
                  <Bar dataKey="mechanical" name="Mechanical" fill={RIGHTS_COLORS.mechanical} />
                  <Bar dataKey="performance" name="Performance" fill={RIGHTS_COLORS.performance} />
                  <Bar dataKey="sync" name="Sync" fill={RIGHTS_COLORS.sync} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
