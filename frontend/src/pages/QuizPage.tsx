import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { ApiError, api, type Quiz } from '../api';
import { ErrorState, Loading, NotFound, Spinner, friendlyMessage, useAsync } from '../ui';

const CONFETTI = Array.from({ length: 18 }, (_, i) => ({
  dx: Math.round(Math.cos((i / 18) * Math.PI * 2) * (80 + (i % 3) * 30)),
  dy: Math.round(Math.sin((i / 18) * Math.PI * 2) * (80 + (i % 3) * 30)),
  hue: (i * 47) % 360,
}));

function Confetti() {
  return (
    <span className="confetti" aria-hidden="true">
      {CONFETTI.map((c, i) => (
        <span
          key={i}
          style={
            {
              '--dx': `${c.dx}px`,
              '--dy': `${c.dy}px`,
              background: `hsl(${c.hue} 85% 60%)`,
            } as React.CSSProperties
          }
        />
      ))}
    </span>
  );
}

function QuizView({ initial, onResync }: { initial: Quiz; onResync: () => void }) {
  const navigate = useNavigate();
  const [quiz, setQuiz] = useState(initial);
  const [index, setIndex] = useState(initial.currentIndex ?? initial.totalQuestions - 1);
  const [selected, setSelected] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  const question = quiz.questions[index]!;
  const response = question.response;
  const isLast = index === quiz.totalQuestions - 1;
  const answered = quiz.questions.filter((q) => q.response).length;
  const progress = (answered / quiz.totalQuestions) * 100;

  useEffect(() => {
    headingRef.current?.focus();
  }, [index]);
  useEffect(() => {
    if (response) nextRef.current?.focus();
  }, [response]);

  const run = async (fn: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'QUIZ_COMPLETED')
        navigate(`/quiz/${quiz.quizId}/results`, { replace: true });
      else if (err instanceof ApiError && (err.code === 'ALREADY_ANSWERED' || err.status === 422))
        onResync();
      else setError(friendlyMessage(err));
    } finally {
      busy.current = false;
      setPending(false);
    }
  };

  const submit = () =>
    selected &&
    run(async () => {
      const r = await api.answer(quiz.quizId, question.id, selected);
      setQuiz((q) => ({
        ...q,
        questions: q.questions.map((x, i) =>
          i === index ? { ...x, response: { selectedAnswerId: selected, ...r } } : x,
        ),
      }));
    });

  const finish = () =>
    run(async () => {
      await api.complete(quiz.quizId);
      navigate(`/quiz/${quiz.quizId}/results`);
    });

  const next = () => {
    setSelected(null);
    setIndex((i) => i + 1);
  };

  return (
    <div className="stack">
      <div className="quiz-top">
        <p className="muted" aria-live="polite">
          {index + 1}. kérdés / {quiz.totalQuestions}
        </p>
        <Link
          to="/"
          className="link"
          onClick={(e) => {
            if (
              !window.confirm(
                'Kilépsz a kvízből? Az eddigi haladásod megmarad, de a kvíz befejezetlen marad.',
              )
            )
              e.preventDefault();
          }}
        >
          Kilépés a kvízből
        </Link>
      </div>
      <div
        className="progress"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={quiz.totalQuestions}
        aria-valuenow={answered}
        aria-label="Kvíz haladása"
      >
        <div className="progress-bar" style={{ width: `${progress}%` }} />
      </div>

      <form
        key={question.id}
        className={`card question${response ? (response.correct ? ' flash-correct' : ' flash-wrong') : ''}`}
        onSubmit={(e) => {
          e.preventDefault();
          if (!response) void submit();
        }}
      >
        <h1 ref={headingRef} tabIndex={-1} className="question-text">
          {question.text}
        </h1>
        <div role="radiogroup" className="answers" aria-label={question.text}>
          {question.answers.map((a, i) => {
            const isSelected = (response ? response.selectedAnswerId : selected) === a.id;
            const isCorrect = response?.correctAnswerId === a.id;
            const isWrong = response && isSelected && !response.correct;
            const cls = [
              'answer',
              isSelected && 'selected',
              isCorrect && 'correct',
              isWrong && 'wrong',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <label key={a.id} className={cls}>
                <input
                  type="radio"
                  name="answer"
                  value={a.id}
                  checked={isSelected}
                  disabled={!!response || pending}
                  onChange={() => setSelected(a.id)}
                />
                <span className="letter" aria-hidden="true">
                  {'ABCD'[i]}
                </span>
                <span className="answer-text">{a.text}</span>
                {isCorrect && (
                  <span className="mark" aria-label="Helyes válasz">
                    ✓
                  </span>
                )}
                {isWrong && (
                  <span className="mark" aria-label="A te hibás válaszod">
                    ✗
                  </span>
                )}
                {isCorrect && response?.correct && <Confetti />}
              </label>
            );
          })}
        </div>

        <div aria-live="polite">
          {response && (
            <div className={`feedback ${response.correct ? 'ok' : 'bad'}`}>
              <p className="feedback-title">{response.correct ? '🎉 Helyes!' : '❌ Helytelen'}</p>
              {response.explanation && <p>{response.explanation}</p>}
            </div>
          )}
        </div>

        {error && (
          <div className="banner" role="alert">
            {error}{' '}
            <button
              type="button"
              className="link"
              onClick={() => void (response ? finish() : submit())}
            >
              Újra
            </button>
          </div>
        )}

        <div className="actions">
          {!response ? (
            <button className="btn primary big" type="submit" disabled={!selected || pending}>
              {pending ? <Spinner label="Ellenőrzés…" /> : 'Válasz beküldése'}
            </button>
          ) : isLast ? (
            <button
              ref={nextRef}
              className="btn primary big"
              type="button"
              disabled={pending}
              onClick={() => void finish()}
            >
              {pending ? <Spinner label="Befejezés…" /> : 'Kvíz befejezése'}
            </button>
          ) : (
            <button ref={nextRef} className="btn primary big" type="button" onClick={next}>
              Következő kérdés →
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

export function QuizPage() {
  const { quizId = '' } = useParams();
  const quiz = useAsync((signal) => api.getQuiz(quizId, signal), [quizId]);
  const [version, setVersion] = useState(0);
  const resync = () => {
    quiz.reload();
    setVersion((v) => v + 1);
  };
  const data = useMemo(() => quiz.data, [quiz.data]);

  if (quiz.loading && !data) return <Loading />;
  if (quiz.error instanceof ApiError && (quiz.error.status === 404 || quiz.error.status === 400))
    return <NotFound message="A kvíz nem található" />;
  if (quiz.error) return <ErrorState error={quiz.error} onRetry={quiz.reload} />;
  if (!data) return null;
  if (data.status === 'COMPLETED') return <Navigate to={`/quiz/${quizId}/results`} replace />;
  return (
    <QuizView key={`${quizId}-${version}-${data.answeredCount}`} initial={data} onResync={resync} />
  );
}
