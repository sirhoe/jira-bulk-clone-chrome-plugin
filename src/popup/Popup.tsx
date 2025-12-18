import { useState, useEffect, useCallback } from 'react';
import type { SelectedIssue, CloneJob, CloneSummary, LogEntry } from '../shared/types';
import type { MessageType } from '../shared/messages';
import { IssueList } from './components/IssueList';
import { CloneButton } from './components/CloneButton';
import { ProgressLog } from './components/ProgressLog';
import { Summary } from './components/Summary';

type PopupStatus = 'loading' | 'idle' | 'not_jira' | 'cloning' | 'complete' | 'error';

interface PopupState {
  status: PopupStatus;
  selectedIssues: SelectedIssue[];
  logs: LogEntry[];
  summary: CloneSummary | null;
  error: string | null;
  progress: number;
  total: number;
}

export function Popup() {
  const [state, setState] = useState<PopupState>({
    status: 'loading',
    selectedIssues: [],
    logs: [],
    summary: null,
    error: null,
    progress: 0,
    total: 0,
  });

  // Function to extract selected issues directly from the page
  // This runs in the page context via chrome.scripting.executeScript
  const getSelectedIssuesFromPage = () => {
    const issues: Array<{ key: string; summary: string; url: string }> = [];
    const seenKeys = new Set<string>();

    const extractIssueKey = (element: Element): string | null => {
      const keyPatterns = ['data-issuekey', 'data-issue-key', 'data-key'];
      for (const attr of keyPatterns) {
        const value = element.getAttribute(attr);
        if (value && /^[A-Z]+-\d+$/.test(value)) return value;
      }
      const testId = element.getAttribute('data-testid');
      if (testId) {
        const match = testId.match(/([A-Z]+-\d+)/);
        if (match) return match[1];
      }
      const link = element.querySelector('a[href*="/browse/"]');
      if (link) {
        const href = link.getAttribute('href');
        const match = href?.match(/\/browse\/([A-Z]+-\d+)/);
        if (match) return match[1];
      }
      const textMatch = element.textContent?.match(/\b([A-Z]+-\d+)\b/);
      return textMatch ? textMatch[1] : null;
    };

    const extractSummary = (element: Element): string => {
      const summarySelectors = ['[data-testid*="summary"]', '.issue-summary', '.summary', 'td:nth-child(2)', 'a[href*="/browse/"]'];
      for (const selector of summarySelectors) {
        const summaryEl = element.querySelector(selector);
        if (summaryEl) {
          const text = summaryEl.textContent?.trim();
          if (text && text.length > 0 && !/^[A-Z]+-\d+$/.test(text)) return text;
        }
      }
      return '';
    };

    // Check for checked checkboxes
    const checkboxes = document.querySelectorAll('input[type="checkbox"]:checked');
    for (const checkbox of checkboxes) {
      const row = checkbox.closest('[data-issuekey]')
        || checkbox.closest('[data-issue-key]')
        || checkbox.closest('tr[data-testid]')
        || checkbox.closest('tr')
        || checkbox.closest('[role="row"]')
        || checkbox.closest('[data-testid*="issue"]');
      if (row) {
        const issueKey = extractIssueKey(row);
        if (issueKey && !seenKeys.has(issueKey)) {
          seenKeys.add(issueKey);
          issues.push({
            key: issueKey,
            summary: extractSummary(row) || issueKey,
            url: `${window.location.origin}/browse/${issueKey}`,
          });
        }
      }
    }

    // Fallback: check for selected rows
    if (issues.length === 0) {
      const selectedRows = document.querySelectorAll('[aria-selected="true"], .selected-row, [data-selected="true"], tr.selected');
      for (const row of selectedRows) {
        const issueKey = extractIssueKey(row);
        if (issueKey && !seenKeys.has(issueKey)) {
          seenKeys.add(issueKey);
          issues.push({
            key: issueKey,
            summary: extractSummary(row) || issueKey,
            url: `${window.location.origin}/browse/${issueKey}`,
          });
        }
      }
    }

    return issues;
  };

  const loadSelectedIssues = useCallback(async () => {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

      if (!tab?.url || !tab.url.includes('.atlassian.net/issues')) {
        setState((prev) => ({ ...prev, status: 'not_jira' }));
        return;
      }

      if (!tab.id) {
        setState((prev) => ({ ...prev, status: 'error', error: 'Cannot access tab' }));
        return;
      }

      // Use chrome.scripting.executeScript to directly run code in the page
      // This is more reliable than content script messaging
      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: getSelectedIssuesFromPage,
      });

      const issues = results[0]?.result || [];

      setState((prev) => ({
        ...prev,
        status: 'idle',
        selectedIssues: issues,
      }));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      console.error('Error loading selected issues:', message);
      setState((prev) => ({
        ...prev,
        status: 'error',
        error: message,
      }));
    }
  }, []);

  const loadCurrentJob = useCallback(async () => {
    try {
      const response = await chrome.runtime.sendMessage({
        type: 'GET_CURRENT_JOB',
      });

      if (response?.job) {
        const job = response.job as CloneJob;

        if (job.status === 'running') {
          setState((prev) => ({
            ...prev,
            status: 'cloning',
            logs: job.logs,
            progress: job.progress,
            total: job.issues.length,
          }));
        } else if (job.status === 'complete') {
          const summary: CloneSummary = {
            total: job.issues.length,
            successful: job.results.filter((r) => r.success).length,
            failed: job.results.filter((r) => !r.success).length,
            clonedIssues: job.results
              .filter((r) => r.success && r.clonedKey)
              .map((r) => ({ original: r.originalKey, clone: r.clonedKey! })),
            errors: job.results
              .filter((r) => !r.success)
              .map((r) => ({ original: r.originalKey, error: r.error || 'Unknown error' })),
            duration: (job.endTime || Date.now()) - (job.startTime || Date.now()),
          };

          setState((prev) => ({
            ...prev,
            status: 'complete',
            summary,
            logs: job.logs,
          }));
        }
      }
    } catch {
      // Ignore errors - job might not exist
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      await loadCurrentJob();
      if (state.status === 'loading') {
        await loadSelectedIssues();
      }
    };
    init();
  }, [loadCurrentJob, loadSelectedIssues, state.status]);

  useEffect(() => {
    const handleMessage = (message: MessageType) => {
      if (message.type === 'CLONE_PROGRESS') {
        setState((prev) => ({
          ...prev,
          status: 'cloning',
          logs: message.job.logs,
          progress: message.job.progress,
          total: message.job.issues.length,
        }));
      } else if (message.type === 'CLONE_LOG') {
        setState((prev) => ({
          ...prev,
          logs: [...prev.logs, message.entry],
        }));
      } else if (message.type === 'CLONE_COMPLETE') {
        setState((prev) => ({
          ...prev,
          status: 'complete',
          summary: message.summary,
        }));
      } else if (message.type === 'CLONE_ERROR') {
        setState((prev) => ({
          ...prev,
          status: 'error',
          error: message.error,
        }));
      }
    };

    chrome.runtime.onMessage.addListener(handleMessage);
    return () => chrome.runtime.onMessage.removeListener(handleMessage);
  }, []);

  const handleClone = async () => {
    setState((prev) => ({
      ...prev,
      status: 'cloning',
      logs: [],
      progress: 0,
      total: prev.selectedIssues.length,
    }));

    try {
      await chrome.runtime.sendMessage({
        type: 'START_CLONE',
        issues: state.selectedIssues,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      setState((prev) => ({
        ...prev,
        status: 'error',
        error: message,
      }));
    }
  };

  const handleReset = async () => {
    try {
      await chrome.runtime.sendMessage({ type: 'RESET_CURRENT_JOB' });
    } catch {
      // Ignore (e.g. background unavailable) and proceed with local reset
      await chrome.storage.local.remove('currentJob');
    }
    setState({
      status: 'loading',
      selectedIssues: [],
      logs: [],
      summary: null,
      error: null,
      progress: 0,
      total: 0,
    });
    await loadSelectedIssues();
  };

  const handleOpenBulkMovePage = async () => {
    if (!state.summary?.clonedIssues.length) {
      return;
    }

    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const baseUrl = tab?.url ? new URL(tab.url).origin : '';

      if (!baseUrl) {
        console.error('Cannot determine Jira base URL');
        return;
      }

      // Build JQL to select the cloned issues
      const clonedKeys = state.summary.clonedIssues.map((i) => i.clone);
      const jql = `key in (${clonedKeys.join(',')})`;

      // Open the bulk edit page with the JQL
      const bulkEditUrl = `${baseUrl}/secure/views/bulkedit/BulkEdit1!default.jspa?reset=true&jql=${encodeURIComponent(jql)}`;

      // Create and focus the new tab
      await chrome.tabs.create({
        url: bulkEditUrl,
        active: true,
      });
    } catch (error) {
      console.error('Error opening bulk move page:', error);
    }
  };

  return (
    <div className="popup-container">
      <header className="header">
        <h1>Jira Bulk Clone</h1>
        <p>Clone multiple issues at once</p>
      </header>

      <div className="content">
        {state.status === 'loading' && (
          <div className="loading">
            <div className="spinner" />
            Loading...
          </div>
        )}

        {state.status === 'not_jira' && (
          <div className="not-jira-page">
            <h2>Not a Jira Search Page</h2>
            <p>
              Navigate to a Jira issue search page (*.atlassian.net/issues/*)
              to use this extension.
            </p>
          </div>
        )}

        {state.status === 'idle' && (
          <>
            {state.selectedIssues.length === 0 ? (
              <div className="no-issues">
                <h2>No Issues Selected</h2>
                <p>
                  Select issues on the Jira search page by clicking
                  their checkboxes, then click this extension again.
                </p>
              </div>
            ) : (
              <>
                <IssueList issues={state.selectedIssues} />
                <CloneButton
                  count={state.selectedIssues.length}
                  onClick={handleClone}
                  disabled={false}
                />
              </>
            )}
          </>
        )}

        {state.status === 'cloning' && (
          <>
            <ProgressLog
              logs={state.logs}
              progress={state.progress}
              total={state.total}
            />
            <button
              className="reset-button"
              style={{ marginTop: 16, backgroundColor: '#ffebe6', color: '#bf2600', borderColor: '#ffbdad' }}
              onClick={handleReset}
            >
              Stop & Reset
            </button>
          </>
        )}

        {state.status === 'complete' && state.summary && (
          <Summary
            summary={state.summary}
            onReset={handleReset}
            onOpenBulkMovePage={handleOpenBulkMovePage}
          />
        )}

        {state.status === 'error' && (
          <>
            <div className="error-message">
              {state.error || 'An unknown error occurred'}
            </div>
            <button className="reset-button" onClick={handleReset}>
              Try Again
            </button>
          </>
        )}
      </div>
    </div>
  );
}
