import { Link, Outlet } from 'react-router-dom';

export function Layout() {
  return (
    <>
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      <header className="site-header">
        <div className="container">
          <Link to="/" className="brand">
            Confidex
          </Link>
          <span className="tagline">Build Knowledge. Gain Confidence.</span>
        </div>
      </header>
      <main id="content" className="container">
        <Outlet />
      </main>
    </>
  );
}
