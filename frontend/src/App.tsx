import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { NotFound } from './components/States';
import { DashboardPage } from './pages/DashboardPage';
import { QuizPage } from './pages/QuizPage';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<DashboardPage />} />
          <Route path="quiz/:quizId" element={<QuizPage />} />
          <Route path="*" element={<NotFound title="Page not found" />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
