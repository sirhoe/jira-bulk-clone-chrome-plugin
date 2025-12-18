import type { CloneSummary } from '../../shared/types';

interface SummaryProps {
  summary: CloneSummary;
  onReset: () => void;
  onOpenBulkMovePage: () => void;
}

function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  if (minutes > 0) {
    return `${minutes}m ${remainingSeconds}s`;
  }
  return `${remainingSeconds}s`;
}

export function Summary({ summary, onReset, onOpenBulkMovePage }: SummaryProps) {
  return (
    <div className="summary-container">
      <h2 style={{ marginBottom: 16 }}>Clone Complete</h2>

      <div className="summary-stats">
        <div className="stat">
          <div className="stat-value success">{summary.successful}</div>
          <div className="stat-label">Successful</div>
        </div>
        <div className="stat">
          <div className="stat-value error">{summary.failed}</div>
          <div className="stat-label">Failed</div>
        </div>
      </div>

      <div className="summary-duration">
        Completed in {formatDuration(summary.duration)}
      </div>

      {summary.clonedIssues.length > 0 && (
        <div className="cloned-list">
          <h3 style={{ fontSize: 13, marginBottom: 8, color: '#172b4d' }}>
            Cloned Issues:
          </h3>
          {summary.clonedIssues.map((item) => (
            <div key={item.original} className="cloned-item">
              <span>{item.original}</span>
              <span className="arrow">→</span>
              <a
                href={`https://atlassian.net/browse/${item.clone}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  e.preventDefault();
                  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
                    if (tab?.url) {
                      const url = new URL(tab.url);
                      chrome.tabs.create({
                        url: `${url.origin}/browse/${item.clone}`,
                      });
                    }
                  });
                }}
              >
                {item.clone}
              </a>
            </div>
          ))}
        </div>
      )}

      {summary.errors.length > 0 && (
        <div className="error-list" style={{ marginBottom: 16, textAlign: 'left' }}>
          <h3 style={{ fontSize: 13, marginBottom: 8, color: '#bf2600' }}>
            Errors:
          </h3>
          {summary.errors.map((item) => (
            <div
              key={item.original}
              style={{ fontSize: 12, color: '#bf2600', marginBottom: 4 }}
            >
              {item.original}: {item.error}
            </div>
          ))}
        </div>
      )}

      {/* Open Bulk Move Page - Only show if clones were successful */}
      {summary.clonedIssues.length > 0 && (
        <div className="move-section">
          <button
            className="move-button"
            onClick={onOpenBulkMovePage}
          >
            Open Bulk Move Page
          </button>
          <p style={{ fontSize: 11, color: '#5e6c84', marginTop: 8, marginBottom: 0 }}>
            Opens Jira's bulk move page with the cloned issues pre-selected
          </p>
        </div>
      )}

      <button className="reset-button" onClick={onReset}>
        Clone More Issues
      </button>
    </div>
  );
}
