import { Icons } from "../../components/Icons.jsx";
import ClipPhone from "../../components/ClipPhone.jsx";
import { api } from "../../api.js";

const STEPS = [["downloading", "Download"], ["transcribing", "Transcribe"], ["selecting", "Analyze"], ["rendering", "Render"]];

// Screen 5 — Clip Rendering & Review. Auto-renders every clip on entry (no
// export yet); each rendered clip shows exactly two actions — Download and
// Reframe — so reviewers can fix a bad crop before moving on to Export.
export default function Screen5Review({
  busy, snap, clips, error, summary,
  onStartGenerate, onCancel, onOpenReframe, onBack, onNext,
}) {
  const curStep = STEPS.findIndex(([k]) => k === snap?.stage);
  const done = snap?.status === "done";
  const pct = Math.round((snap?.progress || 0) * 100);
  const notStarted = !busy && !snap && clips.length === 0;

  async function revealClip(c) {
    const m = (c.url || "").match(/\/clips\/([0-9a-f]{32})\/(\d+)\.mp4/);
    if (m) {
      try { await api.revealClip(m[1], parseInt(m[2], 10)); } catch (_) {}
    }
  }

  return (
    <div className="wizard-screen">
      <div className="card">
        <div className="card-h">
          <h2>{notStarted ? "Review & Confirm" : busy ? "Generating your clips…" : done ? "Clips Ready" : "Generation"}</h2>
          <span className="hint">{notStarted ? "Confirm settings to start" : `${clips.length} clip${clips.length === 1 ? "" : "s"} ready`}</span>
        </div>

        {error && <div className="error" style={{ marginBottom: 14 }}>{error}</div>}

        {/* Pre-generation Summary & Start Button */}
        {notStarted && (
          <div className="review-pre-card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12, marginTop: 4 }}>
              <div className="summary-box" style={{ background: "var(--surface-2)", padding: "12px 14px", borderRadius: "10px", border: "1px solid var(--line)" }}>
                <div style={{ fontSize: "11px", color: "var(--text-dim)", textTransform: "uppercase", fontWeight: 700, letterSpacing: "0.04em" }}>Layout & Format</div>
                <div style={{ fontSize: "13.5px", fontWeight: 600, marginTop: 4, color: "var(--text)" }}>
                  {summary?.splitScreen
                    ? (summary.splitBroll === "custom"
                        ? `🏄 Split (Custom: ${summary.customBrollName || "Uploaded"})`
                        : `🏄 Viral Split (${summary.splitBroll === "satisfying" ? "Oddly Satisfying" : "Subway Surfers"})`)
                    : `📱 Standard ${summary?.outputAspect || "9:16"} (${summary?.squareCorners === "round" ? "Round" : "Square"})`}
                </div>
              </div>

              <div className="summary-box" style={{ background: "var(--surface-2)", padding: "12px 14px", borderRadius: "10px", border: "1px solid var(--line)" }}>
                <div style={{ fontSize: "11px", color: "var(--text-dim)", textTransform: "uppercase", fontWeight: 700, letterSpacing: "0.04em" }}>Clips Mode</div>
                <div style={{ fontSize: "13.5px", fontWeight: 600, marginTop: 4, color: "var(--text)" }}>
                  {summary?.clipMode === "custom"
                    ? `⏱️ Custom (${summary?.customClips?.length || 1} timestamps)`
                    : `🎯 Auto Viral (${summary?.numClips || 3} clips)`}
                </div>
              </div>

              <div className="summary-box" style={{ background: "var(--surface-2)", padding: "12px 14px", borderRadius: "10px", border: "1px solid var(--line)" }}>
                <div style={{ fontSize: "11px", color: "var(--text-dim)", textTransform: "uppercase", fontWeight: 700, letterSpacing: "0.04em" }}>Captions</div>
                <div style={{ fontSize: "13.5px", fontWeight: 600, marginTop: 4, color: "var(--text)" }}>
                  {summary?.captionsEnabled
                    ? `✨ ${summary?.styleName || "Enabled"} (${summary?.language === "auto" || !summary?.language ? "Auto" : summary.language})`
                    : "✕ Captions Off"}
                </div>
              </div>

              <div className="summary-box" style={{ background: "var(--surface-2)", padding: "12px 14px", borderRadius: "10px", border: "1px solid var(--line)" }}>
                <div style={{ fontSize: "11px", color: "var(--text-dim)", textTransform: "uppercase", fontWeight: 700, letterSpacing: "0.04em" }}>Audio & Features</div>
                <div style={{ fontSize: "13.5px", fontWeight: 600, marginTop: 4, color: "var(--text)" }}>
                  {summary?.splitScreen && summary?.splitFaceTracking ? "🎯 AI Center · " : ""}
                  {summary?.removeEmptyAir ? "✂️ Silence Removal · " : ""}
                  {summary?.progressBar ? `⏱️ Progress Bar (${summary.progressBarPosition}) · ` : ""}
                  {summary?.hasCustomHeaders ? "🏷️ Custom Headers · " : summary?.barText ? "🏷️ Title Hook · " : ""}
                  {summary?.musicTrack ? "🎵 Music Added" : "No Music"}
                </div>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, marginTop: 8, paddingTop: 14, borderTop: "1px solid var(--line)", flexWrap: "wrap" }}>
              <div style={{ fontSize: "12.5px", color: "var(--text-dim)" }}>
                Ready to generate your short-form clips with the chosen settings above.
              </div>
              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: "12px 28px", fontSize: "14.5px", fontWeight: 700, gap: 8, display: "inline-flex", alignItems: "center", borderRadius: "10px" }}
                onClick={onStartGenerate}
              >
                <span>🚀</span>
                <span>Start Generation</span>
              </button>
            </div>
          </div>
        )}

        {/* In-progress state */}
        {busy && (
          <button className="btn btn-cancel" style={{ marginBottom: 14 }} onClick={onCancel}>Cancel</button>
        )}

        {snap && (
          <div className="cc-progress" style={{ padding: 0 }}>
            <div className="steps">
              {STEPS.map(([k, lbl], i) => (
                <div key={k} className={"step" + (done || i < curStep ? " done" : i === curStep ? " active" : "")}>
                  <div className="ring">{done || i < curStep ? "✓" : i + 1}</div><div className="lbl">{lbl}</div>
                </div>
              ))}
            </div>
            <div className="bar-row"><span className="msg">{busy && <span className="spinner" />}{snap.message}</span><span className="pct">{pct}%</span></div>
            <div className="track"><div className="fill" style={{ width: pct + "%" }} /></div>
          </div>
        )}
      </div>

      {clips.length > 0 && (
        <div className="card">
          <div className="clips">
            {clips.map((c) => (
              <div className="clip" key={c.index}>
                <ClipPhone src={c.url} filename={c.filename} />
                <div className="meta">
                  <h3>{c.title}</h3>
                  <div className="sub">{(c.end - c.start).toFixed(1)}s · {c.start.toFixed(1)}–{c.end.toFixed(1)}s</div>
                  <div className="acts">
                    <a href={c.url} download={c.filename || ""}>Download</a>
                    <button type="button" onClick={() => revealClip(c)} title="Open folder in File Explorer">📁 Folder</button>
                    <button onClick={() => onOpenReframe(c)}><Icons.crop /> Reframe</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="wizard-nav">
        <button className="btn btn-ghost" onClick={onBack} disabled={busy}>← Back</button>
        {done && clips.length > 0 && (
          <button className="btn btn-primary" onClick={onNext}>Continue to export →</button>
        )}
      </div>
    </div>
  );
}
