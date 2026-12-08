import { useEffect, useRef, useState } from "react";
import { HiMenuAlt3, HiX, HiOutlineSearch } from "react-icons/hi";
import { HiMoon, HiSun } from "react-icons/hi2";
import { useScrollSpy } from "../../hooks/useScrollSpy";
import { useScrollProgress } from "../../hooks/useScrollProgress";
import { useSectionNav } from "../../hooks/useSectionNav";
import { useTheme } from "../../hooks/useTheme";
import { usePalette } from "../../hooks/usePalette";
import { sections } from "../../data/navigation";
import { siteConfig } from "../../config/site.config";
import Button from "../ui/Button";

const sectionIds = sections.map((s) => s.id);
const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const pendingNavigation = useRef(null);
  const active = useScrollSpy(sectionIds);
  const progress = useScrollProgress();
  const { isDark, toggleTheme } = useTheme();
  const { setOpen: openPalette } = usePalette();
  const { onHome, goToSection, goToTop } = useSectionNav();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) {
        setMenuOpen(false);
      }
    };
    const desktop = window.matchMedia("(min-width: 1024px)");
    const onBreakpointChange = (event) => event.matches && setMenuOpen(false);
    const scrollY = window.scrollY;
    const body = document.body;
    const previous = {
      position: body.style.position,
      top: body.style.top,
      width: body.style.width,
      overflow: body.style.overflow,
    };
    Object.assign(body.style, { position: "fixed", top: `-${scrollY}px`, width: "100%", overflow: "hidden" });
    window.addEventListener("keydown", onKey);
    desktop.addEventListener("change", onBreakpointChange);
    return () => {
      window.removeEventListener("keydown", onKey);
      desktop.removeEventListener("change", onBreakpointChange);
      Object.assign(body.style, previous);
      window.scrollTo({ top: scrollY, behavior: "instant" });
      const navigate = pendingNavigation.current;
      pendingNavigation.current = null;
      navigate?.();
    };
  }, [menuOpen]);

  const go = (id) => {
    if (menuOpen) {
      pendingNavigation.current = () => goToSection(id);
      setMenuOpen(false);
    } else {
      goToSection(id);
    }
  };

  const goHome = () => {
    if (menuOpen) {
      pendingNavigation.current = goToTop;
      setMenuOpen(false);
    } else goToTop();
  };

  const showPalette = () => {
    setMenuOpen(false);
    openPalette(true);
  };

  return (
    <header
      className={`fixed top-0 inset-x-0 z-50 bg-paper border-b transition-[border-color] duration-200 ${
        scrolled || menuOpen ? "border-line" : "border-transparent"
      }`}
    >
      <div
        aria-hidden="true"
        className="absolute top-0 left-0 h-0.5 bg-accent"
        style={{ width: `${progress}%` }}
      />

      <div className="wrap">
        <nav className="flex items-center justify-between h-16" aria-label="Primary">
          <button
            onClick={goHome}
            className="font-serif text-base sm:text-lg font-semibold text-ink hover:text-accent transition-colors whitespace-nowrap"
            aria-label={`${siteConfig.displayName}, back to top`}
          >
            {siteConfig.displayName}
          </button>

          <ul className="hidden lg:flex items-center gap-1">
            {sections.map((s) => (
              <li key={s.id}>
                <button
                  onClick={() => go(s.id)}
                  className="nav-link"
                  aria-current={onHome && active === s.id ? "true" : undefined}
                >
                  {s.label}
                </button>
              </li>
            ))}
          </ul>

          <div className="flex items-center gap-1.5">
            <button
              onClick={showPalette}
              className="hidden md:inline-flex items-center gap-2 h-9 px-2.5 rounded-lg border border-line text-sm text-ink-3 hover:text-ink hover:border-ink-3 transition-colors"
              aria-label="Open command palette"
            >
              <HiOutlineSearch size={15} aria-hidden="true" />
              <span className="kbd">{isMac ? "⌘" : "Ctrl"} K</span>
            </button>

            <button
              onClick={showPalette}
              className="icon-btn md:hidden"
              aria-label="Open command palette"
            >
              <HiOutlineSearch size={18} />
            </button>

            <button
              onClick={toggleTheme}
              className="icon-btn"
              aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
            >
              {isDark ? <HiSun size={18} /> : <HiMoon size={18} />}
            </button>

            <Button
              href={siteConfig.resumeUrl}
              target="_blank"
              variant="line"
              size="sm"
              className="hidden sm:inline-flex"
            >
              Resume
            </Button>

            <button
              onClick={() => setMenuOpen((v) => !v)}
              className="icon-btn lg:hidden"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
            >
              {menuOpen ? <HiX size={22} /> : <HiMenuAlt3 size={22} />}
            </button>
          </div>
        </nav>
      </div>

      {menuOpen && (
        <div id="mobile-menu" className="lg:hidden max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain border-t border-line bg-paper">
          <ul className="wrap py-3">
            {sections.map((s) => (
              <li key={s.id}>
                <button
                  onClick={() => go(s.id)}
                  className={`w-full text-left py-3 text-lg border-b border-line ${
                    onHome && active === s.id ? "text-accent" : "text-ink"
                  }`}
                >
                  {s.label}
                </button>
              </li>
            ))}
            <li className="pt-4">
              <Button href={siteConfig.resumeUrl} target="_blank" className="w-full">
                Download Resume
              </Button>
            </li>
          </ul>
        </div>
      )}
    </header>
  );
}
