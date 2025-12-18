import { useEffect, useRef } from 'react';
import type { LogEntry } from '../../shared/types';

interface ProgressLogProps {
  logs: LogEntry[];
  progress: number;
  total: number;
}

function formatTime(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function ProgressLog({ logs, progress, total }: ProgressLogProps) {
  const logContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs]);

  const percentage = total > 0 ? Math.round((progress / total) * 100) : 0;

  return (
    <div className="progress-container">
      <div className="progress-bar">
        <div
          className="progress-bar-fill"
          style={{ width: `${percentage}%` }}
        />
      </div>

      <p style={{ marginBottom: 12, color: '#5e6c84', fontSize: 13 }}>
        Cloning {progress} of {total} issues ({percentage}%)
      </p>

      <div className="progress-log" ref={logContainerRef}>
        {logs.map((log, index) => (
          <div key={index} className={`log-entry ${log.status}`}>
            <span className="log-time">{formatTime(log.timestamp)}</span>
            <span className="log-message">{log.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
