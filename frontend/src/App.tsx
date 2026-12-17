import { Link, Route, Routes } from 'react-router-dom';
import { DashboardPage } from './pages/DashboardPage';
import { QuizPage } from './pages/QuizPage';
import { ResultsPage } from './pages/ResultsPage';
import { NotFound } from './ui';

export function App() {
  return (
    <>
      <header className="header">
        <Link to="/" className="brand">
          <span className="logo" aria-hidden="true">
            ◆
          </span>{' '}
          Confidex
        </Link>
        <span className="tagline">Build Knowledge. Gain Confidence.</span>
      </header>
      <main className="container">
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/quiz/:quizId" element={<QuizPage />} />
          <Route path="/quiz/:quizId/results" element={<ResultsPage />} />
          <Route path="*" element={<NotFound message="Page not found" />} />
        </Routes>
      </main>
    </>
  );
}
