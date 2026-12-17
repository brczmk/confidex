import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { ApiError, api, flattenCategories, type Results } from '../api';
import { ErrorState, Loading, NotFound, Spinner, friendlyMessage, useAsync } from '../ui';

function formatDuration(total: number): string {
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function ScoreRing({ percent }: { percent: number }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <svg className="ring" viewBox="0 0 120 120" role="img" aria-label={`Score ${percent} percent`}>
      <circle cx="60" cy="60" r={r} className="ring-bg" />
      <circle
        cx="60"
        cy="60"
        r={r}
        className="ring-fg"
        strokeDasharray={c}
        style={
          {
            '--target': c * (1 - percent / 100),
            strokeDashoffset: c * (1 - percent / 100),
          } as React.CSSProperties
        }
        transform="rotate(-90 60 60)"
      />
      <text x="60" y="68" textAnchor="middle" className="ring-text">
        {percent}%
      </text>
    </svg>
  );
}

function ResultsView({ results }: { results: Results }) {
  const navigate = useNavigate();
  const categories = useAsync((signal) => api.categories(signal), []);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cfg = results.configuration;

  const categoryName = !cfg.categoryId
    ? 'All categories'
    : ((categories.data
        ? flattenCategories(categories.data).find((c) => c.id === cfg.categoryId)?.name
        : undefined) ?? '…');
  const difficulty =
    cfg.difficulty.length === 0
      ? 'All difficulties'
      : cfg.difficulty.map((d) => d[0] + d.slice(1).toLowerCase()).join(', ');

  const retry = async () => {
    setRetrying(true);
    setError(null);
    try {
      const { quizId } = await api.createQuiz(cfg);
      navigate(`/quiz/${quizId}`);
    } catch (err) {
      if (
        err instanceof ApiError &&
        (err.code === 'INSUFFICIENT_QUESTIONS' || err.status === 404)
      ) {
        navigate('/', { state: { config: cfg, notice: friendlyMessage(err) } });
        return;
      }
      setError(friendlyMessage(err));
      setRetrying(false);
    }
  };

  const perfect = results.incorrectAnswers === 0;
  return (
    <div className="stack">
      <section className="card summary pop">
        <ScoreRing percent={results.scorePercentage} />
        <div>
          <h1>
            {perfect
              ? 'All answers correct!'
              : `${results.correctAnswers} / ${results.totalQuestions} correct`}
          </h1>
          <dl className="stats">
            <div>
              <dt>Total</dt>
              <dd>{results.totalQuestions}</dd>
            </div>
            <div>
              <dt>Correct</dt>
              <dd className="ok-text">{results.correctAnswers}</dd>
            </div>
            <div>
              <dt>Incorrect</dt>
              <dd className="bad-text">{results.incorrectAnswers}</dd>
            </div>
            <div>
              <dt>Time</dt>
              <dd>{formatDuration(results.durationSeconds)}</dd>
            </div>
          </dl>
          <p className="muted small">
            {categoryName} · {difficulty} · {cfg.questionCount} questions
          </p>
        </div>
      </section>

      {error && (
        <div className="banner" role="alert">
          {error}
        </div>
      )}
      <div className="actions">
        <button className="btn primary big" onClick={() => void retry()} disabled={retrying}>
          {retrying ? <Spinner label="Starting…" /> : '↻ Retry same quiz'}
        </button>
        <Link className="btn big" to="/">
          Dashboard
        </Link>
      </div>

      {perfect ? (
        <div className="card state">
          <div className="state-icon" aria-hidden="true">
            🏆
          </div>
          <p className="state-title">Flawless! Nothing to review.</p>
        </div>
      ) : (
        <section aria-labelledby="review-h">
          <h2 id="review-h">Review your mistakes</h2>
          <ol className="review">
            {results.incorrectQuestions.map((q) => (
              <li key={q.questionId} className="card">
                <p className="question-text">{q.question}</p>
                <p className="bad-text">✗ Your answer: {q.selectedAnswer}</p>
                <p className="ok-text">✓ Correct answer: {q.correctAnswer}</p>
                {q.explanation && <p className="muted">{q.explanation}</p>}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

export function ResultsPage() {
  const { quizId = '' } = useParams();
  const results = useAsync((signal) => api.results(quizId, signal), [quizId]);
  if (results.loading && !results.data) return <Loading />;
  const err = results.error;
  if (err instanceof ApiError) {
    if (err.code === 'QUIZ_NOT_COMPLETED') return <Navigate to={`/quiz/${quizId}`} replace />;
    if (err.status === 404 || err.status === 400) return <NotFound message="Results not found" />;
  }
  if (err) return <ErrorState error={err} onRetry={results.reload} />;
  return results.data ? <ResultsView results={results.data} /> : null;
}
