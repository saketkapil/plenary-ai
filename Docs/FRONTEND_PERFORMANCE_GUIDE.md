# Frontend Performance Optimization Guide

## Current Issues & Solutions

### 1. **Large API Payloads (Intelligence Endpoint)**
**Problem:** POST `/meetings/{id}/intelligence` returns ~100KB+ of combined data all at once
- Executive brief
- Summaries
- Action items
- Decisions
- Risks
- Recommendations
- Timeline
- Speaker insights

**Impact:** Browser takes 3-5 seconds to parse and render 8 sections simultaneously

**Solution:** Split into separate endpoints
```typescript
// Before: 1 request, 100KB payload
const intelligence = await getMeetingIntelligence(meetingId)

// After: Parallel requests, smaller payloads
const [brief, summaries, items, decisions] = await Promise.all([
  getExecutiveBrief(meetingId),
  getMeetingSummaries(meetingId),
  getActionItems(meetingId),
  getDecisions(meetingId),
])
```

**Implementation:**
- [ ] Create separate backend endpoints:
  - `GET /meetings/{id}/brief` - Executive brief only
  - `GET /meetings/{id}/summaries` - Summaries (much smaller)
  - `GET /meetings/{id}/action-items` - Action items
  - `GET /meetings/{id}/decisions` - Decisions
  - `GET /meetings/{id}/risks` - Risk analysis
  - `GET /meetings/{id}/recommendations` - Recommendations
  - `GET /meetings/{id}/timeline` - Timeline
  - `GET /meetings/{id}/speaker-insights` - Speaker insights
  
- [ ] Update frontend hooks to call individual endpoints
- [ ] Render sections progressively as data arrives

**Expected improvement:** 60-70% faster initial render

---

### 2. **All 8 Dashboard Sections Render at Once**
**Problem:** IntelligenceDashboard renders all sections regardless of user scroll position

**Current render order:**
1. Page Header
2. Executive Brief
3. Intelligence Overview Cards
4. Meeting Summary  
5. Smart Recommendations
6. Risk Analysis
7. Meeting Timeline
8. Meeting Metadata

**Solution:** Implement lazy rendering with Intersection Observer
```typescript
const [visibleSections, setVisibleSections] = useState<Set<string>>(new Set())

// Only render sections that are in viewport or nearby
{visibleSections.has('executive-brief') && <ExecutiveBrief />}
```

**Implementation:**
- [ ] Create `useLazySection` hook using Intersection Observer
- [ ] Wrap each section with lazy observer
- [ ] Cache rendered sections (don't un-render when scrolling away)

**Expected improvement:** 40-50% faster initial render

---

### 3. **Transcript Page Renders All 255+ Segments**
**Problem:** Transcript page renders entire list of segments at once, causing React to do heavy DOM operations

**Solution:** Virtual scrolling with `react-window`
```bash
npm install react-window
```

```typescript
import { FixedSizeList } from 'react-window'

<FixedSizeList
  height={600}
  itemCount={segments.length}
  itemSize={100}
  width="100%"
>
  {({index, style}) => (
    <TranscriptSegment 
      segment={segments[index]} 
      style={style}
    />
  )}
</FixedSizeList>
```

**Expected improvement:** 10x faster on 250+ segments

---

### 4. **No React.memo on Sub-components**
**Problem:** Every component re-renders when parent updates, even if props didn't change

**Solution:** Wrap presentation components with React.memo
```typescript
export default React.memo(ExecutiveBrief, (prev, next) => {
  // Only re-render if these props change
  return prev.brief === next.brief && 
         prev.isLoading === next.isLoading
})
```

**Implementation:**
- [ ] `ExecutiveBrief` - memo
- [ ] `SummaryCard` - memo
- [ ] `RecommendationCard` - memo
- [ ] `RiskCard` - memo
- [ ] `MeetingTimeline` - memo
- [ ] `IntelligenceOverview` - memo

**Expected improvement:** 30-40% fewer re-renders

---

### 5. **No Image Optimization**
**Problem:** Any images are loaded full-size, not responsive

**Solution:** Use Next.js Image component
```typescript
import Image from 'next/image'

<Image 
  src="/meeting-thumbnail.jpg"
  alt="Meeting"
  width={800}
  height={600}
  priority={false}  // lazy load
/>
```

**Expected improvement:** 20% faster page load

---

### 6. **Query Cache Not Optimized**
**Problem:** React Query cache staleTime is 5 minutes - too aggressive

**Solution:** Adjust cache strategy per endpoint
```typescript
// Brief - very expensive to compute, cache 30 minutes
useMeetingBrief(meetingId, { staleTime: 30 * 60 * 1000 })

// Summaries - less expensive, cache 15 minutes  
useMeetingSummaries(meetingId, { staleTime: 15 * 60 * 1000 })

// Recommendations - cache 5 minutes
useRecommendations(meetingId, { staleTime: 5 * 60 * 1000 })
```

**Expected improvement:** Fewer refetches

---

## Priority Order for Implementation

**Phase 1 (Quick wins, 2-3 hours):**
1. Add React.memo to dashboard sections
2. Adjust React Query cache times
3. Split intelligence endpoint into 3-4 smaller endpoints

**Phase 2 (Medium effort, 4-6 hours):**
4. Implement lazy rendering for sections
5. Add virtual scrolling to transcript page
6. Optimize images

**Phase 3 (Advanced, 8+ hours):**
7. Server-side rendering optimization
8. Code splitting by page
9. Dynamic imports for heavy components

---

## Benchmark Script

Add this to measure performance:

```typescript
// frontend/src/lib/performance.ts
export function measurePageLoad() {
  if (typeof window === 'undefined') return
  
  window.addEventListener('load', () => {
    const metrics = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming
    console.log({
      'DNS lookup': metrics.domainLookupEnd - metrics.domainLookupStart,
      'TCP connection': metrics.connectEnd - metrics.connectStart,
      'Request time': metrics.responseStart - metrics.requestStart,
      'Response time': metrics.responseEnd - metrics.responseStart,
      'DOM parsing': metrics.domInteractive - metrics.domLoading,
      'DOM content loaded': metrics.domContentLoadedEventEnd - metrics.domContentLoadedEventStart,
      'Total load time': metrics.loadEventEnd - metrics.loadEventStart,
    })
  })
}

// Call in layout.tsx
useEffect(() => {
  measurePageLoad()
}, [])
```

---

## Monitoring Tools

- **Chrome DevTools** → Performance tab → Record and analyze
- **React DevTools** → Profiler → Measure component render times
- **Lighthouse** → Audit → Get performance score

Run: `npm run build && npm run start` then `lighthouse http://localhost:3000/intelligence?meetingId=67`
