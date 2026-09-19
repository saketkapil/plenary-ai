"use client";

import React, { useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { AlertTriangle, Loader2, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface DeleteMeetingModalProps {
  isOpen: boolean;
  meetingTitle?: string;
  meetingId?: number | string | null;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  isDeleting: boolean;
}

export function DeleteMeetingModal({
  isOpen,
  meetingTitle,
  meetingId,
  onClose,
  onConfirm,
  isDeleting,
}: DeleteMeetingModalProps) {
  // Close on Escape key press
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isDeleting && isOpen) {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isDeleting, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="delete-meeting-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-md"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isDeleting) {
              onClose();
            }
          }}
        >
          <motion.div
            key="delete-meeting-panel"
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-[var(--bg-modal)] p-6 backdrop-blur-2xl shadow-2xl shadow-rose-950/40 space-y-4 relative"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-meeting-title"
            aria-describedby="delete-meeting-desc"
          >
            {/* Close Button */}
            <button
              onClick={onClose}
              disabled={isDeleting}
              className="absolute top-4 right-4 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors p-1 rounded-lg hover:bg-[var(--bg-input)] disabled:opacity-40"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Header Icon & Title */}
            <div className="flex items-center gap-3.5 pr-6">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-500/10 text-rose-500 border border-rose-500/25 flex-shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3
                  id="delete-meeting-title"
                  className="font-serif text-lg font-bold text-[var(--text-primary)]"
                >
                  Delete Meeting
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Permanent, irreversible action
                </p>
              </div>
            </div>

            {/* Warning Message Box */}
            <div
              id="delete-meeting-desc"
              className="p-3.5 rounded-xl border border-rose-500/25 bg-rose-500/5 text-xs text-[var(--text-secondary)] leading-relaxed space-y-2"
            >
              <p>
                Are you sure you want to delete{" "}
                <strong className="text-[var(--text-primary)] font-semibold">
                  &ldquo;{meetingTitle || `Meeting #${meetingId}`}&rdquo;
                </strong>
                ?
              </p>
              <p className="text-rose-600 dark:text-rose-400 font-medium flex items-start gap-1.5">
                <span>⚠️</span>
                <span>
                  This will permanently delete this meeting recording and all associated transcripts,
                  AI summaries, action items, decisions, and OCR slides from the database and storage.
                </span>
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-2.5 pt-2">
              <Button
                type="button"
                onClick={onClose}
                disabled={isDeleting}
                variant="outline"
                className="flex-1 border-[var(--border-color)] text-[var(--text-secondary)] hover:bg-[var(--bg-input)] cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={onConfirm}
                disabled={isDeleting}
                className="flex-1 bg-gradient-to-r from-rose-700 via-rose-800 to-red-800 hover:from-rose-800 hover:to-red-900 text-white font-semibold shadow-lg shadow-rose-950/40 border border-rose-500/40 cursor-pointer"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4 mr-2" />
                    Delete Permanently
                  </>
                )}
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
