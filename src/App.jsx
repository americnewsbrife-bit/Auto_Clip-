import { useEffect, useState } from "react";
import { api } from "./api.js";
import { Icons } from "./components/Icons.jsx";
import Create from "./pages/Create.jsx";
import Library from "./pages/Library.jsx";
import Settings from "./pages/Settings.jsx";
import logoIcon from "./assets/logo-icon.png";

const NAV = [
  { id: "create", label: "Create", icon: Icons.create },
  { id: "library", label: "Library", icon: Icons.library },
  { id: "settings", label: "Settings", icon: Icons.settings },
];

const TITLES = {
  create: { h: "Create clips", sub: "Turn any video into captioned vertical shorts" },
  library: { h: "Library", sub: "Every clip you've generated" },
  settings: { h: "Settings", sub: "Compute device & environment" },
};

const THEMES = [
  { id: "dark", label: "Dark" },
  { id: "light", label: "Light" },
];

// First-run (and every relaunch, briefly) splash while the whisper model
// loads. On a fresh install this can take a few minutes to download — this
// screen is the fix for that looking "stuck": real progress instead of a
// refused connection or a blank tab.
function ModelSplash({ status, onRetry, retrying }) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  const pct = status.progress != null ? Math.round(status.progress * 100) : null;
  const failed = status.status === "error";

  // Dynamic countdown for best customer experience
  let countdownText = "Ready shortly...";
  if (status.status === "downloading" && status.progress != null && status.progress > 0) {
    const estTotal = elapsed / status.progress;
    const rem = Math.max(1, Math.round(estTotal - elapsed));
    countdownText = `~${rem}s remaining`;
  } else if (elapsed < 4) {
    countdownText = `~${Math.max(1, 4 - elapsed)}s remaining`;
  } else if (elapsed < 8) {
    countdownText = "Finalizing AI engine...";
  } else {
    countdownText = "Almost ready...";
  }

  return (
    <div className="model-splash">
      <div className="model-splash-mark"><img src={logoIcon} alt="AutoClip v3.2" /></div>
      <div className="model-splash-title">AutoClip v3.2</div>
      {failed ? (
        <>
          <div className="model-splash-msg" style={{ color: "var(--danger)" }}>Could not start the AI engine.</div>
          <div className="model-splash-detail">{status.message}</div>
          <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={onRetry} disabled={retrying}>
            {retrying ? "Retrying…" : "Retry AI engine"}
          </button>
        </>
      ) : (
        <>
          <div className="model-splash-msg">{status.message || "Starting up…"}</div>
          <div className="track model-splash-track">
            <div className={"fill" + (pct == null ? " indeterminate" : "")} style={pct == null ? {} : { width: pct + "%" }} />
          </div>
          <div style={{ width: 260, display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8, fontSize: "12px", color: "var(--muted-2)" }}>
            <span>⚡ Initializing ({elapsed}s)</span>
            <span style={{ fontWeight: 600, color: "var(--primary)" }}>⏱️ {countdownText}</span>
          </div>
          {status.status === "downloading" && (
            <div className="model-splash-detail" style={{ marginTop: 8 }}>One-time setup — this machine won't need it again.</div>
          )}
        </>
      )}
    </div>
  );
}

// Segmented light/dark switch. Writes the choice to <html data-theme> and
// remembers it across reloads. "dark" is the CSS default, so we clear the attr.
function ThemeSwitch({ theme, setTheme, fixed }) {
  return (
    <div className={"theme-switch" + (fixed ? " theme-switch-fixed" : "")} role="group" aria-label="Theme">
      {THEMES.map((t) => (
        <button key={t.id} className={theme === t.id ? "active" : ""}
          onClick={() => setTheme(t.id)} title={`${t.label} theme`}>{t.label}</button>
      ))}
    </div>
  );
}

