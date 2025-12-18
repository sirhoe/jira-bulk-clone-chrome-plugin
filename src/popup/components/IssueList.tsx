import type { SelectedIssue } from '../../shared/types';

interface IssueListProps {
  issues: SelectedIssue[];
}

export function IssueList({ issues }: IssueListProps) {
  return (
    <>
      <div className="issue-count">
        <div>
          <div className="count">{issues.length}</div>
          <div className="label">issue{issues.length !== 1 ? 's' : ''} selected</div>
        </div>
      </div>

      <div className="issue-list">
        {issues.map((issue) => (
          <div key={issue.key} className="issue-item">
            <span className="issue-key">{issue.key}</span>
            <span className="issue-summary">{issue.summary}</span>
          </div>
        ))}
      </div>
    </>
  );
}
