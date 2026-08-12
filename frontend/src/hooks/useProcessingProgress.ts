import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/contexts/AuthContext";

export interface ProgressEventData {
  event: string;
  progress: number;
  meeting_id: number;
  error?: string | null;
  timestamp?: string;
}

export function useProcessingProgress(meetingId: number | null) {
  const { token } = useAuth();
  const [progressData, setProgressData] = useState<ProgressEventData | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (!meetingId || !token) return;

    // Build WebSocket URL
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const host = process.env.NEXT_PUBLIC_API_URL
      ? process.env.NEXT_PUBLIC_API_URL.replace(/^https?:\/\//, "")
      : "localhost:8000";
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
