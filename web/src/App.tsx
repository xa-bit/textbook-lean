import { Link, NavLink, Route, Routes } from "react-router-dom";
import { DashboardPage } from "./pages/DashboardPage";
import { BooksPage } from "./pages/BooksPage";
import { BookPage } from "./pages/BookPage";
import { EquationsPage } from "./pages/EquationsPage";
import { EquationPage } from "./pages/EquationPage";
import { DerivationPage } from "./pages/DerivationPage";
import { LeanPage } from "./pages/LeanPage";
import { AssumptionsPage } from "./pages/AssumptionsPage";
import { SymbolsPage } from "./pages/SymbolsPage";

function navClass({ isActive }: { isActive: boolean }) {
  return isActive ? "nav-link active" : "nav-link";
}

export function App() {
  return (
    <div className="app-shell">
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="brand-mark">∀</span>
          <span>
            <strong>textbook-lean</strong>
            <small>traceable formalization</small>
          </span>
        </Link>
        <nav className="main-nav" aria-label="Main navigation">
          <NavLink to="/" end className={navClass}>Dashboard</NavLink>
          <NavLink to="/books" className={navClass}>Books</NavLink>
          <NavLink to="/equations" className={navClass}>Equations</NavLink>
          <NavLink to="/assumptions" className={navClass}>Assumptions</NavLink>
          <NavLink to="/symbols" className={navClass}>Symbols</NavLink>
        </nav>
      </header>
      <main className="page">
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/books" element={<BooksPage />} />
          <Route path="/books/:bookId" element={<BookPage />} />
          <Route path="/equations" element={<EquationsPage />} />
          <Route path="/equations/:equationId" element={<EquationPage />} />
          <Route path="/derivations/:derivationId" element={<DerivationPage />} />
          <Route path="/lean/:declarationId" element={<LeanPage />} />
          <Route path="/assumptions" element={<AssumptionsPage />} />
          <Route path="/symbols" element={<SymbolsPage />} />
          <Route path="*" element={<div className="empty">This view does not exist. <Link to="/">Return to the dashboard</Link>.</div>} />
        </Routes>
      </main>
      <footer className="footer">
        <span>Lean kernel acceptance is not semantic approval.</span>
        <span>Source → symbols and assumptions → derivations → Lean → semantic audit → human review</span>
      </footer>
    </div>
  );
}
