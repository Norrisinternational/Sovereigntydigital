# Sovereignty Digital Royalty Matching Platform

## Overview

This is a **Digital Royalty Matching Platform** designed to help music rights holders maximize global royalty collection by matching and managing song ownership data across multiple platforms (YouTube CMS, BMI, ASCAP, Songview, MLC). The platform focuses on identifying ownership conflicts, insufficient claims, and complete ownership status across mechanical, performance, and synchronization rights.

The application provides a comprehensive dashboard for tracking compositions, their associated claimers, ownership percentages across different right types, and integration with YouTube for automated asset discovery and data synchronization.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture

**Framework**: React 18+ with TypeScript using Vite as the build tool

**UI Component Strategy**: The application uses shadcn/ui components (Material Design 3 inspired) built on Radix UI primitives. This provides:
- Accessible, composable UI components
- Consistent design system with custom theming
- Pre-built complex components (dialogs, dropdowns, carousels, etc.)

**Styling Approach**: Tailwind CSS with custom CSS variables for theming
- Design system based on Material Design 3 principles
- Inter font family for data-dense interfaces
- Custom color system supporting light/dark modes
- Spacing primitives (2, 4, 6, 8 units) for consistent layout
- Responsive grid layouts (mobile-first approach)

**State Management**: 
- TanStack Query (React Query) for server state management
- Local component state using React hooks
- No global state management library (relying on React Query's caching)

**Routing**: Wouter for lightweight client-side routing

**Key Frontend Patterns**:
- Component composition with reusable UI building blocks
- Custom hooks for shared logic (use-mobile, use-toast)
- Test IDs embedded throughout components for testing
- Progressive enhancement with loading states

### Backend Architecture

**Runtime**: Node.js with Express.js server

**API Design**: RESTful API pattern with JSON responses
- `/api/compositions` - CRUD operations for song compositions
- `/api/compositions/:id/claimers` - Ownership claimer management
- `/api/youtube/sync` - YouTube data synchronization endpoint
- `/api/youtube/search` - Search YouTube CMS assets with filters:
  - `query` - Text search across title, artist, customId (uses YouTube API's native `q` parameter)
  - `type` - Asset type filter (SOUND_RECORDING, COMPOSITION, MUSIC_VIDEO)
  - `isrc` / `iswc` - Identifier-based search via metadataSearchFields
  - `artist` - Artist name filter via metadataSearchFields
  - `ownership` - MINE (your assets only) or NONE (search all YouTube CMS assets)
- `/api/youtube/import-asset` - Import single asset from CMS search into local catalog (Zod validated)
- `/api/compositions/:id/mlc` - Auto-fetch MLC data for a composition (searches by title/writers, returns publishers with shares)
- `/api/compositions/:id/youtube-ownership` - Get detailed ownership by territory from YouTube CMS (performance, sync, mechanical rights with all claimers per country)
- `/api/import/csv` - Bulk import verification data from BMI/ASCAP/Songview/MLC CSV exports
- `/api/audit/search-writer` - Search compositions by writer/artist name, returns songs with ownership percentages
- `/api/stats/platforms` - Cross-platform verification statistics

**Data Layer Architecture**:
- Storage abstraction via `IStorage` interface
- Currently implemented with `MemStorage` (in-memory implementation)
- Designed for easy migration to database-backed storage
- Schema defined using Drizzle ORM for future PostgreSQL integration

**Database Schema** (PostgreSQL via Drizzle ORM):
- `users` - User authentication
- `compositions` - Song metadata and ownership percentages
- `claimers` - Rights holders and their percentage claims per composition

**Business Logic Patterns**:
- Ownership status calculation (conflict/insufficient/complete)
- Writer metadata extraction from YouTube descriptions
- Rights percentage aggregation and validation

### Development Environment

**Build System**: 
- Vite for frontend bundling with HMR
- esbuild for server-side bundling in production
- TypeScript compilation with path aliases (@/, @shared/)

**Development Features**:
- Replit-specific plugins for error overlay and dev banner
- Custom middleware for request logging
- Environment-based configuration

### External Dependencies

**YouTube Integration**:
- Google YouTube Data API v3 and Content ID API (via googleapis npm package)
- OAuth 2.0 authentication flow with CSRF protection (state parameter)
- Custom Google Cloud credentials via Replit Secrets (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET)
- Falls back to Replit Connectors if custom credentials not configured
- Automatic token refresh handling with error propagation
- Video metadata extraction and writer parsing
- OAuth tokens stored in settings table, credentials in environment secrets

**Database**: 
- PostgreSQL (via Neon serverless)
- WebSocket-based connection pooling
- Drizzle ORM for schema management and migrations
- Connection configured via DATABASE_URL environment variable

**UI Component Libraries**:
- Radix UI primitives (accordion, dialog, dropdown, toast, etc.)
- Lucide React for icons
- react-hook-form with zod resolvers for form validation
- embla-carousel for carousel functionality
- cmdk for command palette
- date-fns for date manipulation

**Session Management**:
- connect-pg-simple for PostgreSQL-backed sessions
- Express session middleware (implied by connect-pg-simple dependency)

**Design System Dependencies**:
- Tailwind CSS with PostCSS
- class-variance-authority for component variants
- clsx and tailwind-merge for conditional class composition

**Development Tools**:
- TypeScript for type safety
- Drizzle Kit for database migrations
- tsx for running TypeScript in development

### Key Architectural Decisions

**Separation of Storage Layer**: The `IStorage` interface abstracts data access, allowing the current in-memory implementation to be swapped for a database-backed version without changing business logic. The schema is already defined with Drizzle ORM for PostgreSQL.

**Component-Based UI Architecture**: Using shadcn/ui provides a middle ground between a full component library and building from scratch - components are copied into the project and can be customized while maintaining consistency.

**Server-Side Rendering Strategy**: The application uses Vite middleware mode for development, serving a SPA that makes API calls to Express endpoints. Production builds static assets served by Express.

**Ownership Validation Logic**: The platform categorizes compositions into three states:
- **Conflict**: Any right type exceeds 100% (over-claimed)
- **Insufficient**: Any right type is less than 100% (under-claimed)  
- **Complete**: All three right types equal exactly 100%

**YouTube Data Flow**: The sync endpoint fetches user videos from YouTube, extracts metadata (including writers from descriptions), and creates/updates composition records with associated claimers.

**Coinbase Blockchain Integration**: The platform integrates with Coinbase Developer Platform (CDP) SDK for blockchain features on Base network:
- Server-side wallet management via `@coinbase/coinbase-sdk`
- USDC stablecoin payments for royalty distribution
- Wallet addresses stored on claimers table (`walletAddress`, `walletId` fields)
- API endpoints: `/api/coinbase/status`, `/api/coinbase/wallets`, `/api/coinbase/transfer`
- Requires secrets: `COINBASE_CDP_API_KEY_NAME`, `COINBASE_CDP_PRIVATE_KEY`
- Future: NFT minting for ownership certificates, smart contract royalty splits

**Development Token Sync**: For syncing YouTube OAuth tokens between development and production:
- Export endpoint: `/api/youtube/export-tokens` (development-only)
- Import endpoint: `/api/youtube/import-token` (development-only)
- UI Export button: Settings page has "Export Token" button to copy refresh token
- Get token endpoint: `/api/youtube/get-refresh-token` (returns token for UI export)
- Security: Import endpoint restricted to development environment only

**MLC API Integration** (confirmed working endpoints as of March 2026):
- Auth: `POST https://public-api.themlc.com/oauth/token` with `{username, password}` → returns `{accessToken, idToken, refreshToken}`
- Search: `POST https://public-api.themlc.com/search/works` with `{workTitle}` + **idToken** Bearer → returns `{totalResults, nextToken, mlcSongCodes:[]}`
- Works detail: `POST https://public-api.themlc.com/works` with `[{mlcSongCode:...},...]` + **idToken** Bearer → returns `[]` if SD not publisher, or work objects if SD is registered publisher
- `api.themlc.com/v1` domain fails DNS from Replit — use `public-api.themlc.com` only
- accessToken gives 401 on search/works; always use **idToken** for those endpoints
- Response has two states: `{found:true, registeredWithSD:true, ...}` or `{found:true, registeredWithSD:false, message:...}`
- Diagnostic endpoint: `GET /api/mlc/debug` for live API testing

**Rights Audit Feature**: Global search across all platforms to identify collection gaps:
- Searches YouTube CMS globally (ownershipRestriction: 'NONE') - finds assets owned by others
- Searches MLC API with title + writers
- Checks local catalog for BMI/ASCAP/Songview verification status
- Visual indicators: "Owned" (green, in catalog), "Found" (yellow, external), red X (not found)
- Batch processing for YouTube CMS (50 assets per API call to respect limits)
- API endpoint: POST `/api/audit/check-work` with { title, writers?, iswc?, hfaCode? }

**YouTube CMS Global Search**: The platform can search ALL YouTube CMS assets globally:
- Uses ownershipRestriction: 'NONE' to find works claimed by others or unclaimed
- Content Owner: Sovereignty Digital (ZqkBNuL8OPebXej9Imk1Xg)
- Batches asset detail fetches in groups of 50 to respect API limits