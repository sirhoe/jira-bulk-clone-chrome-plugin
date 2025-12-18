import type { MessageType } from '../shared/messages';

console.log('Jira Clone Automation: Script loaded');

function log(msg: string) {
  console.log(`[CloneAutomation] ${msg}`);
}

// Robust element waiting using MutationObserver
function waitForElement(
  selectors: string | string[],
  options: { timeout?: number; parent?: Element } = {}
): Promise<Element> {
  const { timeout = 30000, parent = document.body } = options;
  const selectorList = Array.isArray(selectors) ? selectors : [selectors];

  return new Promise((resolve, reject) => {
    // First check if element already exists
    for (const selector of selectorList) {
      const existing = parent.querySelector(selector);
      if (existing) {
        log(`Found element immediately: ${selector}`);
        resolve(existing);
        return;
      }
    }

    log(`Waiting for element(s): ${selectorList.join(' | ')}`);

    let observer: MutationObserver | null = null;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    observer = new MutationObserver(() => {
      for (const selector of selectorList) {
        const element = parent.querySelector(selector);
        if (element) {
          log(`Found element after DOM change: ${selector}`);
          cleanup();
          resolve(element);
          return;
        }
      }
    });

    observer.observe(parent, {
      childList: true,
      subtree: true,
      attributes: true,
    });

    timeoutId = setTimeout(() => {
      cleanup();
      reject(new Error(`Timeout waiting for element(s): ${selectorList.join(' | ')}`));
    }, timeout);
  });
}

// Wait for any of multiple possible forms to be ready
async function waitForFormReady(): Promise<'legacy' | 'modern'> {
  // Legacy Jira form selectors
  const legacySelectors = [
    '#summary',
    'input[name="summary"]',
    '#clone-issue-form',
  ];

  // Modern Jira form selectors (data-testid based)
  const modernSelectors = [
    '[data-testid="issue-create.common.ui.fields.summary-field.summary-field"]',
    '[data-testid="issue.views.issue-base.foundation.summary.heading"]',
    '[data-testid="issue-create-modal.summary-field"]',
  ];

  const allSelectors = [...legacySelectors, ...modernSelectors];

  try {
    const element = await waitForElement(allSelectors, { timeout: 30000 });

    // Determine which type of form we found
    for (const selector of legacySelectors) {
      if (element.matches(selector) || document.querySelector(selector)) {
        log('Detected legacy Jira clone form');
        return 'legacy';
      }
    }

    log('Detected modern Jira form');
    return 'modern';
  } catch {
    throw new Error('Clone form did not load within timeout');
  }
}

// Dispatch proper events for form interactions
function dispatchInputEvents(element: HTMLInputElement | HTMLElement) {
  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
  element.dispatchEvent(new Event('blur', { bubbles: true }));
}

// Handle checkbox interaction robustly
function setCheckbox(checkbox: HTMLInputElement, checked: boolean) {
  if (checkbox.checked !== checked) {
    checkbox.click();
    // Also set directly in case click didn't work
    checkbox.checked = checked;
    dispatchInputEvents(checkbox);
  }
}

