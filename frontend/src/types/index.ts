// ── User ────────────────────────────────────────────────────────────────────
export interface User {
  id: number;
  full_name: string;
  email: string;
  role?: string;
  is_admin?: boolean;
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
}

// ── Meeting ──────────────────────────────────────────────────────────────────
export type MeetingStatus =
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
  status: MeetingStatus;
  progress: number;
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
