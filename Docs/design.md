# Plenary AI — Frontend Design Document

**Version:** 1.0  
**Date:** 2026-08-08  
**Branch:** `frontend-rebuild`  
**Extends:** `Phases.md` Phase 5.x  
**Reference competitor:** [Fireflies.ai](https://fireflies.ai/)

---

## 1. Design Vision

Plenary AI should feel like a **precision instrument for meeting intelligence** — not a generic AI SaaS dashboard.

**Design principles:**
1. **Data-dense but calm** — information-rich layouts with restrained color and motion
2. **Module identity** — each major area (transcript, intelligence, chat) has subtle visual character via surface tokens, not different UI kits
3. **Tokens over defaults** — no raw Tailwind `slate-*` / `indigo-*`; use CSS custom properties from `globals.css`
4. **Purposeful motion** — animate state changes and reveals; never decorative loops
5. **Accessible by default** — WCAG AA contrast, focus rings, `prefers-reduced-motion` respected

**Anti-patterns (do not ship):**
- Centered login card on plain gray background (use split auth layout)
- Generic 4-stat-card dashboard grid
- Inter-only typography with no hierarchy
- Identical card stacks on every page
- Hardcoded Tailwind grays mixed with design tokens

---

## 2. Design System Reference

### 2.1 Color tokens (defined in `frontend_backup/app/globals.css`)

| Token | Value | Usage |
|-------|-------|-------|
| `--primary` | `#3B5E7D` | Buttons, links, active nav |
| `--accent-teal` | `#4A9F9F` | Success, pipeline complete |
| `--accent-amber` | `#C9893E` | Warnings, retry actions |
| `--bg-base` | `#F4F6F9` | Page background |
| `--bg-card` | `#FFFFFF` | Card surfaces |
| `--bg-invert` | `#1E2D3D` | Dark panels, marketing hero |
| `--pipeline-*` | various | Processing stage stepper |

### 2.2 Typography

| Role | Font | Weight | Size scale |
|------|------|--------|------------|
| Display | Plus Jakarta Sans | 700 | 2.5rem / 2rem |
| Heading | Plus Jakarta Sans | 600 | 1.5rem / 1.25rem / 1rem |
| Body | Inter | 400 | 1rem / 0.875rem |
| Mono | JetBrains Mono | 400 | 0.75rem |

### 2.3 Spacing & radius

- Base unit: 4px
- Card padding: 24px (`p-6`)
- Section gap: 32px (`gap-8`)
- Radius: `--radius-md` (6px) for inputs; `--radius-xl` (12px) for cards

### 2.4 Motion tokens

| Token | Value | Usage |
|-------|-------|-------|
| `--duration-fast` | 150ms | Hover, focus |
| `--duration-normal` | 250ms | Page enter, card reveal |
| `--duration-slow` | 400ms | Marketing scroll reveal |
| `--ease-default` | cubic-bezier(0.4, 0, 0.2, 1) | Standard transitions |

### 2.5 Module surface accents (to add in D0)

```css
:root {
  --surface-transcript: #F8FAFB;
  --surface-intelligence: #F6F8FA;
  --surface-chat: #F7F9FC;
  --surface-analytics: #F5F7FA;
}


---

## 3. Frontend Rebuild — Executive Summary

**Status as of frontend-rebuild branch:** Backend is production-ready (FastAPI, Celery, PostgreSQL + pgvector, multi-agent AI pipeline, OCR from video frames, RAG chat with citations). The frontend exists as a collection of feature pages built by a teammate (intelligence dashboard, transcript viewer, AI chat, analytics, action items, decisions, recommendations, speaker insights, timeline, search) but lacks:

- A global app shell (sidebar + header layout)
- Route groups — no `(app)`, `(auth)`, or `(marketing)` Next.js route groups
- A marketing/landing site
- An authentication context and API client layer
- Consistent design token usage (pages use raw `slate-*` / `indigo-*` Tailwind classes instead of CSS vars)
- Plus Jakarta Sans for headings (Inter-only today)
- Module surface tokens in `globals.css` (defined in this doc but not yet in the CSS file)
- A design system showcase page
- A `src/lib/styles.ts` token utility layer
- Dark mode
- A `/dashboard` route

The goal of this pass is to build the missing shell, marketing site, and design foundation — then integrate the existing AI pages into the new shell without rebuilding their logic.

---

## 4. Fireflies vs. Plenary Gap Analysis

### 4.1 Product gap table

| Feature | Fireflies.ai | Plenary AI plan |
|---------|-------------|-----------------|
| Meeting upload | Audio/video upload | Video upload (same) |
| Transcription | Whisper-based | Whisper-based (same) |
| Speaker diarization | Yes | Yes (same) |
| OCR from video frames | No | **Yes — Plenary differentiator** |
| Multi-agent AI pipeline | No (monolithic LLM calls) | **Yes — Plenary differentiator** |
| RAG chat with citations | Limited | **Yes — chunk-level citations** |
| Executive brief | Summary only | Structured brief with risks |
| Action items | Yes | Yes + confidence scoring |
| Decisions | Yes | Yes + rationale tracking |
| Speaker insights | Basic talk-time | Talk-time + sentiment + engagement |
| Timeline visualization | No | Yes |
| Recommendations | No | Yes (proactive AI suggestions) |
| Global search | Basic | Full RAG semantic search |
| Integrations (calendar, Slack) | Yes | Post-MVP |
| Mobile app | Yes | Post-MVP |

### 4.2 What Plenary has that Fireflies doesn't

1. **Multi-agent pipeline** — each analysis capability (summarizer, action_item, decision, risk, insights, recommendations) runs as a separate agent; individual failures don't block others
2. **OCR from video frames** — extracts text from slides and whiteboards shown during meetings, indexed alongside the transcript
3. **RAG chat with chunk citations** — answers link directly to specific transcript segments, not just timestamps
4. **Pipeline monitoring** — real-time processing stage visibility (upload → transcribe → diarize → OCR → chunk → embed → agents → ready)

### 4.3 Internal frontend gaps found in code

| Gap | Finding | Phase to fix |
|-----|---------|-------------|
| No global navigation | Pages are standalone, no sidebar/header | D1 |
| Pages not wired to APIs | Teammate pages use services correctly; shell pages need API client | D1 |
| Token drift | Raw `slate-*`, `indigo-*`, `bg-slate-50` throughout | D0 |
| No module surface tokens in CSS | Defined in docs but missing from `globals.css` | D0 |
| Inter-only typography | `layout.tsx` loads Inter only | D0 |
| No `src/lib/styles.ts` | `cn()` exists in `lib/utils.ts` but no token utility helpers | D0 |
| No marketing route group | No `(marketing)/` layout or landing page | D4 |
| No auth layout | Login exists but no split-panel auth layout | D2 |
| No `AuthContext` | Login page imports `@/contexts/AuthContext` — file missing | D2 |
| No `@/lib/api/client` | Login page imports `getErrorMessage` from this path — missing | D2 |
| No `/dashboard` route | Home page redirects to `/dashboard` but route doesn't exist | D1 |
| No design system page | No dev reference for tokens/components | D0 |
| No dark mode | Not implemented | Post-MVP (see decision below) |
| No `(app)` route group | Existing pages are flat `app/*`, not inside `(app)/*` | D1 |

---

## 5. Design Direction

### 5.1 Typography pairing

| Role | Font | Weight | Size scale | Load via |
|------|------|--------|------------|---------|
| Display | Plus Jakarta Sans | 700 | 2.5rem / 2rem | `next/font/google` |
| Heading | Plus Jakarta Sans | 600 | 1.5rem / 1.25rem / 1rem | same variable |
| Body | Inter | 400 | 1rem / 0.875rem | `next/font/google` |
| Mono | JetBrains Mono | 400 | 0.75rem | `next/font/google` |

Both fonts load as CSS variables (`--font-display`, `--font-sans`, `--font-mono`) so the pairing applies site-wide from one change point in `app/layout.tsx`.

### 5.2 Color system rules

- Do not introduce new base colors. Extend the existing `globals.css` palette (deep indigo primary, teal accent, pipeline stage colors).
- **Ban** raw `slate-*`, `indigo-*`, `blue-*` Tailwind classes in `app/` and `src/components/` — CSS vars only.
- Gradient accents (e.g. `linear-gradient(135deg, #3B5E7D 0%, #4A9F9F 100%)`) are for marketing/hero sections only — not app UI.
- Module surface tokens provide subtle identity per area without separate design kits.

### 5.3 Layout templates (define once, reuse everywhere)

| Template | Used for | Structure |
|----------|----------|-----------|
| Marketing | Landing, pricing | Full-width sections, no sidebar, marketing nav |
| App Shell | Dashboard, meetings list, settings | Sidebar (240px) + top bar (56px) + scrollable content |
| Focus | Transcript, chat | Minimal chrome, full-width content, no secondary sidebar |
| Analysis | Intelligence, speaker insights | Two-column: summary left, detail right |

Every page maps to one of these four — no ad-hoc one-off layouts.

### 5.4 Motion table

| Interaction | Animation | Implementation |
|-------------|-----------|---------------|
| Page enter | Fade + 8px slide up, 200ms | CSS keyframe `@keyframes page-enter` |
| Pipeline stages | Staggered reveal, extends `pipeline-pulse` | CSS, existing keyframe extended |
| Chat messages | slide-in-from-bottom, extend to intelligence cards | CSS `tw-animate-css` |
| Skeleton → content | Crossfade, not hard swap | CSS opacity transition |
| Marketing scroll sections | Intersection Observer + fade-in | CSS + small JS observer hook |

### 5.5 Component personality notes

- Status badges use the existing pipeline color system consistently — no ad-hoc badge colors.
- Empty states get custom icon compositions (icon + supporting icon + text), not a single lone Lucide icon.
- Charts (Recharts) use the app palette variables, not default blue chart colors.
- Card elevation varies intentionally: flat (`shadow-none`) for list items, `var(--shadow-md)` for intelligence highlight cards.

---

## 6. Architectural Decisions

### Decision 1: Add framer-motion?

**Decision: NO — use CSS animations at launch.**

Rationale: All required interactions (page enter, card reveals, pipeline stages, chat message entrance, skeleton crossfade, marketing scroll reveals) are achievable with CSS keyframes and `tw-animate-css`, which is already in the dependency tree. `framer-motion` adds ~40KB gzipped and introduces a JavaScript animation runtime. Given the data-dense, precision-instrument aesthetic goal, CSS animations are more performant and consistent with the "no decorative loops" principle. Revisit if a specific interaction genuinely requires gesture-driven or physics-based animation (post-MVP, e.g., drag-to-reorder action items).

### Decision 2: Marketing site — same Next.js app or separate?

**Decision: Same Next.js app, using `(marketing)` route group.**

Rationale: Plenary AI is early-stage; maintaining two separate deployments adds operational overhead without meaningful benefit. The `(marketing)/` route group gives layout isolation (no sidebar, full-width) without affecting the app shell. If traffic or team size grows to the point where separate deployment is warranted, the route group is trivially extracted.

### Decision 3: Dark mode at launch or post-MVP?

**Decision: Post-MVP — ship light mode only at launch.**

Rationale: The design system uses CSS custom properties throughout, so dark mode is a CSS-layer addition when the time comes (a `.dark` class variant block in `globals.css`). The `@custom-variant dark` is already declared in `globals.css`, so the infrastructure is there. At launch, forcing consistent light mode avoids the polish debt of auditing every component in two themes. Revisit after the core app is stable.

---

## 7. Fireflies Gap Tracker

| Feature | Fireflies | Plenary plan | Phase |
|---------|-----------|-------------|-------|
| Meeting upload + processing | ✅ | ✅ (built) | Done |
| Transcription | ✅ | ✅ (built) | Done |
| Speaker diarization | ✅ | ✅ (built) | Done |
| OCR from video frames | ❌ | ✅ (built, unique) | Done |
| Multi-agent pipeline | ❌ | ✅ (built, unique) | Done |
| RAG chat + citations | Partial | ✅ (built) | Done |
| App shell (sidebar/nav) | ✅ | Build | D1 |
| Dashboard | ✅ | Build | D1 |
| Meetings list | ✅ | Build | D1 |
| Marketing/landing site | ✅ | Build | D4 |
| Auth layout (split panel) | ✅ | Build | D2 |
| Design tokens (consistent) | ✅ | Fix | D0 |
| Typography hierarchy | ✅ | Fix | D0 |
| Settings page | ✅ | Build | D1 |
| Calendar integrations | ✅ | Post-MVP | — |
| Mobile app | ✅ | Post-MVP | — |

---

## 8. Pre-Build Implementation Checklist

- [ ] D0 token audit complete (no raw `slate-*`/`indigo-*` in components)
- [ ] Module surface tokens added to `globals.css`
- [ ] Typography pairing (Plus Jakarta Sans + Inter) loaded in `app/layout.tsx`
- [ ] `src/lib/styles.ts` created with `cn()` and token utilities
- [ ] Design system showcase page at `app/design-system/page.tsx`
- [ ] Layout templates documented (this document, section 5.3)
- [ ] **Decision recorded: framer-motion?** → NO, use CSS animations (section 6.1)
- [ ] **Decision recorded: marketing site location?** → Same Next.js app, `(marketing)` route group (section 6.2)
- [ ] **Decision recorded: dark mode at launch?** → Post-MVP (section 6.3)
- [ ] Logo copied to `public/logo.png`
- [ ] `AuthContext` and `@/lib/api/client` stubs created
- [ ] `(app)` shell built and existing pages moved inside it
- [ ] `(auth)` split layout built
- [ ] `(marketing)` landing page built

---

## 9. Target File Structure

```
frontend_backup/
├── app/
│   ├── (marketing)/          # D4 — public pages
│   │   ├── layout.tsx
│   │   └── page.tsx          # Landing
│   ├── (app)/                # D1 — authenticated shell
│   │   ├── layout.tsx        # Sidebar + header
│   │   ├── dashboard/
│   │   │   └── page.tsx
│   │   ├── meetings/
│   │   │   ├── page.tsx      # Meetings list
│   │   │   └── [id]/
│   │   │       ├── layout.tsx
│   │   │       ├── page.tsx  # Redirects to /intelligence
│   │   │       ├── intelligence/page.tsx
│   │   │       ├── transcript/page.tsx
│   │   │       ├── chat/page.tsx
│   │   │       ├── analytics/page.tsx
│   │   │       ├── action-items/page.tsx
│   │   │       ├── decisions/page.tsx
│   │   │       ├── recommendations/page.tsx
│   │   │       ├── speaker-insights/page.tsx
│   │   │       └── timeline/page.tsx
│   │   └── settings/
│   │       └── page.tsx
│   ├── (auth)/               # D2 — login, register
│   │   ├── layout.tsx        # Split auth layout
│   │   ├── login/
│   │   │   └── page.tsx
│   │   └── register/
│   │       └── page.tsx
│   ├── design-system/        # D0 — dev reference (not in prod nav)
│   │   └── page.tsx
│   ├── globals.css
│   ├── layout.tsx            # Root layout — fonts, providers
│   ├── page.tsx              # Root redirect
│   └── providers.tsx
├── src/
│   ├── components/
│   │   ├── layout/           # Sidebar, Header, Breadcrumbs
│   │   ├── marketing/        # Hero, FeatureGrid, FAQ, MarketingNav
│   │   ├── ui/               # (currently at components/ui/ — no change)
│   │   └── <module>/         # Teammate's feature components (untouched)
│   └── lib/
│       └── styles.ts         # Token utilities
├── contexts/
│   └── AuthContext.tsx
└── lib/
    ├── utils.ts              # cn() (existing)
    └── api/
        └── client.ts         # Axios API client + getErrorMessage
```

**Deviation note:** The spec shows `src/lib/styles.ts` but the tsconfig `@/*` alias resolves `src/*` as the primary path for `src/` items and `./*` for root items. `src/lib/styles.ts` is correct and imports as `@/lib/styles`.

---

## 10. Build Sequence

### Phase D0 — Design Foundation (blocks everything)
1. Add module surface tokens to `globals.css`
2. Add Plus Jakarta Sans + JetBrains Mono to `app/layout.tsx`
3. Create `src/lib/styles.ts` with token utilities
4. Create `app/design-system/page.tsx` showcase
5. Audit + replace raw `slate-*`/`indigo-*` in existing pages and components

### Phase D1 — App Shell
1. Create `src/components/layout/Sidebar.tsx` with logo
2. Create `src/components/layout/Header.tsx`
3. Create `app/(app)/layout.tsx` wrapping Sidebar + Header
4. Create `app/(app)/dashboard/page.tsx`
5. Create `app/(app)/meetings/page.tsx`
6. Create `app/(app)/settings/page.tsx`

### Phase D2 — Auth Layer
1. Create `contexts/AuthContext.tsx`
2. Create `lib/api/client.ts`
3. Create `app/(auth)/layout.tsx` split panel
4. Move/recreate login as `app/(auth)/login/page.tsx`
5. Create `app/(auth)/register/page.tsx`

### Phase D3 — Meeting Detail Shell
1. Create `app/(app)/meetings/[id]/layout.tsx` with sub-nav tabs
2. Move existing feature pages under `app/(app)/meetings/[id]/<feature>/page.tsx`
3. Update page route params from `?meetingId=` search params to `params.id`

### Phase D4 — Marketing Site
1. Create `src/components/marketing/` components (Hero, FeatureGrid, etc.)
2. Create `app/(marketing)/layout.tsx`
3. Create `app/(marketing)/page.tsx` landing page
