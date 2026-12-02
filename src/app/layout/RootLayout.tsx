import { useEffect, useState } from "react";
import { Link, Outlet, ScrollRestoration, useLocation, useMatch } from "react-router";

import { findPatternBySlug } from "@/entities/pattern/catalog";
import { catalogCategoryHref } from "@/entities/pattern/catalog/roadmap";
import { useTheme } from "@/features/switch-theme/model/useTheme";
import { PatternCommandPalette } from "@/features/search-patterns/ui/PatternCommandPalette";
import { LanguageSwitcher } from "@/features/switch-language/ui/LanguageSwitcher";
import { ThemeToggle } from "@/features/switch-theme/ui/ThemeToggle";
import { useMessages } from "@/shared/i18n/messages";
import { buttonClassName } from "@/shared/ui/primitives/Button";
import { textLinkClassName } from "@/shared/ui/primitives/textLink";

import { MobileNavigation } from "@/app/layout/MobileNavigation";

const REPOSITORY_URL = "https://github.com/turastory/system-pattern-atlas";
/** The project this site is forked from (MIT), credited in the footer. */
const UPSTREAM_URL = "https://github.com/ydj515/ui-pattern-atlas";
const ISSUES_URL = `${REPOSITORY_URL}/issues`;

/** Where the small-screen back button on a detail page goes: the results it came from, or its topic. */
function backHref(state: unknown, category: string): string {
  const returnSearch =
    state && typeof state === "object" && "returnSearch" in state ? state.returnSearch : undefined;
  return typeof returnSearch === "string" && returnSearch.startsWith("?")
    ? `/${returnSearch}`
    : catalogCategoryHref(category);
}

const MOBILE_VIEWPORT = "(width < 40rem)";
const SCROLL_THRESHOLD = 8;

/** Ignore small reversals and the elastic overscroll at either end of the page. */
function useMobileHeaderHidden() {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const mobile = window.matchMedia(MOBILE_VIEWPORT);
    function scrollPosition() {
      const bottom = document.documentElement.scrollHeight - window.innerHeight;
      return Math.max(0, Math.min(window.scrollY, bottom));
    }

    let turningPoint = scrollPosition();
    let scrollingDown = false;
    function onScroll() {
      const y = scrollPosition();
      turningPoint = scrollingDown ? Math.max(turningPoint, y) : Math.min(turningPoint, y);
      if (y !== 0 && Math.abs(y - turningPoint) < SCROLL_THRESHOLD) return;
      scrollingDown = y > turningPoint;
      turningPoint = y;
      setHidden(scrollingDown);
    }

    function syncViewport() {
      window.removeEventListener("scroll", onScroll);
      turningPoint = scrollPosition();
      scrollingDown = false;
      setHidden(false);
      if (mobile.matches) window.addEventListener("scroll", onScroll, { passive: true });
    }

    syncViewport();
    mobile.addEventListener("change", syncViewport);
    return () => {
      mobile.removeEventListener("change", syncViewport);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  return hidden;
}

export function RootLayout() {
  const headerHidden = useMobileHeaderHidden();
  const theme = useTheme();
  const messages = useMessages();
  // The catalog has its own search field, so it only needs the palette shortcut.
  const { pathname, state } = useLocation();
  const isCatalog = pathname === "/";
  // On small screens a pattern page adds a back button and shortens the name to fit.
  const patternMatch = useMatch("/patterns/:slug");
  const conceptMatch = useMatch("/concepts/:slug");
  const detail = findPatternBySlug((patternMatch ?? conceptMatch)?.params.slug ?? "");

  return (
    <div className="site-layout flex min-h-dvh flex-col" data-header-hidden={headerHidden}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-paper focus:px-4 focus:py-2 focus:shadow-overlay"
      >
        {messages.site.skipToContent}
      </a>
      <header className="site-header relative z-30 border-b border-rule bg-paper">
        <div className="mx-auto flex h-14 max-w-wide items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-1">
            {detail ? (
              <Link
                to={backHref(state, detail.category)}
                aria-label={messages.nav.back}
                className={`-ml-2 sm:hidden ${buttonClassName("icon")} min-h-11 min-w-11`}
              >
                <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="size-5">
                  <path d="M12.2 4.8a1 1 0 0 1 0 1.4L8.4 10l3.8 3.8a1 1 0 0 1-1.4 1.4l-4.5-4.5a1 1 0 0 1 0-1.4l4.5-4.5a1 1 0 0 1 1.4 0Z" />
                </svg>
              </Link>
            ) : null}
            <Link to="/" className="inline-flex items-center gap-2 font-serif text-lead font-bold">
              <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className="size-6 shrink-0">
                <rect
                  x="3"
                  y="3"
                  width="58"
                  height="58"
                  rx="13"
                  className="fill-paper stroke-ink"
                  strokeWidth="4"
                />
                <rect x="14" y="45" width="36" height="8" rx="3" className="fill-marker" />
                <path
                  fillRule="evenodd"
                  clipRule="evenodd"
                  className="fill-ink"
                  d="M30.4 11H34.2L44.8 37.2H48V40H36.6V37.2H39.4L36.9 30.8H26.1L23.6 37.2H26.8V40H16V37.2H19.4L30.4 11ZM31.5 17.8L27.3 28H35.7L31.5 17.8Z"
                />
              </svg>
              {detail ? (
                <>
                  <span className="max-sm:hidden">System Pattern Atlas</span>
                  <span className="sm:hidden">Atlas</span>
                </>
              ) : (
                "System Pattern Atlas"
              )}
            </Link>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <PatternCommandPalette showTrigger={!isCatalog} />
            <a
              href={REPOSITORY_URL}
              target="_blank"
              rel="noreferrer"
              aria-label="GitHub"
              title="GitHub"
              className={`max-sm:hidden ${buttonClassName("icon")}`}
            >
              <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="size-5">
                <path
                  fillRule="evenodd"
                  clipRule="evenodd"
                  d="M10 2c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 2 10c0-4.42 3.58-8 8-8Z"
                />
              </svg>
            </a>
            {/* Small screens switch the theme from the menu. */}
            <div className="max-sm:hidden">
              <ThemeToggle theme={theme.resolved} onToggle={theme.toggle} />
            </div>
            <span aria-hidden="true" className="h-5 w-px bg-rule max-sm:hidden" />
            <div className="max-sm:hidden">
              <LanguageSwitcher />
            </div>
            <div className="sm:hidden">
              <LanguageSwitcher key={pathname} compact />
            </div>
            <MobileNavigation
              key={pathname}
              repositoryUrl={REPOSITORY_URL}
              theme={theme.resolved}
              onToggleTheme={theme.toggle}
            />
          </div>
        </div>
      </header>
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-rule">
        {/* On small screens the floating back-to-top button sits over the right edge. */}
        <p className="mx-auto max-w-wide py-8 pr-18 pl-4 text-caption text-graphite sm:px-6">
          {messages.site.footer.before}
          <a href={ISSUES_URL} className={textLinkClassName}>
            GitHub
          </a>
          {messages.site.footer.after}
          <br />
          {messages.site.footer.creditBefore}
          <a href={UPSTREAM_URL} className={textLinkClassName}>
            UI Pattern Atlas
          </a>
          {messages.site.footer.creditAfter}
        </p>
      </footer>
      {/* Fresh deep links share the router key "default". Keep their saved positions distinct. */}
      <ScrollRestoration
        getKey={(location) =>
          location.key === "default" && location.hash
            ? `${location.pathname}${location.search}${location.hash}`
            : location.key
        }
      />
    </div>
  );
}
