# Plenary AI — Rules & Constraints

**Version:** 1.0  
**Date:** 2026-08-08  
**Branch:** `frontend-rebuild`

---

## 1. Stack Constraints

### Frontend Framework & Libraries

**Already committed to (verified in `frontend_backup/`):**
- Framework: **Next.js 16 App Router** — do not introduce a second routing system
- React: **19.x** — use modern patterns (hooks, server components where appropriate)
- Styling: **Tailwind CSS 4** — do not introduce a second CSS system
- UI Toolkit: **shadcn/ui** (Radix primitives + Lucide icons)
- State: **TanStack Query** for server state — do not introduce a second state management library
- API Client: **Axios** — do not introduce a second HTTP client
- Types: **TypeScript** — no plain JS files allowed in `src/`

**Never introduce without asking:**
- A second state management library ( Redux, Zustand, Jotai, etc.)
- A second UI kit (Ant Design, MUI, Chakra, etc.)
- A second API client (fetch, superagent, etc.)
- A second styling system (CSS Modules, styled-components, Emotion)

---

## 2. Design Constraints

**Do not produce:**
- Generic white/blue SaaS dashboards
- Default Inter-only typography
- Default stat-card-grid layouts
- Unnecessary motion or animations

**Do:**
- Reference existing design tokens (if provided in `components.json` or Tailwind config)
- Use subtle, purposeful motion only
- Follow the elevated design brief (link or brief summary if available)

---

## 3. File & Duplication Rule

**Never create a second file that duplicates an existing one's responsibility:**
- If `AuthContext` exists, extend it — do not create `AuthContextV2`
- If an API client exists, extend it — do not create `api2.ts`
- If a toast system exists, use it — do not create a separate notification system

**Exception:** New features that genuinely require a separate concern may introduce a new file.

---

## 4. Error Handling Standard

### API Errors
- **401:** Redirect to login or show "Session expired, please sign in again"
- **403:** Show "You do not have permission to perform this action"
- **404:** Show "Resource not found" (meeting, transcript, etc.)
- **422:** Show field-specific validation messages
- **5xx:** Show "Something went wrong. Please try again later."

### WebSocket/SSE Disconnects
- Show "Connection lost. Reconnecting..." with auto-retry
- If reconnect fails, show "Processing updates unavailable. Please refresh."

### Streaming Failures
- Show "Streaming failed. Showing last known state."
- Do not show raw stack traces or internal error messages

---

## 5. What the AI Should Never Do Without Asking

**Hard rules:**
- Do not invent backend endpoints that don't exist (consult `api.md`)
- Do not hardcode fake data to make a UI "look done"
- Do not change the auth token storage mechanism (JWT in memory or localStorage)
- Do not merge or restructure another developer's module without flagging it

**Ask before:**
- Introducing a new library or framework
- Changing an existing component's shape (props, events, slots)
- Moving or renaming an existing file
- Creating a duplicate file with similar responsibility

---

## 6. Testing Expectations

**Per developer's module, expect:**
- Unit tests for service/logic functions
- Component tests for reusable UI components
- Integration tests for critical user journeys (login, upload, process, view results)
- E2E tests for Phase 7 (playwright/cypress if team chooses)

**Coverage targets (from Phase 7):**
- 80%+ for core service logic
- 70%+ for reusable components
- 60%+ for page integration tests

**Test framework:** Current project uses pytest (Python). Frontend should use Jest/Vitest + React Testing Library.

---

## 7. Auth Token Handling

**Current behavior (verified in code):**
- JWT stored in frontend (localStorage or memory, per team preference)
- 60-minute expiry
- Refresh on 401 via interceptor
- Backend validates JWT via `get_current_user` dependency

**Do not change without asking.**

---

## 8. API Contract Contract

**All frontend work must be grounded in `api.md`:**
- Every page uses only endpoints documented as "confirmed" in `api.md`
- If a Phase 4 feature is requested, stub it as "Not yet available" — do not build against non-existent endpoints
- Error shapes from `api.md` must be respected in UI error handling

---

## 9. AI Provider Mode

**Current setting (from `.env`):**
- `AI_PROVIDER=real` — uses real Whisper, Pyannote, OCR, Groq models

**When testing or running locally:**
- Set `AI_PROVIDER=mock` to skip real model calls (used in tests)
- Do not deploy with mock provider
