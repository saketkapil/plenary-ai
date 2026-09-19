import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { API_BASE } from "@/lib/api";

export interface ProgressEventData {
  event: string;
  progress: number;
  meeting_id: number;
  error?: string | null;
  timestamp?: string;
}

export function useProcessingProgress(meetingId: number | null, enabled: boolean = true) {
  const { token } = useAuth();
  const [progressData, setProgressData] = useState<ProgressEventData | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (!meetingId || !token || !enabled) return;

    // Build WebSocket URL
    const isHttps = API_BASE.startsWith("https:") || (typeof window !== "undefined" && window.location.protocol === "https:");
    const protocol = isHttps ? "wss:" : "ws:";
    const host = API_BASE.replace(/^https?:\/\//, "");
    const wsUrl = `${protocol}//${host}/ws/meetings/${meetingId}?token=${token}`;


    try {
      const socket = new WebSocket(wsUrl);
      wsRef.current = socket;

      socket.onopen = () => {
        setIsConnected(true);
      };

      socket.onmessage = (event) => {
        try {
          const data: ProgressEventData = JSON.parse(event.data);
          if (data.event !== "HEARTBEAT") {
            setProgressData(data);
          }
        } catch {
          // ignore non-json messages
        }
      };

      socket.onerror = () => {
        setIsConnected(false);
      };

      socket.onclose = () => {
        setIsConnected(false);
      };

      return () => {
        socket.close();
      };
    } catch {
      setIsConnected(false);
    }
  }, [meetingId, token]);

  return { progressData, isConnected };
}
