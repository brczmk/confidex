import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { ErrorState, Loading, NotFound } from '../components/States';
import { toApiError, useAsync } from '../hooks/useAsync';
import { formatDuration } from '../lib/format';
import { api, type QuizResults } from '../services/api';
import type { DashboardLocationState } from './DashboardPage';

export function ResultsPage() {
  const { quizId = '' } = useParams();
  const results = useAsync((signal) => api.getResults(quizId, signal), [quizId]);

  if (results.state.status === 'loading') return <Loading label="Loading results…" />;
  if (results.state.status === 'error') {
    const { error } = results.state;
    if (error.code === 'QUIZ_NOT_COMPLETED') return <Navigate to={`/quiz/${quizId}`} replace />;
    if (error.status === 404 || error.status === 400) {
      return <NotFound title="Results not found" message="These results do not exist." />;
    }
    return <ErrorState error={error} onRetry={results.reload} />;
  }
  return <Results results={results.state.data} />;
}

function Results({ results }: { results: QuizResults }) {
  const navigate = useNavigate();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [retrying, setRetrying] = useState(false);
  const retryingRef = useRef(false);
  const [retryError, setRetryError] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Results – Confidex';
    headingRef.current?.focus();
  }, []);

  async function retry() {
    if (retryingRef.current) return;
    retryingRef.current = true;
    setRetrying(true);
    setRetryError(null);
    const { categoryId, difficulty, questionCount } = results.configuration;
    try {
      const { quizId } = await api.createQuiz({
        ...(categoryId && { categoryId }),
        difficulty,
        questionCount,
      });
      navigate(`/quiz/${quizId}`);
    } catch (err) {
      const e = toApiError(err);
      if (e.status === 404 || e.code === 'INSUFFICIENT_QUESTIONS') {
        const state: DashboardLocationState = {
          config: results.configuration,
          message:
            e.code === 'INSUFFICIENT_QUESTIONS' && e.availableCount !== undefined
              ? `Only ${e.availableCount} questions are available for this selection. Adjust the quiz and try again.`
              : 'This selection is no longer available. Adjust the quiz and try again.',
        };
        navigate('/', { state });
        return;
      }
      setRetryError(
        e.isNetworkError
          ? 'The server could not be reached. Try again.'
          : 'Something went wrong. Please try again.',
      );
      retryingRef.current = false;
      setRetrying(false);
    }
  }

  const perfect = results.incorrectAnswers === 0;
  const showDuration = Number.isFinite(results.durationSeconds) && results.durationSeconds >= 0;

  return (
    <section aria-labelledby="results-heading">
      <h1 id="results-heading" tabIndex={-1} ref={headingRef}>
        Quiz results
      </h1>
      <p className="score">
        {results.correctAnswers} / {results.totalQuestions} — {results.scorePercentage}%
      </p>

      <dl className="summary">
        <div>
          <dt>Total</dt>
          <dd>{results.totalQuestions}</dd>
        </div>
        <div>
          <dt>Correct</dt>
          <dd>{results.correctAnswers}</dd>
        </div>
        <div>
          <dt>Incorrect</dt>
          <dd>{results.incorrectAnswers}</dd>
        </div>
        {showDuration && (
          <div>
            <dt>Duration</dt>
            <dd>{formatDuration(results.durationSeconds)}</dd>
          </div>
        )}
      </dl>

      <div className="actions">
        <button type="button" className="btn btn-primary" onClick={retry} disabled={retrying}>
          {retrying && <span className="spinner" aria-hidden="true" />}
          Retry with same settings
        </button>
        <Link to="/" className="btn">
          Back to dashboard
        </Link>
      </div>
      {retryError && (
        <p className="banner banner-error" role="alert">
          {retryError}
        </p>
      )}

      <h2>Review</h2>
      {perfect ? (
        <p className="banner" role="status">
          All answers correct! Nothing to review.
        </p>
      ) : (
        <ol className="review">
          {results.incorrectQuestions.map((q, i) => (
            <li key={q.questionId}>
              <h3>
                {i + 1}. {q.question}
              </h3>
              <p>
                <strong>Your answer:</strong> ✗ {q.selectedAnswer}
              </p>
              <p>
                <strong>Correct answer:</strong> ✓ {q.correctAnswer}
              </p>
              {q.explanation && (
                <p>
                  <strong>Explanation:</strong> {q.explanation}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
