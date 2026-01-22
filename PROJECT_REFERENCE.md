# Sovereignty Digital Royalty Platform - Technical Reference

## Project Structure

```
├── client/                    # Frontend React app
│   └── src/
│       ├── components/        # UI components
│       │   └── ui/           # shadcn/ui components
│       ├── hooks/            # Custom React hooks
│       ├── lib/              # Utilities (queryClient, utils)
│       └── pages/            # Route pages
├── server/                    # Backend Express API
│   ├── index.ts              # App entry point
│   ├── routes.ts             # API endpoints
│   ├── storage.ts            # Database abstraction layer
│   ├── db.ts                 # PostgreSQL connection
│   ├── youtube.ts            # YouTube CMS API integration
│   ├── coinbase.ts           # Coinbase blockchain integration
│   ├── mlc.ts                # MLC API integration
│   └── songview.ts           # Songview API integration
├── shared/
│   └── schema.ts             # Database schema & types
├── package.json
├── vite.config.ts
├── tailwind.config.ts
└── drizzle.config.ts
```

## Tech Stack

### Frontend
- **React 18** with TypeScript
- **Vite** for bundling
- **Tailwind CSS** for styling
- **shadcn/ui** (Radix UI primitives)
- **TanStack Query** for server state
- **Wouter** for routing
- **react-hook-form** with Zod validation

### Backend
- **Node.js** with Express
- **TypeScript**
- **Drizzle ORM** for database
- **PostgreSQL** (Neon serverless)
- **Zod** for request validation

### External APIs
- YouTube Content ID API
- Coinbase Platform SDK
- MLC, BMI, ASCAP, Songview APIs

---

## Database Schema (shared/schema.ts)

```typescript
import { sql } from "drizzle-orm";
import { pgTable, text, varchar, real, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Users table
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

// Compositions (songs) table
export const compositions = pgTable("compositions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  ytAssetId: text("yt_asset_id").notNull().unique(),
  title: text("title").notNull(),
  iswc: text("iswc"),
  hfaCode: text("hfa_code"),
  writers: text("writers").array(),
  mechanicalRights: real("mechanical_rights").notNull(),
  performanceRights: real("performance_rights").notNull(),
  synchronizationRights: real("synchronization_rights").notNull(),
  ownershipStatus: text("ownership_status").notNull(),
  bmiStatus: text("bmi_status"),
  bmiVerifiedAt: timestamp("bmi_verified_at"),
  bmiNotes: text("bmi_notes"),
  ascapStatus: text("ascap_status"),
  ascapVerifiedAt: timestamp("ascap_verified_at"),
  ascapNotes: text("ascap_notes"),
  songviewStatus: text("songview_status"),
  songviewVerifiedAt: timestamp("songview_verified_at"),
  songviewNotes: text("songview_notes"),
  mlcStatus: text("mlc_status"),
  mlcVerifiedAt: timestamp("mlc_verified_at"),
  mlcNotes: text("mlc_notes"),
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
});

// Rights claimers (publishers, labels)
export const claimers = pgTable("claimers", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  compositionId: varchar("composition_id").notNull().references(() => compositions.id),
  name: text("name").notNull(),
  mechanicalRights: real("mechanical_rights"),
  performanceRights: real("performance_rights"),
  synchronizationRights: real("synchronization_rights"),
  walletAddress: text("wallet_address"),  // For blockchain payments
  walletId: text("wallet_id"),
});

// Territory-based ownership
export const territories = pgTable("territories", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  compositionId: varchar("composition_id").notNull().references(() => compositions.id),
  countryCode: text("country_code").notNull(),
  countryName: text("country_name").notNull(),
  mechanicalRights: real("mechanical_rights").default(0),
  performanceRights: real("performance_rights").default(0),
  synchronizationRights: real("synchronization_rights").default(0),
  status: text("status").default("active"),
});

// Settings storage (OAuth tokens, config)
export const settings = pgTable("settings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  key: text("key").notNull().unique(),
  value: text("value"),
  updatedAt: timestamp("updated_at").notNull().default(sql`now()`),
});

// Insert schemas for validation
export const insertCompositionSchema = createInsertSchema(compositions).omit({
  id: true,
  createdAt: true,
});

export const insertClaimerSchema = createInsertSchema(claimers).omit({
  id: true,
});

// TypeScript types
export type Composition = typeof compositions.$inferSelect;
export type InsertComposition = z.infer<typeof insertCompositionSchema>;
export type Claimer = typeof claimers.$inferSelect;
export type InsertClaimer = z.infer<typeof insertClaimerSchema>;
```

---

## Server Entry Point (server/index.ts)

```typescript
import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// Request logging middleware
app.use((req, res, next) => {
  const start = Date.now();
  res.on("finish", () => {
    if (req.path.startsWith("/api")) {
      log(`${req.method} ${req.path} ${res.statusCode} in ${Date.now() - start}ms`);
    }
  });
  next();
});

(async () => {
  const server = await registerRoutes(app);

  // Error handler
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    res.status(err.status || 500).json({ message: err.message });
  });

  // Vite dev server or static files
  if (app.get("env") === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const port = parseInt(process.env.PORT || '5000', 10);
  server.listen({ port, host: "0.0.0.0" }, () => {
    log(`serving on port ${port}`);
  });
})();
```

---

## Key API Endpoints (server/routes.ts)

