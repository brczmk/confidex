import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ApiError,
  DIFFICULTIES,
  api,
  flattenCategories,
  type Category,
  type Difficulty,
  type QuizConfig,
} from '../api';
import { ErrorState, Loading, Spinner, friendlyMessage, useAsync } from '../ui';

const LABELS: Record<Difficulty, string> = { EASY: 'Könnyű', MEDIUM: 'Közepes', HARD: 'Nehéz' };

function CategoryCard({
  category,
  selected,
  depth,
  onSelect,
}: {
  category: Category | null;
  selected: boolean;
  depth: number;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      className={`card category${selected ? ' selected' : ''}`}
      style={depth > 0 ? { marginLeft: `${depth * 0.75}rem` } : undefined}
      onClick={onSelect}
    >
      <span className="check" aria-hidden="true">
        {selected ? '✓' : ''}
      </span>
      <span className="category-body">
        <span className="category-name" title={category?.name}>
          {category?.name ?? 'Minden kategória'}
        </span>
        <span className="category-desc muted" title={category?.description ?? undefined}>
          {category ? category.description : 'Válogatás minden kategóriából'}
        </span>
      </span>
      {category && <span className="badge">{category.questionCount} kérdés</span>}
    </button>
  );
}

export function DashboardPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const prefill = (location.state as { config?: QuizConfig; notice?: string } | null) ?? null;
  const categories = useAsync((signal) => api.categories(signal), []);

  const [categoryId, setCategoryId] = useState<string | null | undefined>(
    prefill?.config?.categoryId,
  );
  const [difficulty, setDifficulty] = useState<Difficulty[]>(prefill?.config?.difficulty ?? []);
  const [countText, setCountText] = useState(String(prefill?.config?.questionCount ?? 10));
  const [available, setAvailable] = useState<number | null>(null);
  const [countError, setCountError] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);
  const [startError, setStartError] = useState<string | null>(prefill?.notice ?? null);
  const starting = useRef(false);

  const flat = useMemo(
    () => (categories.data ? flattenCategories(categories.data) : []),
    [categories.data],
  );

  // Preselect the first category once loaded; fall back to it if the chosen one vanished.
  useEffect(() => {
    if (!categories.data) return;
    if (
      categoryId === undefined ||
      (typeof categoryId === 'string' && !flat.some((c) => c.id === categoryId))
    )
      setCategoryId(categories.data[0]?.id ?? null);
  }, [categories.data, categoryId, flat]);

  const selection = categoryId ?? null;
  const diffKey = difficulty.join(',');
  const [countTick, setCountTick] = useState(0);
  useEffect(() => {
    if (!categories.data || categoryId === undefined) return;
    const controller = new AbortController();
    setAvailable(null);
    setCountError(null);
    api
      .count(selection, difficulty, controller.signal)
      .then(setAvailable)
      .catch((err: unknown) => {
        if (!(err instanceof DOMException && err.name === 'AbortError')) setCountError(err);
      });
    return () => controller.abort();
  }, [categories.data, selection, diffKey, categoryId, countTick]);

  const count = Number(countText);
  const validInt = /^\d+$/.test(countText.trim()) && count >= 1;
  const max = Math.min(50, available ?? 50);
  let fieldError: string | null = null;
  if (!validInt) fieldError = 'Adj meg legalább 1-es egész számot.';
  else if (count > 50) fieldError = 'Legfeljebb 50 kérdést kérhetsz.';
  else if (available === 0) fieldError = 'Nincs a kiválasztásnak megfelelő kérdés.';
  else if (available !== null && count > available)
    fieldError = `Ehhez a kiválasztáshoz csak ${available} kérdés érhető el.`;
  const canStart = !fieldError && available !== null && !submitting;

  const toggle = (d: Difficulty) =>
    setDifficulty((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));

  const start = async () => {
    if (!canStart || starting.current) return;
    starting.current = true;
    setSubmitting(true);
    setStartError(null);
    try {
      const { quizId } = await api.createQuiz({
        categoryId: selection,
        difficulty,
        questionCount: count,
      });
      navigate(`/quiz/${quizId}`);
      return;
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setStartError('Ez a kategória már nem érhető el.');
        categories.reload();
      } else {
        setStartError(friendlyMessage(err));
        if (err instanceof ApiError && err.code === 'INSUFFICIENT_QUESTIONS')
          setCountTick((t) => t + 1);
      }
    }
    starting.current = false;
    setSubmitting(false);
  };

  if (categories.loading && !categories.data) return <Loading />;
  if (categories.error) return <ErrorState error={categories.error} onRetry={categories.reload} />;
  if (!categories.data || categories.data.length === 0)
    return (
      <div className="state card">
        <div className="state-icon" aria-hidden="true">
          📚
        </div>
        <p className="state-title">Még nincs elérhető kategória.</p>
      </div>
    );

  const renderTree = (items: Category[], depth: number): ReactNode =>
    items.map((c) => (
      <div key={c.id} className="tree-item">
        <CategoryCard
          category={c}
          selected={selection === c.id}
          depth={depth}
          onSelect={() => setCategoryId(c.id)}
        />
        {c.children.length > 0 && renderTree(c.children, depth + 1)}
      </div>
    ));

  return (
    <div className="stack">
      <section className="hero">
        <h1>Miből szeretnél ma jobb lenni?</h1>
        <p className="muted">Válassz kategóriát, állítsd be a nehézséget, és indítsd el a kvízt.</p>
      </section>

      {startError && (
        <div className="banner" role="alert">
          {startError}
        </div>
      )}

      <section aria-labelledby="cat-h">
        <h2 id="cat-h">1. Kategória</h2>
        <div role="radiogroup" aria-labelledby="cat-h" className="grid">
          <CategoryCard
            category={null}
            selected={selection === null}
            depth={0}
            onSelect={() => setCategoryId(null)}
          />
          {renderTree(categories.data, 0)}
        </div>
      </section>

      <section className="card config" aria-labelledby="cfg-h">
        <h2 id="cfg-h">2. Beállítások</h2>
        <fieldset>
          <legend>Nehézség</legend>
          <div className="chips">
            <button
              type="button"
              className={`chip${difficulty.length === 0 ? ' on' : ''}`}
              aria-pressed={difficulty.length === 0}
              onClick={() => setDifficulty([])}
            >
              {difficulty.length === 0 && '✓ '}Mind
            </button>
            {DIFFICULTIES.map((d) => (
              <button
                key={d}
                type="button"
                className={`chip${difficulty.includes(d) ? ' on' : ''}`}
                aria-pressed={difficulty.includes(d)}
                onClick={() => toggle(d)}
              >
                {difficulty.includes(d) && '✓ '}
                {LABELS[d]}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="field">
          <label htmlFor="count">Kérdések száma</label>
          <div className="stepper">
            <button
              type="button"
              className="btn small ghost"
              aria-label="Kevesebb kérdés"
              onClick={() => setCountText(String(Math.max(1, (validInt ? count : 10) - 1)))}
            >
              −
            </button>
            <input
              id="count"
              inputMode="numeric"
              value={countText}
              onChange={(e) => setCountText(e.target.value)}
              aria-invalid={fieldError ? true : undefined}
              aria-describedby="count-help"
            />
            <button
              type="button"
              className="btn small ghost"
              aria-label="Több kérdés"
              onClick={() => setCountText(String(Math.min(max, (validInt ? count : 0) + 1)))}
            >
              +
            </button>
          </div>
          <p
            id="count-help"
            className={fieldError ? 'error small' : 'muted small'}
            aria-live="polite"
          >
            {fieldError ??
              (available === null ? 'Elérhetőség ellenőrzése…' : `${available} kérdés érhető el`)}
          </p>
        </div>
        {countError !== null && (
          <ErrorState error={countError} onRetry={() => setCountTick((t) => t + 1)} />
        )}
      </section>

      <div className="actions">
        <button className="btn primary big" disabled={!canStart} onClick={start}>
          {submitting ? <Spinner label="Indítás…" /> : 'Kvíz indítása →'}
        </button>
      </div>
    </div>
  );
}
