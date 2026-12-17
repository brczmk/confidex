import { useEffect, useState } from 'react';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

type ApiState = 'checking' | 'up' | 'down';

export function App() {
  const [api, setApi] = useState<ApiState>('checking');

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_URL}/health`, { signal: controller.signal })
      .then((res) => setApi(res.ok ? 'up' : 'down'))
      .catch((err: unknown) => {
        if (!(err instanceof DOMException && err.name === 'AbortError')) setApi('down');
      });
    return () => controller.abort();
  }, []);

  return (
    <main>
      <h1>Confidex</h1>
      <p className="tagline">Build Knowledge. Gain Confidence.</p>
      <p role="status">
        Backend: {api === 'checking' ? 'checking…' : api === 'up' ? 'connected' : 'unavailable'}
      </p>
    </main>
  );
}
