import Cinematic from "../../components/Cinematic.jsx";
import SignaturePane from "../../components/SignaturePane.jsx";
import ImageWatermarkPane from "../../components/ImageWatermarkPane.jsx";
import PhonePreview from "../../components/PhonePreview.jsx";

// Screen 4 — Cinematic Effects. Colour grade, gradients, glow, vignette,
// grain, letterbox bars, plus the signature/watermark overlay — all the
// "extra visual enhancement" controls live here, away from the core caption
// styling on Screen 3.
export default function Screen4Effects({
  studio, language, media, sourceReady, aspect, fit, squareCorners = "round", barText, barTextColor, barTextAnim, signature, setSig, videoRef,
  imageWatermark = null, setImageWatermark = null, onSwitchToSquare = null,
  onBack, onNext, captionsEnabled = true,
  splitScreen = false, splitDivider = "black", splitBroll = "subway_surfers",
  customBrollPreviewUrl = null,
  progressBar = false, setProgressBar,
  progressBarColor = "#FACC15", setProgressBarColor,
  progressBarPosition = "top", setProgressBarPosition,
  progressBarHeight = 10, setProgressBarHeight,
  onTimeUpdate, onLoadedMetadata, onDurationChange, onPlay, onPause, onEnded, isMuted = true,
}) {
  return (
    <div className="wizard-screen">
      <div className="w3-grid">
        <div className="card w3-left">
          <div className="card-h"><h2>Cinematic effects</h2></div>
          <div className="studio-pane" style={{ padding: "16px 0 0" }}>
            <Cinematic cinematic={studio.cinematic} setCine={studio.setCine} resetCine={studio.resetCine} />
          </div>

          {/* Retention Progress Bar (CapCut style) */}
          <div className="card-h" style={{ marginTop: 22, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div>
              <h2>⏱️ Retention Progress Bar</h2>
              <span className="hint" style={{ fontSize: "11px" }}>CapCut-style animated accent line</span>
            </div>
            <label style={{ cursor: "pointer", display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="checkbox"
                checked={progressBar}
                onChange={(e) => setProgressBar && setProgressBar(e.target.checked)}
                style={{ cursor: "pointer", accentColor: "var(--accent)" }}
              />
              <span style={{ fontSize: "12px", fontWeight: 600, color: progressBar ? "var(--accent)" : "var(--text-dim)" }}>
                {progressBar ? "ON" : "OFF"}
              </span>
            </label>
          </div>

          {progressBar && (
            <div className="studio-pane" style={{ padding: "12px 0 0", display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <label className="fieldlabel" style={{ marginBottom: 6 }}>Position</label>
                <div className="toggle" style={{ display: "grid", gridTemplateColumns: "1fr 1fr" }}>
                  <button
                    type="button"
                    className={progressBarPosition === "top" ? "active" : ""}
                    onClick={() => setProgressBarPosition && setProgressBarPosition("top")}
                  >
                    ⬆️ Top of Video
                  </button>
                  <button
                    type="button"
                    className={progressBarPosition === "bottom" ? "active" : ""}
                    onClick={() => setProgressBarPosition && setProgressBarPosition("bottom")}
                  >
                    ⬇️ Bottom of Video
                  </button>
                </div>
              </div>

              <div>
                <label className="fieldlabel" style={{ marginBottom: 6 }}>Accent Color</label>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  {[
                    ["#FACC15", "⚡ Yellow"],
                    ["#06B6D4", "🌊 Cyan"],
                    ["#EC4899", "🔥 Pink"],
                    ["#22C55E", "🟢 Green"],
                    ["#FFFFFF", "⚪ White"],
                    ["#EF4444", "🔴 Red"],
                  ].map(([hex, label]) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setProgressBarColor && setProgressBarColor(hex)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        padding: "6px 10px",
                        borderRadius: "8px",
                        border: progressBarColor === hex ? "2px solid var(--accent)" : "1px solid var(--line)",
                        background: progressBarColor === hex ? "rgba(56, 189, 248, 0.15)" : "var(--surface-2)",
                        color: "var(--text)",
                        fontSize: "12px",
                        cursor: "pointer",
                      }}
                    >
                      <span style={{ width: 12, height: 12, borderRadius: "50%", background: hex, display: "inline-block", border: "1px solid rgba(0,0,0,0.3)" }} />
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                  <label className="fieldlabel">Thickness</label>
                  <span style={{ fontSize: "11.5px", color: "var(--text-dim)" }}>{progressBarHeight}px</span>
                </div>
                <input
                  type="range"
                  min="6"
                  max="18"
                  step="2"
                  value={progressBarHeight}
                  onChange={(e) => setProgressBarHeight && setProgressBarHeight(parseInt(e.target.value, 10))}
                  style={{ width: "100%", accentColor: "var(--accent)" }}
                />
              </div>
            </div>
          )}

          <div className="card-h" style={{ marginTop: 22 }}><h2>Signature / watermark</h2></div>
          <div className="studio-pane" style={{ padding: "16px 0 0" }}>
            <SignaturePane sig={signature} setSig={setSig} />
            <ImageWatermarkPane wm={imageWatermark} setWm={setImageWatermark} isSquare={fit === "square"} onSwitchToSquare={onSwitchToSquare} />
          </div>
        </div>

        <div className="w3-right">
          <PhonePreview cfg={studio.cfg} cinematic={studio.cinematic} language={language} media={media}
            preparing={!media && sourceReady} aspect={aspect} fit={fit} squareCorners={squareCorners} barText={barText}
            barTextColor={barTextColor} barTextAnim={barTextAnim}
            signature={signature} setSig={setSig} videoRef={videoRef}
            imageWatermark={imageWatermark} setImageWatermark={setImageWatermark}
            overrides={studio.overrides} setOverride={studio.setOverride}
            captionsEnabled={captionsEnabled}
            splitScreen={splitScreen} splitDivider={splitDivider} splitBroll={splitBroll}
            customBrollPreviewUrl={customBrollPreviewUrl}
            progressBar={progressBar} progressBarColor={progressBarColor} progressBarPosition={progressBarPosition} progressBarHeight={progressBarHeight}
            onTimeUpdate={onTimeUpdate} onLoadedMetadata={onLoadedMetadata}
            onDurationChange={onDurationChange} onPlay={onPlay} onPause={onPause} onEnded={onEnded}
            isMuted={isMuted} />
        </div>
      </div>

      <div className="wizard-nav">
        <button className="btn btn-ghost" onClick={onBack}>← Back</button>
        <button className="btn btn-primary" onClick={onNext}>Next →</button>
      </div>
    </div>
  );
}
