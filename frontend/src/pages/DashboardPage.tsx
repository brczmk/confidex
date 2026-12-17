import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { EmptyState, ErrorState, Loading, userMessage } from '../components/States';
import { toApiError, useAsync } from '../hooks/useAsync';
import {
  DEFAULT_QUESTION_COUNT,
  DIFFICULTY_CHOICES,
  MAX_QUESTIONS,
  choiceToDifficulty,
  difficultyToChoice,
  flattenCategories,
  validateQuestionCount,
  type DifficultyChoice,
} from '../lib/quizConfig';
import { api, type ApiError, type QuizConfiguration } from '../services/api';

export interface DashboardLocationState {
  config?: QuizConfiguration;
  message?: string;
}

const ALL_CATEGORIES = 'ALL';

export function DashboardPage() {
  const location = useLocation();
  const prefill = (location.state as DashboardLocationState | null) ?? {};
  const categories = useAsync((signal) => api.listCategories(signal), []);

  if (categories.state.status === 'loading') return <Loading label="Loading categories…" />;
  if (categories.state.status === 'error') {
    return <ErrorState error={categories.state.error} onRetry={categories.reload} />;
  }
  if (categories.state.data.length === 0) {
    return (
      <EmptyState title="No categories available yet.">
        <p>Seed the question bank and reload the page.</p>
      </EmptyState>
    );
  }
  return <QuizSetup categories={categories.state.data} prefill={prefill} />;
}

