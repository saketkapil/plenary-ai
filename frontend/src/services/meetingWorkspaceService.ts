import { api } from "@/lib/api";
import { MeetingDetail, Meeting } from "@/types";

export interface TranscriptSegment {
  id: number;
  meeting_id: number;
  speaker: string;
  text: string;
  start_time?: number | null;
  end_time?: number | null;
}

export interface SummaryItem {
  id: number;
  meeting_id: number;
  summary?: string;
  content?: string;
  summary_type?: string;
  model_used?: string | null;
  generated_at?: string;
  key_points?: string[] | string | null;
}

export interface ActionItem {
  id: number;
  meeting_id: number;
  task?: string;
  description?: string;
  assignee?: string | null;
  due_date?: string | null;
  status?: string;
}

export interface KeyDecision {
  id: number;
  meeting_id: number;
  decision?: string;
  description?: string;
  speaker?: string | null;
  timestamp?: string | number | null;
}

export interface MeetingQuestionItem {
  id: number;
  meeting_id: number;
  question: string;
  answer: string;
}

export interface ProcessingStatusResponse {
  meeting_id: number;
  status: string;
  progress: number;
  started_at?: string | null;
  completed_at?: string | null;
  error_message?: string | null;
  retry_count: number;
  gpu_worker_active?: boolean;
}

export interface WorkerStatusResponse {
  gpu_worker_active: boolean;
  worker_name?: string;
  queue_length?: number;
  status?: string;
  message?: string;
}

export interface ProcessingLogItem {
  id: number;
  meeting_id: number;
  stage: string;
  message: string;
  log_level: string;
  created_at: string;
}

export interface ChatSource {
  speaker?: string;
  start_time?: number;
  end_time?: number;
  score?: number;
}

export interface ChatMessageResponse {
  answer: string;
  sources: ChatSource[];
}

export const meetingWorkspaceService = {
  async getMeetingDetail(id: number): Promise<MeetingDetail> {
    const { data } = await api.get<MeetingDetail>(`/meetings/${id}`);
    return data;
  },

  async getTranscript(id: number): Promise<TranscriptSegment[]> {
    try {
      const { data } = await api.get<{ segments: TranscriptSegment[] }>(`/meetings/${id}/transcript`);
      return data.segments || [];
    } catch {
      return [];
    }
  },

  async getSummary(id: number): Promise<SummaryItem[]> {
    try {
      const { data } = await api.get<{ summaries: SummaryItem[] }>(`/meetings/${id}/summary`);
      return data.summaries || [];
    } catch {
      return [];
    }
  },

  async getActionItems(id: number): Promise<ActionItem[]> {
    try {
      const { data } = await api.get<{ action_items: ActionItem[] }>(`/meetings/${id}/action-items`);
      return data.action_items || [];
    } catch {
      return [];
    }
  },

  async updateActionItem(meetingId: number, actionItemId: number, payload: Partial<ActionItem>): Promise<ActionItem> {
    const { data } = await api.patch<ActionItem>(`/meetings/${meetingId}/action-items/${actionItemId}`, payload);
    return data;
  },

  async getDecisions(id: number): Promise<KeyDecision[]> {
    try {
      const { data } = await api.get<{ key_decisions: KeyDecision[] }>(`/meetings/${id}/decisions`);
      return data.key_decisions || [];
    } catch {
      return [];
    }
  },

  async getOCR(id: number): Promise<any[]> {
    try {
      const { data } = await api.get<{ regions: any[] }>(`/meetings/${id}/ocr`);
      return data.regions || [];
    } catch {
      return [];
    }
  },

  async getQuestions(id: number): Promise<MeetingQuestionItem[]> {
    try {
      const { data } = await api.get<{ questions: MeetingQuestionItem[] }>(`/meetings/${id}/questions`);
      return data.questions || [];
    } catch {
      return [];
    }
  },

  async getProcessingStatus(id: number): Promise<ProcessingStatusResponse | null> {
    try {
      const { data } = await api.get<ProcessingStatusResponse>(`/meetings/${id}/status`);
      return data;
    } catch {
      return null;
    }
  },

  async getProcessingLogs(id: number): Promise<ProcessingLogItem[]> {
    try {
      const { data } = await api.get<{ logs: ProcessingLogItem[] }>(`/meetings/${id}/logs`);
      return data.logs || [];
    } catch {
      return [];
    }
  },

  async getIntelligence(id: number): Promise<any> {
    const { data } = await api.post(`/meetings/${id}/intelligence`, {
      capabilities: ["summarizer", "action_item", "decision", "risk", "insights", "recommendations"],
    });
    return data.result || data;
  },

  async getIntelligenceCached(id: number): Promise<any> {
    try {
      const { data } = await api.get(`/meetings/${id}/intelligence`);
      return data.result || data;
    } catch {
      return null;
    }
  },

  async getWorkerStatus(): Promise<WorkerStatusResponse> {
    try {
      const { data } = await api.get<WorkerStatusResponse>("/meetings/worker-status");
      return data;
    } catch {
      return { gpu_worker_active: false, status: "offline" };
    }
  },

  async sendChatMessage(id: number, question: string): Promise<ChatMessageResponse> {
    const { data } = await api.post<ChatMessageResponse>(`/meetings/${id}/chat`, { question });
    return data;
  },
};

export default meetingWorkspaceService;
