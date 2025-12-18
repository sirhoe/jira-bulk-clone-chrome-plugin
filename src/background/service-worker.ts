import type { SelectedIssue, CloneJob, CloneSummary, LogEntry, CloneResult } from '../shared/types';
import type { MessageType } from '../shared/messages';
import { STORAGE_KEY_CURRENT_JOB } from '../shared/constants';

let currentJob: CloneJob | null = null;

// --- Helper Functions ---

async function loadJobFromStorage(): Promise<void> {
  const result = await chrome.storage.local.get(STORAGE_KEY_CURRENT_JOB);
  currentJob = result[STORAGE_KEY_CURRENT_JOB] || null;
}

async function saveJobToStorage(): Promise<void> {
  if (currentJob) {
    await chrome.storage.local.set({ [STORAGE_KEY_CURRENT_JOB]: currentJob });
  } else {
    await chrome.storage.local.remove(STORAGE_KEY_CURRENT_JOB);
  }
}

function broadcastMessage(message: MessageType): void {
  chrome.runtime.sendMessage(message).catch(() => {
    // Popup might be closed, ignore error
  });
}

function addLog(entry: Omit<LogEntry, 'timestamp'>): void {
  if (!currentJob) return;

  const logEntry: LogEntry = {
    ...entry,
    timestamp: Date.now(),
  };

  currentJob.logs.push(logEntry);
  broadcastMessage({ type: 'CLONE_LOG', entry: logEntry });
}

// --- Clone Logic ---

async function getIssueId(baseUrl: string, key: string): Promise<string> {
  try {
    const resp = await fetch(`${baseUrl}/rest/api/3/issue/${key}?fields=id`);
    if (!resp.ok) {
      // Fallback for Jira Server / older versions?
      // Try v2
       const resp2 = await fetch(`${baseUrl}/rest/api/2/issue/${key}?fields=id`);
       if (!resp2.ok) throw new Error(`Failed to resolve issue ID for ${key}`);
       const data2 = await resp2.json();
       return data2.id;
    }
    const data = await resp.json();
    return data.id;
  } catch (e) {
    throw new Error(`Could not get ID for issue ${key}: ${e instanceof Error ? e.message : 'Unknown error'}`);
  }
}

function waitForTabLoad(tabId: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      reject(new Error('Tab load timeout'));
    }, 30000);

    const listener = (tid: number, changeInfo: chrome.tabs.TabChangeInfo) => {
      if (tid === tabId && changeInfo.status === 'complete') {
        chrome.tabs.onUpdated.removeListener(listener);
        clearTimeout(timeout);
        resolve();
      }
    };
    chrome.tabs.onUpdated.addListener(listener);
  });
}

// Send message to tab with retry logic
async function sendMessageWithRetry(
  tabId: number,
  message: MessageType,
  maxRetries = 5,
  delayMs = 1000
): Promise<void> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      await chrome.tabs.sendMessage(tabId, message);
      return; // Success
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      console.log(`Message send attempt ${attempt + 1} failed: ${lastError.message}`);

      if (attempt < maxRetries - 1) {
        // Wait before retry, with exponential backoff
        await new Promise(r => setTimeout(r, delayMs * (attempt + 1)));
      }
    }
  }

  throw new Error(`Failed to send message after ${maxRetries} attempts: ${lastError?.message}`);
}

function waitForCloneResult(tabId: number, originalKey: string, timeoutMs = 60000): Promise<string> {
  return new Promise((resolve, reject) => {
    let isResolved = false;
    const timeout = setTimeout(() => {
      if (!isResolved) {
        chrome.tabs.onUpdated.removeListener(listener);
        chrome.runtime.onMessage.removeListener(messageListener);
        reject(new Error('Timeout waiting for clone result'));
      }
    }, timeoutMs);

    const cleanup = () => {
      isResolved = true;
      clearTimeout(timeout);
      chrome.tabs.onUpdated.removeListener(listener);
      chrome.runtime.onMessage.removeListener(messageListener);
    };

    // Listen for URL updates (Success/Redirect)
    const listener = (tid: number, changeInfo: chrome.tabs.TabChangeInfo, tab: chrome.tabs.Tab) => {
      if (tid === tabId && changeInfo.status === 'complete' && tab.url) {
        // Check if URL matches /browse/NEW-KEY
        const match = tab.url.match(/\/browse\/([A-Z]+-\d+)/);
        if (match) {
          const newKey = match[1];
          // If we see the OLD key, it implies we might have just loaded the original page or cancelled?
          // But usually clone redirects to NEW key.
          if (newKey !== originalKey) {
            cleanup();
            resolve(newKey);
          }
        }
      }
    };

    // Listen for error messages from content script
    const messageListener = (message: MessageType, sender: chrome.runtime.MessageSender) => {
      if (sender.tab?.id === tabId && message.type === 'CLONE_ACTION_ERROR') {
        cleanup();
        reject(new Error(message.error));
      }
    };

    chrome.tabs.onUpdated.addListener(listener);
    chrome.runtime.onMessage.addListener(messageListener);
  });
}

