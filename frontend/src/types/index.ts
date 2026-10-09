// ── User ────────────────────────────────────────────────────────────────────
export interface User {
  id: number;
  full_name: string;
  email: string;
  role?: string;
  is_admin?: boolean;
  email_verified?: boolean;
  oauth_provider?: string | null;
  created_at: string;
}

export interface UserCreate {
  full_name: string;
  email: string;
  password: string;
}

export interface UserLogin {
  email: string;
  password: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user?: User;
}

export interface OAuthLoginResponse {
  url: string;
  state: string;
}

export interface OAuthCallbackResponse {
  access_token: string;
  token_type: string;
  user: User;
  is_new_user: boolean;
}

export interface ResendVerificationRequest {
  email: string;
}


// ── Meeting ──────────────────────────────────────────────────────────────────
export type MeetingStatus =
  | "created"
  | "pending"
  | "uploaded"
  | "queued"
  | "processing"
  | "transcribing"
  | "diarizing"
  | "ocr_processing"
  | "chunking"
  | "embedding"
  | "summarizing"
  | "completed"
  | "summary_ready"
  | "embedding_complete"
  | "failed";

export interface Meeting {
  id: number;
  title: string;
  description?: string | null;
  expected_speakers?: number | null;
  status: MeetingStatus;
  progress: number;
  file_key?: string | null;
  file_size?: number | null;
  mime_type?: string | null;
  created_at: string;
  updated_at: string;
}

export interface MeetingDetail extends Meeting {
  uploaded_by: number;
  file_key?: string | null;
  error_message?: string | null;
  processing_started_at?: string | null;
  processing_completed_at?: string | null;
  language?: string | null;
  duration?: number | null;
  raw_transcript?: string | null;
  transcript?: string | null;
  speaker_transcript?: string | null;
}

export interface MeetingCreate {
  title: string;
  description?: string;
  expected_speakers?: number | null;
}

export interface MeetingProcessStatus {
  meeting_id: number;
  status: MeetingStatus;
  progress: number;
  started_at?: string | null;
  completed_at?: string | null;
  error_message?: string | null;
  retry_count: number;
}

// ── Search ───────────────────────────────────────────────────────────────────
export interface SearchResult {
  results: Meeting[];
  total: number;
  query: string;
}

// ── Admin ────────────────────────────────────────────────────────────────────
export interface AdminStats {
  total_users: number;
  total_meetings: number;
  total_processed: number;
  total_failed: number;
  total_queued: number;
  total_processing: number;
  total_tokens_used: number;
  total_cost_usd: number;
  avg_processing_time_seconds: number;
}

export interface AdminUser {
  id: number;
  full_name: string;
  email: string;
  role: string;
  is_admin: boolean;
  meeting_count: number;
  created_at: string;
}

export interface AdminUsersResponse {
  users: AdminUser[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface AdminMeeting {
  id: number;
  title: string;
  owner_name: string;
  owner_email: string;
  status: string;
  progress: number;
  duration: number | null;
  file_size: number | null;
  retry_count: number;
  has_transcript: boolean;
  has_summary: boolean;
  created_at: string;
}

export interface AdminMeetingsResponse {
  meetings: AdminMeeting[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface AdminProcessing {
  queued_count: number;
  processing_count: number;
  completed_count: number;
  failed_count: number;
  retry_count: number;
  total_processed: number;
  queue_length: number;
  recent_failures: Array<{
    id: number;
    title: string;
    error_message: string;
    retry_count: number;
    owner_name: string;
    created_at: string | null;
  }>;
  workers: Array<{
    hostname: string;
    status: string;
    uptime: number;
    active_tasks: number;
    processed_tasks: number;
  }>;
  total_workers: number;
}

export interface AdminAIUsage {
  total_tokens: number;
  total_cost_usd: number;
  cache_total_entries: number;
  cache_hit_count: number;
  cache_miss_count: number;
  cache_hit_rate: number;
  models: Array<{
    name: string;
    type: string;
    description: string;
    configured: boolean;
  }>;
}

export interface HealthComponent {
  name: string;
  status: "healthy" | "degraded" | "offline";
  latency_ms: number | null;
  details: string | null;
}

export interface AdminHealth {
  overall_status: "healthy" | "degraded" | "critical";
  components: HealthComponent[];
  checked_at: string;
}

