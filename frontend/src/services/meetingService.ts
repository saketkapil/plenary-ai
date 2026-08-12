import { api } from "@/lib/api";
import { Meeting, MeetingCreate, MeetingDetail, MeetingProcessStatus, SearchResult } from "@/types";

export const meetingService = {
  /**
   * List all meetings for the current user with pagination.
   */
  async getMeetings(skip: number = 0, limit: number = 100): Promise<Meeting[]> {
    const { data } = await api.get<Meeting[]>("/meetings", {
      params: { skip, limit },
    });
    return data;
  },

  /**
   * Create a new meeting record (title & description).
   */
  async createMeeting(payload: MeetingCreate): Promise<Meeting> {
    const { data } = await api.post<Meeting>("/meetings", payload);
    return data;
  },

  /**
   * Get detailed meeting information.
   */
  async getMeeting(meetingId: number): Promise<MeetingDetail> {
    const { data } = await api.get<MeetingDetail>(`/meetings/${meetingId}`);
    return data;
  },

  /**
   * Update meeting title or description.
   */
  async updateMeeting(meetingId: number, payload: Partial<MeetingCreate>): Promise<Meeting> {
    const { data } = await api.put<Meeting>(`/meetings/${meetingId}`, payload);
    return data;
  },

  /**
   * Delete a meeting and its associated files.
   */
  async deleteMeeting(meetingId: number): Promise<void> {
    await api.delete(`/meetings/${meetingId}`);
  },

  /**
   * Upload an audio/video/document file to a meeting.
   */
  async uploadMeetingFile(meetingId: number, file: File): Promise<Meeting> {
    const formData = new FormData();
    formData.append("file", file);
    const { data } = await api.post<Meeting>(`/meetings/${meetingId}/upload`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return data;
  },

  /**
   * Manually enqueue meeting processing.
   */
  async enqueueProcessing(meetingId: number): Promise<{ task_id: string; message: string }> {
    const { data } = await api.post(`/meetings/${meetingId}/process`);
    return data;
  },

  /**
   * Fetch current processing status and progress.
   */
  async getMeetingStatus(meetingId: number): Promise<MeetingProcessStatus> {
    const { data } = await api.get<MeetingProcessStatus>(`/meetings/${meetingId}/status`);
    return data;
  },

  /**
   * Retry a failed meeting processing attempt.
   */
  async retryMeeting(meetingId: number): Promise<MeetingProcessStatus> {
    const { data } = await api.post(`/meetings/${meetingId}/retry`);
    return data;
  },

  /**
   * Search within user's meetings.
   */
  async searchMeetings(query: string, skip: number = 0, limit: number = 20): Promise<SearchResult> {
    const { data } = await api.get<SearchResult>("/meetings/search", {
      params: { q: query, skip, limit },
    });
    return data;
  },
};

export default meetingService;
