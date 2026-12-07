import { Icons } from "../../components/Icons.jsx";
import logoIcon from "../../assets/logo-icon.png";

// Screen 1 — Video Input. Only a URL paste or a file upload; nothing else to
// decide here. Choosing either lights up "Continue", which is the sole way
// forward (auto-advance to Screen 2 the moment a source is picked).
export default function Screen1Input({
  source, setSource, url, setUrl, upload, upPct, drag, setDrag, fileRef,
  doUpload, onClear, sourceReady, error, onContinue,
  captionsEnabled = true, setCaptionsEnabled,
}) {
  const uploading = source === "upload" && upPct != null && !upload;
  const fileChosen = source === "upload" && (upload || upPct != null);

  return (
    <>
      <div className="landing">
        <div className="brand-hero">
          <span className="brand-mark"><img src={logoIcon} alt="AutoClip v3.2" /></span>
          <span className="brand-word">AutoClip v3.2</span>
          <span className="brand-by-hero">by @autoclip.tool</span>
        </div>
        <span className="eyebrow"><span className="eyebrow-dot" />100% local AI pipeline · no API keys required</span>
        <h1 className="landing-title">Turn long videos into <span className="grad">viral short clips</span></h1>
        <p className="landing-sub">
          Paste a link or drop a video — AutoClip extracts the best hooks, builds viral split-screens, and burns animated captions ready to post in seconds.
        </p>

        <div
          className={"cmdbar" + (drag ? " drag" : "")}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); doUpload(e.dataTransfer.files[0]); }}
        >
          <input ref={fileRef} type="file" accept="video/*" hidden onChange={(e) => doUpload(e.target.files[0])} />
          <button className="cmd-upload" onClick={() => fileRef.current?.click()} title="Upload a video file">
            <Icons.upload /><span>Upload</span>
          </button>

          {fileChosen ? (
            <div className="cmd-file">
              <span className="cmd-file-name">{uploading ? `Uploading… ${upPct}%` : `✓ ${upload?.filename}`}</span>
              <button className="cmd-clear" onClick={onClear} title="Remove">✕</button>
            </div>
          ) : (
            <>
              <input
                className="cmd-input"
                type="text"
                placeholder="Paste a YouTube or video link…"
                value={url}
                onChange={(e) => { setSource("url"); setUrl(e.target.value); }}
                onKeyDown={(e) => { if (e.key === "Enter" && sourceReady) onContinue(); }}
              />
              {!url && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{
                    fontSize: "12.5px",
                    padding: "6px 12px",
                    borderRadius: "8px",
                    background: "rgba(255,255,255,0.06)",
                    color: "var(--text-dim)",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                    cursor: "pointer",
                    border: "1px solid rgba(255,255,255,0.1)",
                    marginRight: "6px",
                  }}
                  onClick={async () => {
                    try {
                      const text = await navigator.clipboard.readText();
                      if (text && text.trim()) {
                        setSource("url");
                        setUrl(text.trim());
                      }
                    } catch (_) {}
                  }}
                  title="Paste link from clipboard"
                >
                  <Icons.link /> Paste
                </button>
              )}
            </>
          )}

          <button className="cmd-go" disabled={!sourceReady || uploading} onClick={onContinue}>
            <Icons.bolt /> {uploading ? "Uploading…" : "Continue"}
          </button>
        </div>

        <div className="landing-captions-choice" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 12, marginTop: 18 }}>
          <span style={{ fontSize: "13.5px", fontWeight: 600, color: "var(--muted)" }}>Captions</span>
          <div className="toggle">
            <button
              type="button"
              className={captionsEnabled ? "active" : ""}
              onClick={() => setCaptionsEnabled && setCaptionsEnabled(true)}
            >
              With Captions
            </button>
            <button
              type="button"
              className={!captionsEnabled ? "active" : ""}
              onClick={() => setCaptionsEnabled && setCaptionsEnabled(false)}
            >
              Without Captions
            </button>
          </div>
        </div>

        {error && <div className="error landing-error">{error}</div>}

        <div className="landing-hints">
          {[
            "🏄 Split-Screen & Custom B-Roll",
            "⏱️ CapCut Retention Progress Bar",
            "🎨 35+ Animated Caption Presets",
            "🎯 AI Speaker Centering",
            "✂️ Smart Silence Removal",
            "📱 1080p Ultra HD (9:16, 1:1, 4:5, 16:9)",
          ].map((h) => (
            <span className="hint-chip" key={h}><span className="hc-check"><Icons.check /></span>{h}</span>
          ))}
        </div>
      </div>

      <section className="landing-more">
        <div className="landing-section">
          <span className="eyebrow">How it works</span>
          <h2 className="landing-h2">From link to posted clip in 5 simple steps</h2>
          <div className="how-steps">
            {[
              ["Paste link or upload video", "YouTube links, podcasts, webinars, or raw video files directly from your computer."],
              ["Choose format & viral layout", "Pick 9:16, 1:1 square, 4:5, 16:9, or Split-Screen with custom gameplay uploads, Subway Surfers, or Satisfying footage."],
              ["Style captions, progress bar & audio", "Pick from 35+ animated presets, toggle the CapCut retention progress bar, remove dead pauses, and mix ducked background music."],
              ["Review settings & generate", "Inspect your layout, AI speaker tracking, hook titles, and retention bar in real-time, then render with one click."],
              ["Download & publish", "Crystal-clear 1080p master quality clips ready to blow up on TikTok, Instagram Reels, and YouTube Shorts."],
            ].map(([t, d], i) => (
              <div className="how-step" key={t}>
                <span className="how-step-n">{i + 1}</span>
                <div><h3>{t}</h3><p>{d}</p></div>
              </div>
            ))}
          </div>
        </div>

        <div className="landing-section">
          <span className="eyebrow">What you can do</span>
          <h2 className="landing-h2">Everything a short-form editor needs — 100% local</h2>
          <div className="feature-grid">
            {[
              [<Icons.film />, "Viral Split-Screen & Custom B-Roll", "Stack speaker video on top with Subway Surfers, Oddly Satisfying, or upload your own custom Minecraft / GTA 5 gameplay footage."],
              [<Icons.clock />, "CapCut-Style Retention Progress Bar", "Drive audience completion rates with an animated accent progress bar at the top or bottom that fills from 0% to 100% as the clip plays."],
              [<Icons.create />, "35+ Animated Caption Presets", "Hormozi, karaoke, neon box, emerald box, word-reveal, and cyber glow styles with custom fonts, strokes, and background boxes."],
              [<Icons.crop />, "AI Face Tracking & Smart Reframe", "Automatically detect and center speakers or drag interactive keyframes to pan and zoom across time."],
              [<Icons.bolt />, "Smart Silence Removal", "Cuts out silent pauses and dead air for punchy, fast-paced pacing that keeps viewers hooked."],
              [<Icons.settings />, "1080p Master Quality · 100% Local", "Locked to crisp 1080p resolution with bicubic scaling and high-fidelity encoding. Runs entirely on your PC with zero API fees."],
            ].map(([icon, t, d]) => (
              <div className="feature-card" key={t}>
                <span className="feature-ico">{icon}</span>
                <h3>{t}</h3><p>{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
