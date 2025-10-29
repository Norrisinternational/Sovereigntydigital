# Design Guidelines: Sovereignty Digital Royalty Matching Platform

## Design Approach
**Selected Approach:** Design System (Material Design 3)
**Rationale:** Data-heavy enterprise application requiring clarity, scalability, and professional presentation of complex ownership data, territory information, and multi-platform rights management.

---

## Core Design Elements

### Typography System

**Font Family:** Inter (via Google Fonts CDN)
- Primary interface font optimized for data-dense screens and extended reading

**Hierarchy:**
- **Page Titles:** text-3xl, font-bold (Dashboard sections, main views)
- **Section Headers:** text-2xl, font-semibold (Song titles, major divisions)
- **Subsection Headers:** text-xl, font-semibold (Ownership Status, Related Claims)
- **Card Titles:** text-lg, font-medium (Individual song cards, data panels)
- **Body Text:** text-base, font-normal (Descriptions, general content)
- **Data Labels:** text-sm, font-medium (Field labels, table headers)
- **Metadata/Secondary:** text-sm, font-normal (Timestamps, IDs, supporting info)
- **Micro Content:** text-xs, font-normal (Status badges, tooltips, helper text)

---

### Layout System

**Spacing Primitives:** Tailwind units of 2, 4, 6, and 8
- **Component Internal:** p-4, gap-2, space-y-2
- **Section Spacing:** py-6, py-8 (vertical rhythm between major sections)
- **Card Padding:** p-6 (standard content cards)
- **Page Margins:** px-6 lg:px-8 (responsive horizontal spacing)
- **Grid Gaps:** gap-4, gap-6 (between cards and components)

**Grid Structure:**
- **Dashboard Layout:** Fixed sidebar (w-64) + main content area (flex-1)
- **Song Catalog:** grid-cols-1 md:grid-cols-2 xl:grid-cols-3 for song cards
- **Data Tables:** Full-width responsive tables with horizontal scroll on mobile
- **Detail Views:** Two-column layout on desktop (2/3 main content, 1/3 sidebar metadata)

**Container Widths:**
- Main content area: max-w-7xl mx-auto
- Data tables: w-full (within page constraints)
- Modals/dialogs: max-w-2xl for forms, max-w-4xl for detailed views

---

### Component Library

#### Navigation
**Sidebar Navigation:**
- Fixed left sidebar with company logo at top
- Primary navigation items with icons (Heroicons) and labels
- Active state indicated by subtle background and weight change
- Collapsible on mobile (hamburger menu)
- Navigation items: Dashboard, Song Catalog, Ownership Conflicts, Territory Map, Settings

**Top Bar:**
- Search input (prominent, w-96 on desktop)
- User profile dropdown (right-aligned)
- Notification indicator
- Quick actions (Add Song, Sync Data)

#### Data Display

**Song Cards:**
- Compact card design with song title (text-lg font-semibold)
- Status indicators at top-right (badges for Active/Conflict/Insufficient)
- Metadata grid: Asset ID, ISWC, Writers (truncated with "Show more")
- Quick stats: Performance Rights %, Mechanical Rights %, Sync Rights %
- Bottom action bar with "View Details" and quick action icons

**Ownership Status Panel:**
- Three-column grid showing Mechanical, Performance, and Synchronization rights
- Large percentage displays (text-4xl font-bold) with trend indicators
- Color-coded status badges:
  - Conflict indicator with exact percentage (e.g., "107.14% - Conflicting")
  - Insufficient indicator (e.g., "62.5% - Underclaimed")
  - Complete (100%)
- Visual progress bars beneath percentages

**Data Tables:**
- Clean table design with alternating row backgrounds for readability
- Sticky header on scroll
- Sortable columns with sort indicators
- Column structure for Ownership table:
  - Claimer name (left-aligned, font-medium)
  - Mechanical Rights % (center-aligned)
  - Performance Rights % (center-aligned)
  - Synchronization Rights % (center-aligned)
- Row hover states for interactivity
- Footer row showing totals with status indicators

**Territory Map:**
- Interactive world map (use Leaflet.js library via CDN)
- Country-level highlighting based on ownership status
- Click interactions to show detailed territory information
- Legend showing status color coding
- Zoom and pan controls

**Status Badges:**
- Rounded-full px-3 py-1 design
- text-xs font-medium uppercase tracking-wider
- Variants: Active, Conflict, Insufficient, Resolved, Pending

#### Forms & Inputs

**Search Bar:**
- Large, prominent search input (h-12)
- Leading search icon (Heroicons)
- Placeholder: "Search by song title, ISWC, or asset ID..."
- Dropdown filter options (All Fields, Title, ISWC, Asset ID)

**Filter System:**
- Horizontal filter bar beneath search
- Chip-style filters (rounded-full) for quick access
- Dropdown filters for complex criteria
- Active filter count indicator
- Clear all filters button

**Form Inputs:**
- Standard height: h-12
- Consistent border treatment
- Label positioning: above input (text-sm font-medium mb-2)
- Helper text below (text-xs)
- Error states with icon and message
- Required field indicators

#### Modals & Overlays

**Detail Modal:**
- Overlay with centered modal (max-w-4xl)
- Header with song title and close button
- Tabbed navigation for different data sections
- Scrollable content area with footer actions

**Conflict Resolution Dialog:**
- Step-by-step wizard interface
- Progress indicator at top
- Side-by-side comparison view
- Action buttons (Cancel, Previous, Next, Resolve)

#### Alerts & Notifications

**Alert Banners:**
- Full-width alert at page top for critical issues
- Icon + message + action button layout
- Dismissible close button
- Variants: error (conflicts), warning (insufficient), info (sync status), success (resolved)

**Toast Notifications:**
- Bottom-right positioning
- Auto-dismiss after 5 seconds
- Slide-in animation
- Icon + message + close button

---

### Component Specifications

#### Dashboard Home
- Hero metrics section: 4-column grid showing total songs, active claims, conflicts, total royalties
- Recent activity feed (left column, 2/3 width)
- Quick actions sidebar (right column, 1/3 width)
- Chart visualization of royalty trends over time

#### Song Detail View
- Breadcrumb navigation (Dashboard > Song Catalog > [Song Title])
- Header section: Song title, asset info, primary actions
- Metadata panel: Asset ID, ISWC, Creation date, HFA code (2-column grid)
- Ownership Status section with three rights categories
- Related Claims expandable section with claim cards
- Ownership Situation table (full-width)
- Related Assets section at bottom

#### Song Catalog Page
- Filter bar at top
- Grid of song cards with infinite scroll or pagination
- Bulk action toolbar when items selected
- Empty state illustration and message when no results

---

### Accessibility Standards
- All interactive elements keyboard navigable
- ARIA labels on all icon-only buttons
- Focus indicators on all interactive elements (ring-2 ring-offset-2)
- Form inputs with associated labels (for/id matching)
- Color not sole indicator of status (use icons + text)
- Minimum text size of text-sm for all content
- Sufficient contrast ratios maintained throughout

---

### Images
**Not applicable** - This is a data management application. All visual content is generated from user data (song metadata, ownership percentages, territory maps). No hero images or marketing imagery needed.