async function cloneOneIssue(baseUrl: string, issue: SelectedIssue): Promise<CloneResult> {
  let tabId: number | undefined;
  try {
    addLog({
      issueKey: issue.key,
      status: 'cloning',
      message: `Preparing to clone ${issue.key}...`,
    });

    // 1. Get Issue ID
    const issueId = await getIssueId(baseUrl, issue.key);

    // 2. Open Tab (Headless/Background)
    addLog({
        issueKey: issue.key,
        status: 'cloning',
        message: 'Opening clone form...',
    });
    
    const tab = await chrome.tabs.create({
      url: `${baseUrl}/secure/CloneIssueDetails!default.jspa?id=${issueId}`,
      active: false,
    });
    tabId = tab.id;

    if (!tabId) throw new Error('Failed to create tab');

    // 3. Wait for load
    await waitForTabLoad(tabId);

    // 4. Trigger Automation
    addLog({
        issueKey: issue.key,
        status: 'cloning',
        message: 'Submitting clone form...',
    });

    // Give a buffer for content script injection
    await new Promise(r => setTimeout(r, 1500));

    // Send message with retry logic in case content script isn't ready
    await sendMessageWithRetry(tabId, { type: 'EXECUTE_CLONE_ACTION' });

    // 5. Wait for Result
    const newKey = await waitForCloneResult(tabId, issue.key);

    addLog({
        issueKey: issue.key,
        status: 'success',
        message: `Successfully cloned ${issue.key} → ${newKey}`,
        newIssueKey: newKey
    });

    return {
      originalKey: issue.key,
      success: true,
      clonedKey: newKey,
    };

  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    addLog({
      issueKey: issue.key,
      status: 'error',
      message: `Failed: ${msg}`,
    });
    return {
      originalKey: issue.key,
      success: false,
      error: msg,
    };
  } finally {
    if (tabId) {
      try {
        await chrome.tabs.remove(tabId);
      } catch {
        // Ignore if tab already closed
      }
    }
  }
}

async function processCloneJob(
  issues: SelectedIssue[],
  baseUrl: string
): Promise<void> {
  currentJob = {
    id: crypto.randomUUID(),
    issues,
    status: 'running',
    progress: 0,
    results: [],
    logs: [],
    startTime: Date.now(),
  };

  await saveJobToStorage();
  broadcastMessage({ type: 'CLONE_PROGRESS', job: currentJob });

  try {
    for (const issue of issues) {
      if (!currentJob) {
        console.log('Clone job was cancelled');
        return;
      }

      const result = await cloneOneIssue(baseUrl, issue);
      
      if (!currentJob) {
        console.log('Clone job was cancelled');
        return;
      }

      currentJob.results.push(result);
      currentJob.progress++;
      
      await saveJobToStorage();
      broadcastMessage({ type: 'CLONE_PROGRESS', job: currentJob });
    }

    currentJob.status = 'complete';
    currentJob.endTime = Date.now();
    
    const summary: CloneSummary = {
        total: issues.length,
        successful: currentJob.results.filter((r) => r.success).length,
        failed: currentJob.results.filter((r) => !r.success).length,
        clonedIssues: currentJob.results
          .filter((r) => r.success && r.clonedKey)
          .map((r) => ({ original: r.originalKey, clone: r.clonedKey! })),
        errors: currentJob.results
          .filter((r) => !r.success)
          .map((r) => ({ original: r.originalKey, error: r.error || 'Unknown error' })),
        duration: currentJob.endTime - (currentJob.startTime || currentJob.endTime),
    };

    await saveJobToStorage();
    broadcastMessage({ type: 'CLONE_COMPLETE', summary });

  } catch (error) {
    currentJob.status = 'error';
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';

    addLog({
      issueKey: '',
      status: 'error',
      message: `Batch process failed: ${errorMessage}`,
    });

    await saveJobToStorage();
    broadcastMessage({ type: 'CLONE_ERROR', error: errorMessage });
  }
}

// --- Message Listener ---

chrome.runtime.onMessage.addListener(
  (message: MessageType, _sender, sendResponse) => {
    if (message.type === 'START_CLONE') {
      if (currentJob?.status === 'running') {
        sendResponse({
          type: 'START_CLONE_RESPONSE',
          success: false,
          error: 'A clone operation is already in progress',
        });
        return true;
      }

      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = tabs[0];
        if (!tab?.url) {
          sendResponse({
            type: 'START_CLONE_RESPONSE',
            success: false,
            error: 'Cannot determine Jira URL',
          });
          return;
        }

        const url = new URL(tab.url);
        const baseUrl = url.origin;

        processCloneJob(message.issues, baseUrl);

        sendResponse({
          type: 'START_CLONE_RESPONSE',
          success: true,
          jobId: currentJob?.id,
        });
      });

      return true;
    }

    if (message.type === 'RESET_CURRENT_JOB') {
      (async () => {
        try {
          currentJob = null;
          await saveJobToStorage();
          sendResponse({ type: 'RESET_CURRENT_JOB_RESPONSE', success: true });
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Unknown error';
          sendResponse({
            type: 'RESET_CURRENT_JOB_RESPONSE',
            success: false,
            error: errorMessage,
          });
        }
      })();

      return true;
    }

    if (message.type === 'GET_CURRENT_JOB') {
      sendResponse({
        type: 'GET_CURRENT_JOB_RESPONSE',
        job: currentJob,
      });
      return true;
    }

    return false;
  }
);

loadJobFromStorage();

console.log('Jira Bulk Clone: Service worker loaded');
