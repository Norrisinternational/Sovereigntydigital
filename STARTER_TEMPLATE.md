# Starter Template - Music Royalty Tracking App

A minimal boilerplate to build a music rights management platform.

---

## 1. Project Setup

```bash
# Create new project
npm create vite@latest my-royalty-app -- --template react-ts
cd my-royalty-app

# Install core dependencies
npm install express drizzle-orm @neondatabase/serverless zod
npm install @tanstack/react-query wouter react-hook-form @hookform/resolvers
npm install googleapis @coinbase/coinbase-sdk

# Dev dependencies
npm install -D tsx typescript @types/express @types/node drizzle-kit esbuild
```

---

## 2. Database Schema (shared/schema.ts)

```typescript
import { sql } from "drizzle-orm";
import { pgTable, text, varchar, real, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Songs/Compositions
export const compositions = pgTable("compositions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  ytAssetId: text("yt_asset_id").unique(),
  iswc: text("iswc"),
  writers: text("writers").array(),
  mechanicalRights: real("mechanical_rights").notNull().default(0),
  performanceRights: real("performance_rights").notNull().default(0),
  synchronizationRights: real("synchronization_rights").notNull().default(0),
  ownershipStatus: text("ownership_status").notNull().default("incomplete"),
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
});

// Rights holders/Publishers
export const claimers = pgTable("claimers", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  compositionId: varchar("composition_id").notNull().references(() => compositions.id),
  name: text("name").notNull(),
  mechanicalRights: real("mechanical_rights").default(0),
  performanceRights: real("performance_rights").default(0),
  synchronizationRights: real("synchronization_rights").default(0),
  walletAddress: text("wallet_address"),
});

// Insert schemas
export const insertCompositionSchema = createInsertSchema(compositions).omit({
  id: true,
  createdAt: true,
});

export const insertClaimerSchema = createInsertSchema(claimers).omit({
  id: true,
});

// Types
export type Composition = typeof compositions.$inferSelect;
export type InsertComposition = z.infer<typeof insertCompositionSchema>;
export type Claimer = typeof claimers.$inferSelect;
export type InsertClaimer = z.infer<typeof insertClaimerSchema>;
```

---

## 3. Database Connection (server/db.ts)

```typescript
import { Pool, neonConfig } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-serverless';
import ws from "ws";
import * as schema from "../shared/schema";

neonConfig.webSocketConstructor = ws;

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL must be set");
}

export const pool = new Pool({ connectionString: process.env.DATABASE_URL });
export const db = drizzle({ client: pool, schema });
```

---

## 4. Storage Layer (server/storage.ts)

```typescript
import { db } from "./db";
import { compositions, claimers } from "../shared/schema";
import { eq } from "drizzle-orm";
import type { Composition, InsertComposition, Claimer, InsertClaimer } from "../shared/schema";

export const storage = {
  // Compositions
  async getCompositions(): Promise<Composition[]> {
    return db.select().from(compositions);
  },

  async getComposition(id: string): Promise<Composition | undefined> {
    const [result] = await db.select().from(compositions).where(eq(compositions.id, id));
    return result;
  },

  async createComposition(data: InsertComposition): Promise<Composition> {
    const [result] = await db.insert(compositions).values(data).returning();
    return result;
  },

  async updateComposition(id: string, data: Partial<InsertComposition>): Promise<Composition | undefined> {
    const [result] = await db.update(compositions).set(data).where(eq(compositions.id, id)).returning();
    return result;
  },

  // Claimers
  async getClaimers(compositionId: string): Promise<Claimer[]> {
    return db.select().from(claimers).where(eq(claimers.compositionId, compositionId));
  },

  async createClaimer(data: InsertClaimer): Promise<Claimer> {
    const [result] = await db.insert(claimers).values(data).returning();
    return result;
  },
};
```

---

## 5. Express Server (server/index.ts)

```typescript
import express from "express";
import { storage } from "./storage";
import { insertCompositionSchema, insertClaimerSchema } from "../shared/schema";

const app = express();
app.use(express.json());

// Get all compositions
app.get("/api/compositions", async (req, res) => {
  const data = await storage.getCompositions();
  res.json(data);
});

// Get single composition
app.get("/api/compositions/:id", async (req, res) => {
  const data = await storage.getComposition(req.params.id);
  if (!data) return res.status(404).json({ error: "Not found" });
  res.json(data);
});

// Create composition
app.post("/api/compositions", async (req, res) => {
  const parsed = insertCompositionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error });
  const data = await storage.createComposition(parsed.data);
  res.status(201).json(data);
});

// Get claimers for composition
app.get("/api/compositions/:id/claimers", async (req, res) => {
  const data = await storage.getClaimers(req.params.id);
  res.json(data);
});

// Add claimer
app.post("/api/compositions/:id/claimers", async (req, res) => {
  const parsed = insertClaimerSchema.safeParse({
    ...req.body,
    compositionId: req.params.id,
  });
  if (!parsed.success) return res.status(400).json({ error: parsed.error });
  const data = await storage.createClaimer(parsed.data);
  res.status(201).json(data);
});

const port = parseInt(process.env.PORT || "5000");
app.listen(port, "0.0.0.0", () => {
  console.log(`Server running on port ${port}`);
});
```

