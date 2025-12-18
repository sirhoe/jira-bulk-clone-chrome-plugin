import { useState, useEffect, useCallback } from 'react';
import type { SelectedIssue, LogEntry, CloneSummary, CloneJob } from '../../shared/types';
import type { MessageType } from '../../shared/messages';

interface UseCloneProcessResult {
  isCloning: boolean;
  logs: LogEntry[];
  summary: CloneSummary | null;
  error: string | null;
  progress: number;
  total: number;
  startClone: (issues: SelectedIssue[]) => Promise<void>;
  reset: () => Promise<void>;
}

export function useCloneProcess(): UseCloneProcessResult {
  const [isCloning, setIsCloning] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [summary, setSummary] = useState<CloneSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    const handleMessage = (message: MessageType) => {
      if (message.type === 'CLONE_PROGRESS') {
        setIsCloning(true);
        setLogs(message.job.logs);
        setProgress(message.job.progress);
        setTotal(message.job.issues.length);
      } else if (message.type === 'CLONE_LOG') {
        setLogs((prev) => [...prev, message.entry]);
      } else if (message.type === 'CLONE_COMPLETE') {
        setIsCloning(false);
        setSummary(message.summary);
      } else if (message.type === 'CLONE_ERROR') {
        setIsCloning(false);
        setError(message.error);
      }
    };

    chrome.runtime.onMessage.addListener(handleMessage);
    return () => chrome.runtime.onMessage.removeListener(handleMessage);
  }, []);

  const startClone = useCallback(async (issues: SelectedIssue[]) => {
    setIsCloning(true);
    setLogs([]);
    setSummary(null);
    setError(null);
    setProgress(0);
    setTotal(issues.length);

    try {
      const response = await chrome.runtime.sendMessage({
        type: 'START_CLONE',
        issues,
      });

      if (!response?.success) {
        setError(response?.error || 'Failed to start clone process');
        setIsCloning(false);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      setError(message);
      setIsCloning(false);
    }
  }, []);

  const reset = useCallback(async () => {
    try {
      await chrome.runtime.sendMessage({ type: 'RESET_CURRENT_JOB' });
    } catch {
      await chrome.storage.local.remove('currentJob');
    }
    setIsCloning(false);
    setLogs([]);
    setSummary(null);
    setError(null);
    setProgress(0);
    setTotal(0);
  }, []);

  useEffect(() => {
    const loadCurrentJob = async () => {
      try {
        const response = await chrome.runtime.sendMessage({
          type: 'GET_CURRENT_JOB',
        });

        if (response?.job) {
          const job = response.job as CloneJob;
          if (job.status === 'running') {
            setIsCloning(true);
            setLogs(job.logs);
            setProgress(job.progress);
            setTotal(job.issues.length);
          }
        }
      } catch {
        // Ignore
      }
    };

    loadCurrentJob();
  }, []);

  return {
    isCloning,
    logs,
    summary,
    error,
    progress,
    total,
    startClone,
    reset,
  };
}
