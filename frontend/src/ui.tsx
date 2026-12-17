import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from './api';

export function friendlyMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === 'NOT_FOUND') return 'Nem találjuk, amit keresel.';
    if (err.code === 'INSUFFICIENT_QUESTIONS' && err.availableCount !== undefined)
      return `Ehhez a kiválasztáshoz csak ${err.availableCount} kérdés érhető el.`;
    if (err.status === 400) return 'Kérjük, ellenőrizd a megadott adatokat.';
  }
  return 'Hiba történt. Kérjük, próbáld újra.';
}

export function Spinner({ label }: { label?: string }) {
  return (
    <span className="spinner" role="status">
      <span className="spinner-dot" aria-hidden="true" />
      <span className={label ? undefined : 'sr-only'}>{label ?? 'Betöltés…'}</span>
    </span>
  );
}

/** Shows a skeleton only after a short delay to avoid flicker. */
export function Loading({ children }: { children?: ReactNode }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setVisible(true), 200);
    return () => clearTimeout(t);
  }, []);
  if (!visible)
    return (
      <span className="sr-only" role="status">
        Betöltés…
      </span>
    );
  return (
    <div aria-busy="true">
      <Spinner />
      {children}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const requestId = error instanceof ApiError ? error.requestId : undefined;
  return (
    <div className="state card" role="alert">
      <div className="state-icon" aria-hidden="true">
        ⚠️
      </div>
      <p className="state-title">{friendlyMessage(error)}</p>
      {requestId && <p className="muted small">Hivatkozás: {requestId}</p>}
      {onRetry && (
        <button className="btn" onClick={onRetry}>
          Újra
        </button>
      )}
    </div>
  );
}

export function NotFound({ message = 'Nem található' }: { message?: string }) {
  return (
    <div className="state card">
      <div className="state-icon" aria-hidden="true">
        🧭
      </div>
      <h1 className="state-title">{message}</h1>
      <p className="muted">Nem találtuk meg, amit kerestél.</p>
      <Link className="btn" to="/">
        Vissza a főoldalra
      </Link>
    </div>
  );
}

export interface Async<T> {
  data: T | null;
  error: unknown;
  loading: boolean;
  reload: () => void;
}

export function useAsync<T>(load: (signal: AbortSignal) => Promise<T>, deps: unknown[]): Async<T> {
  const [state, setState] = useState<{ data: T | null; error: unknown; loading: boolean }>({
    data: null,
    error: null,
    loading: true,
  });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    load(controller.signal)
      .then((data) => setState({ data, error: null, loading: false }))
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setState({ data: null, error, loading: false });
      });
    return () => controller.abort();
  }, [...deps, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}
