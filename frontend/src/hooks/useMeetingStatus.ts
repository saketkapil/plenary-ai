import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { meetingService } from "@/services/meetingService";
import { MeetingProcessStatus } from "@/types";

export function useMeetingStatus(meetingId: number | null) {
  const queryClient = useQueryClient();

  const statusQuery = useQuery<MeetingProcessStatus | null>({
    queryKey: ["meetingStatus", meetingId],
    queryFn: () => (meetingId ? meetingService.getMeetingStatus(meetingId) : Promise.resolve(null)),
    enabled: !!meetingId,
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data) return 3000;
      const terminalStatuses = ["completed", "summary_ready", "embedding_complete", "failed"];
      return terminalStatuses.includes(data.status?.toLowerCase()) ? false : 3000;
    },
  });

  const retryMutation = useMutation({
    mutationFn: () => {
      if (!meetingId) throw new Error("No meeting ID specified");
      return meetingService.retryMeeting(meetingId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["meetingStatus", meetingId] });
      queryClient.invalidateQueries({ queryKey: ["meetings"] });
    },
  });

  return {
    statusData: statusQuery.data,
    isLoading: statusQuery.isLoading,
    isError: statusQuery.isError,
    retry: retryMutation.mutateAsync,
    isRetrying: retryMutation.isPending,
  };
}