```typescript
// Compositions CRUD
app.get("/api/compositions", async (req, res) => { ... });
app.get("/api/compositions/:id", async (req, res) => { ... });
app.post("/api/compositions", async (req, res) => { ... });
app.patch("/api/compositions/:id", async (req, res) => { ... });

// Claimers
app.get("/api/compositions/:id/claimers", async (req, res) => { ... });
app.post("/api/compositions/:id/claimers", async (req, res) => { ... });

// YouTube CMS Integration
app.get("/api/youtube/auth-url", async (req, res) => { ... });
app.get("/api/youtube/oauth-callback", async (req, res) => { ... });
app.get("/api/youtube/search", async (req, res) => { ... });
app.post("/api/youtube/import-asset", async (req, res) => { ... });
app.post("/api/compositions/:id/sync-youtube-ownership", async (req, res) => { ... });
app.get("/api/compositions/:id/youtube-ownership", async (req, res) => { ... });

// MLC Integration
app.get("/api/compositions/:id/mlc", async (req, res) => { ... });

// CSV Import
app.post("/api/import/csv", async (req, res) => { ... });

// Coinbase Blockchain
app.get("/api/coinbase/status", async (req, res) => { ... });
app.get("/api/coinbase/wallets", async (req, res) => { ... });
app.post("/api/coinbase/transfer", async (req, res) => { ... }); // dev-only
```

---

## YouTube Integration (server/youtube.ts)

```typescript
import { google } from 'googleapis';

// OAuth2 client setup
const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  redirectUri
);

// Get YouTube assets
export async function searchYouTubeAssets(params: SearchParams) {
  const partner = google.youtubePartner({ version: 'v1', auth: oauth2Client });
  const response = await partner.assets.list({
    onBehalfOfContentOwner: contentOwnerId,
    q: params.query,
    // ...
  });
  return response.data;
}

// Get ownership by territory
export async function getAssetOwnershipDetails(assetId: string) {
  const partner = google.youtubePartner({ version: 'v1', auth: oauth2Client });
  const response = await partner.ownership.get({
    assetId,
    onBehalfOfContentOwner: contentOwnerId,
  });
  return response.data;
}
```

---

## Frontend Query Client (client/src/lib/queryClient.ts)

```typescript
import { QueryClient, QueryFunction } from "@tanstack/react-query";

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || res.statusText);
  }
}

export async function apiRequest(method: string, url: string, data?: unknown) {
  const res = await fetch(url, {
    method,
    headers: data ? { "Content-Type": "application/json" } : {},
    body: data ? JSON.stringify(data) : undefined,
  });
  await throwIfResNotOk(res);
  return res;
}

const defaultQueryFn: QueryFunction = async ({ queryKey }) => {
  const res = await fetch(queryKey[0] as string);
  await throwIfResNotOk(res);
  return res.json();
};

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { queryFn: defaultQueryFn, staleTime: 5 * 60 * 1000 },
  },
});
```

---

## Frontend Data Fetching Pattern

```tsx
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";

// Fetch data
const { data, isLoading } = useQuery<Composition[]>({
  queryKey: ["/api/compositions"],
});

// Mutate data
const mutation = useMutation({
  mutationFn: async (data: InsertComposition) => {
    const res = await apiRequest("POST", "/api/compositions", data);
    return res.json();
  },
  onSuccess: () => {
    queryClient.invalidateQueries({ queryKey: ["/api/compositions"] });
  },
});
```

---

## Environment Variables Required

```bash
# Database
DATABASE_URL=postgresql://...

# YouTube OAuth
GOOGLE_CLIENT_ID=your-client-id
GOOGLE_CLIENT_SECRET=your-client-secret

# Coinbase (optional)
COINBASE_CDP_API_KEY_NAME=...
COINBASE_CDP_PRIVATE_KEY=...

# MLC API (optional)
MLC_API_USERNAME=...
MLC_API_PASSWORD=...

# Session
SESSION_SECRET=random-string
```

---

## Package.json Scripts

```json
{
  "scripts": {
    "dev": "NODE_ENV=development tsx server/index.ts",
    "build": "vite build && esbuild server/index.ts --platform=node --packages=external --bundle --format=esm --outdir=dist",
    "start": "NODE_ENV=production node dist/index.js",
    "db:push": "drizzle-kit push"
  }
}
```

---

## Key Dependencies

```json
{
  "dependencies": {
    "@coinbase/coinbase-sdk": "^0.25.0",
    "@tanstack/react-query": "^5.60.5",
    "drizzle-orm": "^0.39.1",
    "express": "^4.21.2",
    "googleapis": "^164.1.0",
    "react": "^18.3.1",
    "zod": "^3.24.2"
  }
}
```

---

## Getting Started on Replit

1. Fork or import this project
2. Set up the required secrets (Database, Google OAuth)
3. Run `npm run db:push` to create database tables
4. Run `npm run dev` to start development server
5. Connect YouTube CMS via Settings page

## Key Features

1. **YouTube CMS Integration**: Search and import assets, sync ownership data
2. **Territory Tracking**: View rights by country with visual maps
3. **Ownership Status**: Automatic conflict detection (over/under claimed)
4. **PRO Verification**: Track BMI, ASCAP, Songview, MLC status
5. **Blockchain Integration**: Coinbase SDK for wallet management and payments
6. **CSV Import**: Bulk import from PRO exports
