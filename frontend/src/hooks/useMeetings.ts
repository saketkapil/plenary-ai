import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { meetingService } from "@/services/meetingService";
import { Meeting, MeetingCreate } from "@/types";

export function useMeetings() {
  const queryClient = useQueryClient();

  const meetingsQuery = useQuery<Meeting[]>({
    queryKey: ["meetings"],
    queryFn: () => meetingService.getMeetings(),
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data) return false;
      const hasActive = data.some((m) =>
        ["processing", "queued", "transcribing", "diarizing", "embedding", "uploaded", "ocr_processing", "chunking"].includes(
          m.status?.toLowerCase() || ""
        )
      );
      return hasActive ? 3000 : false;
    },
  });

  const createMeetingMutation = useMutation({
    mutationFn: (payload: MeetingCreate) => meetingService.createMeeting(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["meetings"] });
    },
  });

  const uploadFileMutation = useMutation({
    mutationFn: ({ meetingId, file }: { meetingId: number; file: File }) =>
      meetingService.uploadMeetingFile(meetingId, file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["meetings"] });
    },
  });

  const deleteMeetingMutation = useMutation({
    mutationFn: (meetingId: number) => meetingService.deleteMeeting(meetingId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["meetings"] });
    },
  });

  const retryMeetingMutation = useMutation({
    mutationFn: (meetingId: number) => meetingService.retryMeeting(meetingId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["meetings"] });
    },
  });

  return {
    meetings: meetingsQuery.data || [],
    isLoading: meetingsQuery.isLoading,
    isError: meetingsQuery.isError,
    error: meetingsQuery.error,
    refetch: meetingsQuery.refetch,
    createMeeting: createMeetingMutation.mutateAsync,
    isCreating: createMeetingMutation.isPending,
    uploadFile: uploadFileMutation.mutateAsync,
    isUploading: uploadFileMutation.isPending,
    deleteMeeting: deleteMeetingMutation.mutateAsync,
    isDeleting: deleteMeetingMutation.isPending,
    retryMeeting: retryMeetingMutation.mutateAsync,
    isRetrying: retryMeetingMutation.isPending,
  };
}
