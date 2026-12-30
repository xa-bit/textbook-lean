import { Link, NavLink, Route, Routes } from "react-router-dom";
import { DashboardPage } from "./pages/DashboardPage";
import { BooksPage } from "./pages/BooksPage";
import { BookPage } from "./pages/BookPage";
import { ChapterPage } from "./pages/ChapterPage";
import { EquationsPage } from "./pages/EquationsPage";
import { EquationPage } from "./pages/EquationPage";
import { DerivationPage } from "./pages/DerivationPage";
import { LeanPage } from "./pages/LeanPage";
import { AssumptionsPage } from "./pages/AssumptionsPage";
import { FoundationPage } from "./pages/FoundationPage";
import { SymbolsPage } from "./pages/SymbolsPage";
import { useI18n } from "./i18n";

function navClass({ isActive }: { isActive: boolean }) {
  return isActive ? "nav-link active" : "nav-link";
}

export function App() {
  const { locale, setLocale, t } = useI18n();
  return (
    <div className="app-shell">
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="brand-mark">∀</span>
          <span>
            <strong>textbook-lean</strong>
            <small>{t("traceable formalization")}</small>
          </span>
        </Link>
        <div className="topbar-tools">
          <nav className="main-nav" aria-label={t("Main navigation")}>
            <NavLink to="/" end className={navClass}>{t("Dashboard")}</NavLink>
            <NavLink to="/books" className={navClass}>{t("Books")}</NavLink>
            <NavLink to="/equations" className={navClass}>{t("Equations")}</NavLink>
          <NavLink to="/assumptions" className={navClass}>{t("Assumptions")}</NavLink>
          <NavLink to="/foundation" className={navClass}>{t("Foundations")}</NavLink>
          <NavLink to="/symbols" className={navClass}>{t("Symbols")}</NavLink>
          </nav>
          <div className="language-switch" role="group" aria-label={t("Choose language")}>
            <button
              type="button"
              className={locale === "zh" ? "active" : ""}
              aria-pressed={locale === "zh"}
              title={t("Switch to Chinese")}
              onClick={() => setLocale("zh")}
            >
              中文
            </button>
            <button
              type="button"
              className={locale === "en" ? "active" : ""}
              aria-pressed={locale === "en"}
              title={t("Switch to English")}
              onClick={() => setLocale("en")}
            >
              EN
            </button>
          </div>
        </div>
      </header>
      <main className="page">
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/books" element={<BooksPage />} />
          <Route path="/books/:bookId" element={<BookPage />} />
          <Route path="/chapters/:chapterId" element={<ChapterPage />} />
          <Route path="/equations" element={<EquationsPage />} />
          <Route path="/equations/:equationId" element={<EquationPage />} />
          <Route path="/derivations/:derivationId" element={<DerivationPage />} />
          <Route path="/lean/:declarationId" element={<LeanPage />} />
          <Route path="/assumptions" element={<AssumptionsPage />} />
          <Route path="/foundation" element={<FoundationPage />} />
          <Route path="/symbols" element={<SymbolsPage />} />
          <Route
            path="*"
            element={
              <div className="empty">
                {t("This view does not exist.")} <Link to="/">{t("Return to the dashboard")}</Link>{locale === "zh" ? "。" : "."}
              </div>
            }
          />
        </Routes>
      </main>
      <footer className="footer">
        <span>{t("Lean kernel acceptance is not semantic approval.")}</span>
        <span>{t("Source → symbols and assumptions → derivations → Lean → semantic audit → human review")}</span>
      </footer>
    </div>
  );
}
