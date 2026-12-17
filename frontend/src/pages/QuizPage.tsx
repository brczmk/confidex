import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { ErrorState, Loading, NotFound } from '../components/States';
import { toApiError, useAsync } from '../hooks/useAsync';
import { api, type QuizQuestion, type QuizState } from '../services/api';

export function QuizPage() {
  const { quizId = '' } = useParams();
  const quiz = useAsync((signal) => api.getQuiz(quizId, signal), [quizId]);

  if (quiz.state.status === 'loading') return <Loading label="Loading quiz…" />;
  if (quiz.state.status === 'error') {
    const { error } = quiz.state;
    if (error.status === 404 || error.status === 400) {
      return <NotFound title="Quiz not found" message="This quiz does not exist." />;
    }
    return <ErrorState error={error} onRetry={quiz.reload} />;
  }
  if (quiz.state.data.status === 'COMPLETED') {
    return <Navigate to={`/quiz/${quizId}/results`} replace />;
  }
  return <QuizPlay key={quizId} initial={quiz.state.data} />;
}

function startIndex(quiz: QuizState) {
  return quiz.currentIndex ?? quiz.questions.length - 1;
}

function QuizPlay({ initial }: { initial: QuizState }) {
  const navigate = useNavigate();
  const [quiz, setQuiz] = useState(initial);
  const [index, setIndex] = useState(startIndex(initial));
  const [selected, setSelected] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);
  const busyRef = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const question = quiz.questions[index]!;
  const response = question.response;
  const isLast = index === quiz.questions.length - 1;
  const allAnswered = quiz.answeredCount === quiz.totalQuestions;

  useEffect(() => {
    document.title = `Question ${index + 1} of ${quiz.totalQuestions} – Confidex`;
    headingRef.current?.focus();
  }, [index, quiz.totalQuestions]);

  function fail(err: unknown, fallback = 'Something went wrong. Please try again.') {
    const e = toApiError(err);
    setError({
      message: e.isNetworkError
        ? 'The server could not be reached. Your selection was kept — try again.'
        : fallback,
      requestId: e.requestId,
    });
  }

  /** Replaces local state with the backend's view of the quiz (BR-QZ-04). */
  async function resync(): Promise<QuizState | null> {
    const fresh = await api.getQuiz(quiz.quizId);
    if (fresh.status === 'COMPLETED') {
      navigate(`/quiz/${quiz.quizId}/results`, { replace: true });
      return null;
    }
    setQuiz(fresh);
    return fresh;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!selected || response || busyRef.current) return;
    busyRef.current = true;
    setPending(true);
    setError(null);
    try {
      const result = await api.submitAnswer(quiz.quizId, question.id, selected);
      setQuiz((q) => ({
        ...q,
        answeredCount: result.answeredCount,
        questions: q.questions.map((qq) =>
          qq.id === question.id
            ? {
                ...qq,
                response: {
                  selectedAnswerId: selected,
                  correct: result.correct,
                  correctAnswerId: result.correctAnswerId,
                  explanation: result.explanation,
                },
              }
            : qq,
        ),
      }));
    } catch (err) {
      await handleSubmitError(err);
    } finally {
      busyRef.current = false;
      setPending(false);
    }
  }

  async function handleSubmitError(err: unknown) {
    const e = toApiError(err);
    try {
      if (e.status === 409 && e.code === 'QUIZ_COMPLETED') {
        navigate(`/quiz/${quiz.quizId}/results`, { replace: true });
      } else if (e.status === 409 && e.code === 'ALREADY_ANSWERED') {
        // Another tab/request answered it: show the stored feedback.
        const fresh = await resync();
        if (fresh) setError({ message: 'This question was already answered.' });
      } else if (e.status === 422) {
        await resync();
        setError({ message: 'Something went wrong. Please try again.', requestId: e.requestId });
      } else {
        fail(e);
      }
    } catch (syncErr) {
      fail(syncErr);
    }
  }

  async function next() {
    if (busyRef.current) return;
    setError(null);
    if (!isLast) {
      setIndex(index + 1);
      setSelected(null);
      return;
    }
    busyRef.current = true;
    setPending(true);
    try {
      await api.completeQuiz(quiz.quizId);
      navigate(`/quiz/${quiz.quizId}/results`);
    } catch (err) {
      fail(err);
    } finally {
      busyRef.current = false;
      setPending(false);
    }
  }

  function leave(event: React.MouseEvent) {
    if (!window.confirm('Leave this quiz? Your progress is kept, but the quiz is unfinished.')) {
      event.preventDefault();
    }
  }

  const progress = Math.round((quiz.answeredCount / quiz.totalQuestions) * 100);

  return (
    <form onSubmit={submit} aria-labelledby="question-heading">
      <div className="progress">
        <p className="hint" id="progress-label">
          Question {index + 1} of {quiz.totalQuestions}
        </p>
        <div
          className="progress-bar"
          role="progressbar"
          aria-labelledby="progress-label"
          aria-valuemin={0}
          aria-valuemax={quiz.totalQuestions}
          aria-valuenow={quiz.answeredCount}
          aria-valuetext={`${quiz.answeredCount} of ${quiz.totalQuestions} answered`}
        >
          <span style={{ width: `${progress}%` }} />
        </div>
      </div>

      <h1 id="question-heading" className="question-text" tabIndex={-1} ref={headingRef}>
        {question.text}
      </h1>

      <fieldset className="options" disabled={pending}>
        <legend className="visually-hidden">Answer options</legend>
        {question.answers.map((a) => (
          <Option
            key={a.id}
            question={question}
            answerId={a.id}
            text={a.text}
            selected={(response?.selectedAnswerId ?? selected) === a.id}
            onSelect={setSelected}
          />
        ))}
      </fieldset>

      <div aria-live="polite">
        {response && (
          <div className={`feedback ${response.correct ? 'correct' : 'incorrect'}`}>
            <h2>{response.correct ? '✓ Correct!' : '✗ Incorrect'}</h2>
            {response.explanation && <p>{response.explanation}</p>}
          </div>
        )}
      </div>

      {error && (
        <p className="banner banner-error" role="alert">
          {error.message}
          {error.requestId && <span className="hint"> (Reference: {error.requestId})</span>}
        </p>
      )}

      <div className="actions">
        {response ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={next}
            disabled={pending || (isLast && !allAnswered)}
          >
            {pending && <span className="spinner" aria-hidden="true" />}
            {isLast ? 'Finish quiz' : 'Next question'}
          </button>
        ) : (
          <button type="submit" className="btn btn-primary" disabled={!selected || pending}>
            {pending && <span className="spinner" aria-hidden="true" />}
            {pending ? 'Submitting…' : 'Submit answer'}
          </button>
        )}
        <Link to="/" className="link" onClick={leave}>
          Leave quiz
        </Link>
      </div>
    </form>
  );
}

function Option({
  question,
  answerId,
  text,
  selected,
  onSelect,
}: {
  question: QuizQuestion;
  answerId: string;
  text: string;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const r = question.response;
  const isCorrect = r?.correctAnswerId === answerId;
  const isWrongPick = !!r && r.selectedAnswerId === answerId && !r.correct;
  const cls = [
    'option',
    selected && 'selected',
    isCorrect && 'correct',
    isWrongPick && 'incorrect',
    r && 'locked',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <label className={cls}>
      <input
        type="radio"
        name={`q-${question.id}`}
        value={answerId}
        checked={selected}
        disabled={!!r}
        onChange={() => onSelect(answerId)}
      />
      <span>
        {text}
        {isCorrect && <strong> ✓ Correct answer</strong>}
        {isWrongPick && <strong> ✗ Your answer</strong>}
      </span>
    </label>
  );
}