function QuizSetup({
  categories,
  prefill,
}: {
  categories: Parameters<typeof flattenCategories>[0];
  prefill: DashboardLocationState;
}) {
  const navigate = useNavigate();
  const flat = flattenCategories(categories);
  const knownIds = new Set(flat.map((f) => f.category.id));
  const prefillCategory = prefill.config?.categoryId;
  const prefillUnavailable =
    !!prefill.config && !!prefillCategory && !knownIds.has(prefillCategory);

  const [categoryId, setCategoryId] = useState<string>(() => {
    if (prefill.config) {
      if (!prefillCategory) return ALL_CATEGORIES;
      if (knownIds.has(prefillCategory)) return prefillCategory;
    }
    return flat[0]!.category.id;
  });
  const [difficulty, setDifficulty] = useState<DifficultyChoice>(() =>
    prefill.config ? difficultyToChoice(prefill.config.difficulty) : 'ALL',
  );
  const [countRaw, setCountRaw] = useState(
    String(prefill.config?.questionCount ?? DEFAULT_QUESTION_COUNT),
  );
  const [refreshCounts, setRefreshCounts] = useState(0);
  const [startError, setStartError] = useState<ApiError | null>(null);
  const [notice, setNotice] = useState<string | null>(
    prefillUnavailable
      ? 'The previous category is no longer available.'
      : (prefill.message ?? null),
  );
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const availability = useAsync(
    (signal) =>
      api.countQuestions(
        {
          ...(categoryId !== ALL_CATEGORIES && { categoryId }),
          difficulty: choiceToDifficulty(difficulty),
        },
        signal,
      ),
    [categoryId, difficulty, refreshCounts],
  );
  const available = availability.state.status === 'success' ? availability.state.data : null;
  const countError = validateQuestionCount(countRaw, available);
  const canStart = !submitting && available !== null && countError === null;

  useEffect(() => {
    document.title = 'Confidex';
  }, []);

  async function start(event: FormEvent) {
    event.preventDefault();
    if (!canStart || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setStartError(null);
    setNotice(null);
    try {
      const { quizId } = await api.createQuiz({
        ...(categoryId !== ALL_CATEGORIES && { categoryId }),
        difficulty: choiceToDifficulty(difficulty),
        questionCount: Number(countRaw),
      });
      navigate(`/quiz/${quizId}`);
    } catch (err) {
      const error = toApiError(err);
      setStartError(error);
      if (error.status === 404 || error.code === 'INSUFFICIENT_QUESTIONS') {
        setRefreshCounts((n) => n + 1);
      }
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  const startErrorMessage = startError
    ? startError.status === 404
      ? 'This category is no longer available.'
      : startError.isNetworkError
        ? 'The server could not be reached. Your selection was kept — try again.'
        : userMessage(startError)
    : null;

  return (
    <form className="setup" onSubmit={start} noValidate>
      <h1 tabIndex={-1}>Start a quiz</h1>

      {notice && (
        <p className="banner" role="status">
          {notice}
        </p>
      )}

      <fieldset className="field">
        <legend>Category</legend>
        <div className="category-list">
          <CategoryOption
            id={ALL_CATEGORIES}
            name="All categories"
            description="Mixed questions from every category."
            checked={categoryId === ALL_CATEGORIES}
            onSelect={setCategoryId}
          />
          {flat.map(({ category, depth }) => (
            <CategoryOption
              key={category.id}
              id={category.id}
              name={category.name}
              description={category.description}
              count={category.questionCount}
              depth={depth}
              checked={categoryId === category.id}
              onSelect={setCategoryId}
            />
          ))}
        </div>
      </fieldset>

      <fieldset className="field">
        <legend>Difficulty</legend>
        <div className="segmented">
          {DIFFICULTY_CHOICES.map((c) => (
            <label key={c.value} className={difficulty === c.value ? 'selected' : undefined}>
              <input
                type="radio"
                name="difficulty"
                value={c.value}
                checked={difficulty === c.value}
                onChange={() => setDifficulty(c.value)}
              />
              <span>{c.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="field">
        <label htmlFor="questionCount">Number of questions</label>
        <input
          id="questionCount"
          className="input"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={countRaw}
          onChange={(e) => setCountRaw(e.target.value)}
          aria-invalid={countError !== null}
          aria-describedby="count-help count-error"
          maxLength={3}
        />
        <p id="count-help" className="hint" aria-live="polite">
          {availability.state.status === 'loading' && 'Checking availability…'}
          {availability.state.status === 'success' &&
            `${availability.state.data} questions available (maximum ${MAX_QUESTIONS} per quiz).`}
          {availability.state.status === 'error' && (
            <>
              Could not check availability.{' '}
              <button type="button" className="link" onClick={availability.reload}>
                Retry
              </button>
            </>
          )}
        </p>
        <p id="count-error" className="field-error" role={countError ? 'alert' : undefined}>
          {countError}
        </p>
      </div>

      {startErrorMessage && (
        <p className="banner banner-error" role="alert">
          {startErrorMessage}
          {startError?.requestId && (
            <span className="hint"> (Reference: {startError.requestId})</span>
          )}
        </p>
      )}

      <button type="submit" className="btn btn-primary" disabled={!canStart} aria-busy={submitting}>
        {submitting && <span className="spinner" aria-hidden="true" />}
        {submitting ? 'Starting…' : 'Start quiz'}
      </button>
    </form>
  );
}

function CategoryOption({
  id,
  name,
  description,
  count,
  depth = 0,
  checked,
  onSelect,
}: {
  id: string;
  name: string;
  description: string | null;
  count?: number;
  depth?: number;
  checked: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <label
      className={`category-card${checked ? ' selected' : ''}`}
      style={{ marginLeft: `${depth * 1.25}rem` }}
    >
      <input
        type="radio"
        name="category"
        value={id}
        checked={checked}
        onChange={() => onSelect(id)}
      />
      <span className="category-body">
        <span className="category-name" title={name}>
          {checked && <span aria-hidden="true">✓ </span>}
          {name}
        </span>
        {description && <span className="category-desc">{description}</span>}
        {count !== undefined && (
          <span className="category-count">
            {count} {count === 1 ? 'question' : 'questions'}
          </span>
        )}
      </span>
    </label>
  );
}