---

## 6. React Query Setup (client/src/lib/queryClient.ts)

```typescript
import { QueryClient } from "@tanstack/react-query";

export async function apiRequest(method: string, url: string, data?: unknown) {
  const res = await fetch(url, {
    method,
    headers: data ? { "Content-Type": "application/json" } : {},
    body: data ? JSON.stringify(data) : undefined,
  });
  if (!res.ok) throw new Error(await res.text());
  return res;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: async ({ queryKey }) => {
        const res = await fetch(queryKey[0] as string);
        if (!res.ok) throw new Error(await res.text());
        return res.json();
      },
      staleTime: 5 * 60 * 1000,
    },
  },
});
```

---

## 7. React App (client/src/App.tsx)

```tsx
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import { Switch, Route } from "wouter";
import Dashboard from "./pages/Dashboard";
import SongDetail from "./pages/SongDetail";

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <div className="min-h-screen bg-background">
        <Switch>
          <Route path="/" component={Dashboard} />
          <Route path="/song/:id" component={SongDetail} />
        </Switch>
      </div>
    </QueryClientProvider>
  );
}

export default App;
```

---

## 8. Dashboard Page (client/src/pages/Dashboard.tsx)

```tsx
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import type { Composition } from "@shared/schema";

export default function Dashboard() {
  const { data: compositions, isLoading } = useQuery<Composition[]>({
    queryKey: ["/api/compositions"],
  });

  if (isLoading) return <div>Loading...</div>;

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">Song Catalog</h1>
      <div className="grid gap-4">
        {compositions?.map((song) => (
          <Link key={song.id} href={`/song/${song.id}`}>
            <div className="p-4 border rounded-lg hover:bg-gray-50 cursor-pointer">
              <h2 className="font-semibold">{song.title}</h2>
              <div className="text-sm text-gray-600">
                Mech: {song.mechanicalRights}% | 
                Perf: {song.performanceRights}% | 
                Sync: {song.synchronizationRights}%
              </div>
              <span className={`text-xs px-2 py-1 rounded ${
                song.ownershipStatus === "complete" ? "bg-green-100" :
                song.ownershipStatus === "conflict" ? "bg-red-100" : "bg-yellow-100"
              }`}>
                {song.ownershipStatus}
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
```

---

## 9. Environment Variables (.env)

```bash
DATABASE_URL=postgresql://user:password@host/database

# YouTube (optional)
GOOGLE_CLIENT_ID=your-client-id
GOOGLE_CLIENT_SECRET=your-client-secret

# Coinbase (optional)
COINBASE_CDP_API_KEY_NAME=your-key-name
COINBASE_CDP_PRIVATE_KEY=your-private-key
```

---

## 10. Drizzle Config (drizzle.config.ts)

```typescript
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  out: "./migrations",
  schema: "./shared/schema.ts",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
});
```

---

## 11. Package.json Scripts

```json
{
  "scripts": {
    "dev": "NODE_ENV=development tsx server/index.ts",
    "build": "vite build && esbuild server/index.ts --platform=node --bundle --format=esm --outdir=dist",
    "start": "NODE_ENV=production node dist/index.js",
    "db:push": "drizzle-kit push"
  }
}
```

---

## Quick Start

```bash
# 1. Set up database
export DATABASE_URL="your-postgres-url"
npm run db:push

# 2. Start development
npm run dev

# 3. Open http://localhost:5000
```

---

## Ownership Status Logic

```typescript
function calculateOwnershipStatus(mech: number, perf: number, sync: number): string {
  if (mech > 100 || perf > 100 || sync > 100) return "conflict";
  if (mech === 100 && perf === 100 && sync === 100) return "complete";
  return "insufficient";
}
```

---

## YouTube API Integration (Basic)

```typescript
import { google } from "googleapis";

const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  "http://localhost:5000/api/youtube/callback"
);

// Get auth URL
app.get("/api/youtube/auth-url", (req, res) => {
  const url = oauth2Client.generateAuthUrl({
    access_type: "offline",
    scope: ["https://www.googleapis.com/auth/youtubepartner"],
  });
  res.json({ url });
});

// Handle callback
app.get("/api/youtube/callback", async (req, res) => {
  const { code } = req.query;
  const { tokens } = await oauth2Client.getToken(code as string);
  oauth2Client.setCredentials(tokens);
  // Save tokens to database...
  res.redirect("/");
});

// Search YouTube assets
app.get("/api/youtube/search", async (req, res) => {
  const partner = google.youtubePartner({ version: "v1", auth: oauth2Client });
  const result = await partner.assets.list({
    q: req.query.q as string,
  });
  res.json(result.data);
});
```

---

This template gives you the foundation. Add features incrementally:
1. Start with basic CRUD
2. Add YouTube integration
3. Add territory tracking
4. Add blockchain payments