// Find and click submit button with retry
async function findAndClickSubmit(): Promise<void> {
  const submitSelectors = [
    // Legacy Jira selectors
    '#create-issue-submit',
    '#issue-create-submit',
    '#clone-submit',
    'input[type="submit"][name="Create"]',
    'input[type="submit"].aui-button-primary',
    'button[type="submit"].aui-button-primary',
    '#create_submit',
    // Modern Jira selectors
    '[data-testid="issue-create.common.ui.footer.submit-button"]',
    '[data-testid="create-issue-dialog.footer.create-button"]',
    'button[type="submit"]',
    // Generic fallback
    'form button[type="submit"]',
    'form input[type="submit"]',
  ];

  try {
    const submitBtn = await waitForElement(submitSelectors, { timeout: 10000 });

    if (submitBtn instanceof HTMLButtonElement || submitBtn instanceof HTMLInputElement) {
      // Check if button is disabled
      if (submitBtn.disabled) {
        log('Submit button is disabled, waiting for it to be enabled...');
        await new Promise<void>((resolve, reject) => {
          const checkInterval = setInterval(() => {
            if (!submitBtn.disabled) {
              clearInterval(checkInterval);
              resolve();
            }
          }, 200);
          setTimeout(() => {
            clearInterval(checkInterval);
            reject(new Error('Submit button remained disabled'));
          }, 10000);
        });
      }
    }

    log('Clicking submit button');
    (submitBtn as HTMLElement).click();

    // Also try form submission as backup
    const form = submitBtn.closest('form');
    if (form) {
      log('Also triggering form submit event');
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    }
  } catch (error) {
    // Last resort: try to find any visible submit-like button
    const allButtons = document.querySelectorAll('button, input[type="submit"]');
    for (const btn of allButtons) {
      const text = btn.textContent?.toLowerCase() || '';
      const value = (btn as HTMLInputElement).value?.toLowerCase() || '';
      if (text.includes('create') || text.includes('clone') || value.includes('create') || value.includes('clone')) {
        log(`Found fallback submit button with text: ${text || value}`);
        (btn as HTMLElement).click();
        return;
      }
    }
    throw error;
  }
}

async function handleLegacyForm(): Promise<void> {
  // Wait a bit for all form elements to stabilize
  await new Promise(r => setTimeout(r, 500));

  // 1. Verify summary field exists (Jira fills it automatically with "CLONE - " prefix)
  const summarySelectors = [
    '#summary',
    'input[name="summary"]',
    'input[id*="summary"]',
  ];

  try {
    await waitForElement(summarySelectors, { timeout: 10000 });
    log('Summary field found and pre-filled by Jira');
  } catch {
    log('Warning: Summary field not found, continuing anyway...');
  }

  // 2. Handle Checkboxes (Attachments, Links, SubTasks)
  const checkboxConfig = [
    { id: 'cloneAttachments', label: 'Clone attachments' },
    { id: 'cloneLinks', label: 'Clone links' },
    { id: 'cloneSubTasks', label: 'Clone subtasks' },
  ];

  for (const { id, label } of checkboxConfig) {
    const checkbox = document.getElementById(id) as HTMLInputElement;
    if (checkbox) {
      setCheckbox(checkbox, true);
      log(`Enabled: ${label}`);
    } else {
      // Try finding by label text
      const labels = document.querySelectorAll('label');
      for (const labelEl of labels) {
        if (labelEl.textContent?.toLowerCase().includes(label.toLowerCase())) {
          const input = labelEl.querySelector('input[type="checkbox"]') ||
                       document.getElementById(labelEl.htmlFor);
          if (input instanceof HTMLInputElement) {
            setCheckbox(input, true);
            log(`Enabled via label: ${label}`);
            break;
          }
        }
      }
    }
  }

  // 3. Small delay to let any form validation run
  await new Promise(r => setTimeout(r, 300));

  // 4. Submit Form
  await findAndClickSubmit();
}

async function handleModernForm(): Promise<void> {
  log('Modern form detected - attempting to find and click submit');

  // Modern Jira forms are more JavaScript-heavy, wait a bit longer
  await new Promise(r => setTimeout(r, 1000));

  // For modern forms, the clone dialog should have pre-filled options
  // Just need to find and click the submit/create button
  await findAndClickSubmit();
}

async function attemptClone(): Promise<void> {
  try {
    log('Starting clone automation...');

    // Detect form type and wait for it to be ready
    const formType = await waitForFormReady();

    if (formType === 'legacy') {
      await handleLegacyForm();
    } else {
      await handleModernForm();
    }

    log('Clone action completed successfully');

  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    log(`Error: ${msg}`);

    // Log current page state for debugging
    log(`Current URL: ${window.location.href}`);
    log(`Document ready state: ${document.readyState}`);

    chrome.runtime.sendMessage({
      type: 'CLONE_ACTION_ERROR',
      error: msg
    });
  }
}

chrome.runtime.onMessage.addListener((message: MessageType) => {
  if (message.type === 'EXECUTE_CLONE_ACTION') {
    log('Received EXECUTE_CLONE_ACTION');
    attemptClone();
  }
});
