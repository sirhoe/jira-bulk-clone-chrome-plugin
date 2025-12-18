import type { SelectedIssue, CloneJob, CloneSummary, LogEntry } from './types';

export type MessageType =
  // Clone messages
  | { type: 'GET_SELECTED_ISSUES' }
  | { type: 'GET_SELECTED_ISSUES_RESPONSE'; issues: SelectedIssue[] }
  | { type: 'START_CLONE'; issues: SelectedIssue[] }
  | { type: 'START_CLONE_RESPONSE'; success: boolean; jobId?: string; error?: string }
  | { type: 'RESET_CURRENT_JOB' }
  | { type: 'RESET_CURRENT_JOB_RESPONSE'; success: boolean; error?: string }
  | { type: 'CLONE_PROGRESS'; job: CloneJob }
  | { type: 'CLONE_LOG'; entry: LogEntry }
  | { type: 'CLONE_COMPLETE'; summary: CloneSummary }
  | { type: 'CLONE_ERROR'; error: string }
  | { type: 'GET_CURRENT_JOB' }
  | { type: 'GET_CURRENT_JOB_RESPONSE'; job: CloneJob | null }
  | { type: 'EXECUTE_CLONE_ACTION' }
  | { type: 'CLONE_ACTION_ERROR'; error: string };

export function isMessage(msg: unknown): msg is MessageType {
  return typeof msg === 'object' && msg !== null && 'type' in msg;
}
