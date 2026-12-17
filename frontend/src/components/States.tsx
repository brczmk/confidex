import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ApiError } from '../services/api';

/** Spinner shown after a short delay to avoid flicker on fast responses. */
export function Loading({ label = 'Loading…' }: { label?: string }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setVisible(true), 200);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="state" role="status" aria-live="polite">
      {visible ? (
        <>
          <span className="spinner" aria-hidden="true" />
          <span>{label}</span>
        </>
      ) : (
        <span className="visually-hidden">{label}</span>
      )}
    </div>
  );
}

export function userMessage(error: ApiError): string {
  if (error.code === 'INSUFFICIENT_QUESTIONS') {
    const n = error.availableCount;
    return n === undefined
      ? 'Not enough questions are available for this selection.'
      : `Only ${n} questions are available for this selection.`;
  }
  if (error.status === 404) return "We couldn't find that.";
  if (error.status === 400) return 'Please check your input.';
  return 'Something went wrong. Please try again.';
}

export function ErrorState({
  error,
  onRetry,
  title = 'Something went wrong',
}: {
  error: ApiError;
  onRetry?: () => void;
  title?: string;
}) {
  return (
    <div className="state state-error" role="alert">
      <h2>{title}</h2>
      <p>
        {error.isNetworkError
          ? 'The server could not be reached. Is the backend running?'
          : userMessage(error)}
      </p>
      {error.requestId && <p className="hint">Reference: {error.requestId}</p>}
      {onRetry && (
        <button type="button" className="btn" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="state">
      <h2>{title}</h2>
      {children}
    </div>
  );
}

export function NotFound({ title = 'Not found', message }: { title?: string; message?: string }) {
  return (
    <div className="state">
      <h1 tabIndex={-1}>{title}</h1>
      <p>{message ?? "We couldn't find that."}</p>
      <Link className="btn" to="/">
        Back to dashboard
      </Link>
    </div>
  );
}