export default function App() {
  const [page, setPage] = useState("create");
  const [step, setStep] = useState(1);
  const [device, setDevice] = useState(null);
  const [online, setOnline] = useState(null);
  const [navOpen, setNavOpen] = useState(false);
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem("cf-theme") || "dark"; } catch { return "dark"; }
  });
  const [modelStatus, setModelStatus] = useState({ status: "idle", message: "", progress: null });
  const [modelRetrySeq, setModelRetrySeq] = useState(0);
  const [modelRetrying, setModelRetrying] = useState(false);
  const [showExitModal, setShowExitModal] = useState(false);
  const [shutDown, setShutDown] = useState(false);

  const handleShutdown = async () => {
    setShowExitModal(false);
    setShutDown(true);
    try {
      await api.shutdown();
    } catch {}
    setTimeout(() => {
      try { window.close(); } catch {}
    }, 1800);
  };

  const handleModelRetry = async () => {
    setModelRetrying(true);
    setModelStatus({ status: "loading", message: "Retrying local AI model…", progress: 0 });
    try {
      const status = await api.retryModel();
      setModelStatus(status);
      setModelRetrySeq((n) => n + 1);
    } catch (e) {
      setModelStatus({ status: "error", message: e.message || "Could not retry the AI engine.", progress: null });
    } finally {
      setModelRetrying(false);
    }
  };

  // Poll until the whisper model is ready (or fails) — fast while it's
  // loading/downloading, then stops (no need to keep polling afterward).
  useEffect(() => {
    let alive = true;
    let timer;
    async function tick() {
      try {
        const s = await api.modelStatus();
        if (!alive) return;
        setModelStatus(s);
        if (s.status === "ready" || s.status === "error") return;
      } catch { /* server still coming up — keep trying */ }
      if (alive) timer = setTimeout(tick, 1000);
    }
    tick();
    return () => { alive = false; clearTimeout(timer); };
  }, [modelRetrySeq]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", theme);
    try { localStorage.setItem("cf-theme", theme); } catch { /* ignore */ }
  }, [theme]);

  useEffect(() => {
    let alive = true;
    const ping = () =>
      api.health()
        .then((d) => { if (alive) { setOnline(true); setDevice(d.device); } })
        .catch(() => { if (alive) setOnline(false); });
    ping();
    const t = setInterval(ping, 8000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  // The Create landing (step 1) is a clean, full-screen page: the sidebar + topbar
  // are HIDDEN (via the .is-landing class), not unmounted. <Create> stays mounted
  // across landing→editor so its source/url/upload state survives.
  const chromeless = page === "create" && step === 1;
  const t = TITLES[page];

  const go = (id) => { setPage(id); if (id === "create") setStep(1); setNavOpen(false); };

  if (shutDown) {
    return (
      <div className="shell is-landing" style={{ display: "grid", placeItems: "center", minHeight: "100vh", padding: 20 }}>
        <div className="card" style={{ maxWidth: 460, textAlign: "center", padding: "40px 24px", boxShadow: "0 20px 40px rgba(0,0,0,0.5)" }}>
          <div style={{ width: 68, height: 68, margin: "0 auto 16px" }}>
            <img src={logoIcon} alt="AutoClip v3.2" style={{ width: "100%", height: "100%", objectFit: "contain", opacity: 0.7 }} />
          </div>
          <h2 style={{ fontSize: "1.4rem", fontWeight: 800, marginBottom: 10 }}>AutoClip v3.2 is Stopped</h2>
          <p className="note" style={{ fontSize: "0.95rem", lineHeight: 1.6, marginBottom: 24 }}>
            The background AI server has completely shut down and all memory has been freed.
            <br />
            You can safely close this browser window.
          </p>
          <button className="btn btn-secondary" onClick={() => window.close()}>
            Close Browser Window
          </button>
        </div>
      </div>
    );
  }

  if (modelStatus.status !== "ready") {
    return (
      <div className={"shell is-landing" + (navOpen ? " nav-open" : "")}>
        <ThemeSwitch theme={theme} setTheme={setTheme} fixed />
        <div className="content"><ModelSplash status={modelStatus} onRetry={handleModelRetry} retrying={modelRetrying} /></div>
      </div>
    );
  }

  return (
    <div className={"shell" + (chromeless ? " is-landing" : "") + (navOpen ? " nav-open" : "")}>
      {/* On the chromeless landing the topbar is hidden, so float the switcher and exit button. */}
      {chromeless && (
        <div className="landing-controls">
          <ThemeSwitch theme={theme} setTheme={setTheme} />
          <button
            className="btn btn-secondary landing-library-btn"
            onClick={() => go("library")}
            title="Open your generated clips"
            aria-label="Open Library"
          >
            <Icons.library /><span>Library</span>
          </button>
          <button
            className="btn btn-secondary landing-exit-btn"
            onClick={() => setShowExitModal(true)}
            title="Stop AutoClip server and exit"
          >
            <Icons.power /><span>Exit</span>
          </button>
        </div>
      )}

      <div className="nav-scrim" onClick={() => setNavOpen(false)} aria-hidden="true" />

      <aside className="sidebar">
        <div className="brand" onClick={() => go("create")} style={{ cursor: "pointer" }}>
          <span className="logo"><img src={logoIcon} alt="AutoClip v3.2" /></span>
          <span className="brand-text">AutoClip v3.2<span className="brand-by">by @autoclip.tool</span></span>
        </div>
        <nav className="nav">
          {NAV.map((n) => (
            <button
              key={n.id}
              className={"nav-item" + (page === n.id ? " active" : "")}
              onClick={() => go(n.id)}
            >
              <n.icon /> {n.label}
            </button>
          ))}
          <button
            className="nav-item"
            onClick={() => setShowExitModal(true)}
            style={{ marginTop: 12, color: "#f87171" }}
            title="Stop AutoClip and close"
          >
            <Icons.power style={{ width: 18, height: 18, color: "#ef4444" }} /> Close AutoClip
          </button>
        </nav>
        <div className="sidebar-foot">
          100% local pipeline<br />yt-dlp · faster-whisper · ffmpeg
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button className="nav-toggle" onClick={() => setNavOpen((o) => !o)} aria-label="Menu">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>
          <div className="topbar-titles">
            <h1>{t.h}</h1>
            <div className="sub">{t.sub}</div>
          </div>
          <div className="topbar-right">
            <ThemeSwitch theme={theme} setTheme={setTheme} />
            <button
              className="btn btn-ghost"
              onClick={() => setShowExitModal(true)}
              style={{ color: "#ef4444", padding: "6px 10px", height: "auto", fontSize: "12.5px", display: "inline-flex", alignItems: "center", gap: 6 }}
              title="Stop AutoClip server and exit"
            >
              <Icons.power style={{ width: 14, height: 14 }} /> Exit
            </button>
            <span className={"badge " + (online ? "ok" : online === false ? "warn" : "")}>
              <span className="dot" />
              {online == null ? "Connecting…" : online ? `Backend · ${(device || "ready").toUpperCase()}` : "Backend offline"}
            </span>
          </div>
        </header>

        <div className="content">
          {/* Orbs are ALWAYS in the tree (hidden via CSS off the landing) so that
              <Create> never changes sibling-index. */}
          <div className="landing-orbs" aria-hidden="true">
            <span className="orb orb-1" />
            <span className="orb orb-2" />
            <span className="orb orb-3" />
            <span className="orb orb-4" />
            <span className="orb orb-5" />
          </div>
          {page === "create" && <Create key="create" step={step} setStep={setStep} />}
          {page === "library" && <Library />}
          {page === "settings" && <Settings />}
        </div>
      </div>

      {showExitModal && (
        <div style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)",
          display: "grid", placeItems: "center", zIndex: 9999, backdropFilter: "blur(4px)", padding: 20
        }}>
          <div className="card" style={{ maxWidth: 420, width: "100%", padding: 26, textAlign: "center", boxShadow: "0 20px 40px rgba(0,0,0,0.5)" }}>
            <div style={{
              width: 52, height: 52, borderRadius: "50%", background: "rgba(239, 68, 68, 0.15)",
              display: "grid", placeItems: "center", margin: "0 auto 16px", color: "#ef4444"
            }}>
              <Icons.power style={{ width: 26, height: 26 }} />
            </div>
            <h2 style={{ fontSize: "1.25rem", fontWeight: 800, marginBottom: 8 }}>Close AutoClip v3.2?</h2>
            <p className="note" style={{ marginBottom: 22, fontSize: "0.9rem", lineHeight: 1.5 }}>
              This will stop the local background AI engine and release all GPU and system memory.
              <br /><br />
              You can relaunch AutoClip anytime from your Desktop shortcut.
            </p>
            <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
              <button className="btn btn-secondary" onClick={() => setShowExitModal(false)} style={{ flex: 1 }}>
                Cancel
              </button>
              <button
                className="btn btn-primary"
                onClick={handleShutdown}
                style={{ flex: 1, background: "#ef4444", borderColor: "#ef4444", color: "#fff" }}
              >
                Exit & Stop
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
