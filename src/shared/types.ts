export interface SelectedIssue {
  key: string;
  summary: string;
  url: string;
}

export interface CloneResult {
  originalKey: string;
  success: boolean;
  clonedKey?: string;
  error?: string;
}

export interface LogEntry {
  timestamp: number;
  issueKey: string;
  status: 'pending' | 'cloning' | 'copying_attachments' | 'success' | 'error';
  message: string;
  newIssueKey?: string;
}

export interface CloneSummary {
  total: number;
  successful: number;
  failed: number;
  clonedIssues: Array<{ original: string; clone: string }>;
  errors: Array<{ original: string; error: string }>;
  duration: number;
}

export interface CloneJob {
  id: string;
  issues: SelectedIssue[];
  status: 'pending' | 'running' | 'complete' | 'error';
  progress: number;
  results: CloneResult[];
  logs: LogEntry[];
  startTime?: number;
  endTime?: number;
}
