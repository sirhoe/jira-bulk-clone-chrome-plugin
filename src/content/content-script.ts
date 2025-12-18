import type { SelectedIssue } from '../shared/types';
import type { MessageType } from '../shared/messages';

function extractIssueKey(element: Element): string | null {
  const keyPatterns = [
    'data-issuekey',
    'data-issue-key',
    'data-key',
  ];

  for (const attr of keyPatterns) {
    const value = element.getAttribute(attr);
    if (value && /^[A-Z]+-\d+$/.test(value)) {
      return value;
    }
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
}

function extractSummary(element: Element): string {
  const summarySelectors = [
    '[data-testid*="summary"]',
    '.issue-summary',
    '.summary',
    'td:nth-child(2)',
    'a[href*="/browse/"]',
  ];

  for (const selector of summarySelectors) {
    const summaryEl = element.querySelector(selector);
    if (summaryEl) {
      const text = summaryEl.textContent?.trim();
      if (text && text.length > 0 && !/^[A-Z]+-\d+$/.test(text)) {
        return text;
      }
    }
  }

  return '';
}

function getSelectedIssues(): SelectedIssue[] {
  const issues: SelectedIssue[] = [];
  const seenKeys = new Set<string>();

  const checkboxes = document.querySelectorAll(
    'input[type="checkbox"]:checked'
  );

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
        const summary = extractSummary(row);
        issues.push({
          key: issueKey,
          summary: summary || issueKey,
          url: `${window.location.origin}/browse/${issueKey}`,
        });
      }
    }
  }

  if (issues.length === 0) {
    const selectedRows = document.querySelectorAll(
      '[aria-selected="true"], .selected-row, [data-selected="true"], tr.selected'
    );

    for (const row of selectedRows) {
      const issueKey = extractIssueKey(row);
      if (issueKey && !seenKeys.has(issueKey)) {
        seenKeys.add(issueKey);
        const summary = extractSummary(row);
        issues.push({
          key: issueKey,
          summary: summary || issueKey,
          url: `${window.location.origin}/browse/${issueKey}`,
        });
      }
    }
  }

  return issues;
}

chrome.runtime.onMessage.addListener(
  (message: MessageType, _sender, sendResponse) => {
    if (message.type === 'GET_SELECTED_ISSUES') {
      const issues = getSelectedIssues();
      sendResponse({ type: 'GET_SELECTED_ISSUES_RESPONSE', issues });
    }
    return true;
  }
);

console.log('Jira Bulk Clone: Content script loaded');
