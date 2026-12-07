import { useState } from "react";
import { captionLineStyle, effectiveCfg } from "../../caption.js";
import Customizer from "../../components/Customizer.jsx";
import PhonePreview from "../../components/PhonePreview.jsx";
import Transcript from "../../components/Transcript.jsx";
import { Icons } from "../../components/Icons.jsx";

function Chip({ label, cfg, active, trending, custom, onClick, onDelete }) {
  const words = (label || "Aa").split(/\s+/).slice(0, 2);
  const style = captionLineStyle(cfg, { fontPx: 16, scale: 0.16 });
  const hl = (cfg.animation === "highlight" || cfg.karaoke) ? words.length - 1 : -1;
  return (
    <button type="button" className={"chip" + (active ? " active" : "")} onClick={onClick}>
      {custom ? <span className="tag custom">Custom</span> : trending ? <span className="tag">Trending</span> : null}
      {custom && <span className="chip-del" onClick={(e) => { e.stopPropagation(); onDelete(); }}>✕</span>}
      <span className="stage"><span className="sample" style={style}>
        {words.map((w, i) => <span key={i} style={{ color: i === hl ? (cfg.highlight_color || "#FFD400") : undefined }}>{w} </span>)}
      </span></span>
      <span className="name">{label}</span>
    </button>
  );
}

function SaveBlock({ s, open, setOpen }) {
  const [name, setName] = useState("");
  const commit = () => { if (s.saveCurrentPreset(name)) { setOpen(false); setName(""); } };
  if (!open) return null;
  return (
    <div className="save-form">
      <input type="text" placeholder="Name your style…" value={name} maxLength={40} autoFocus
        onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") setOpen(false); }} />
      <button className="btn btn-primary" onClick={commit}>Save</button>
      <button className="btn" onClick={() => setOpen(false)}>✕</button>
    </div>
  );
}

// Screen 3 — Transcription & Caption Styles. Transcription already started in
// the background the moment Screen 2 was entered (usePrep); this screen just
// surfaces its progress alongside the full style picker (built-in themes,
// live customizer, and saveable custom presets — unchanged from before).
export default function Screen3Captions({
  studio, language, onFontUpload, media, prepView, sourceReady,
  transcript, curTime, seekTo, videoRef, duration, aspect, fit, squareCorners = "round", barText, barTextColor, barTextAnim, signature, setSig,
  imageWatermark = null, setImageWatermark = null,
  onBack, onNext, onEditSegment,
  splitScreen = false, splitDivider = "black", splitBroll = "subway_surfers",
  customBrollPreviewUrl = null,
  progressBar = false, progressBarColor = "#FACC15", progressBarPosition = "top", progressBarHeight = 10,
  onTimeUpdate, onLoadedMetadata, onDurationChange, onPlay, onPause, onEnded, isMuted = true,
}) {
  const [tab, setTab] = useState("themes");
  const [cat, setCat] = useState("all");
  const [saveOpen, setSaveOpen] = useState(false);
  const s = studio;
  const filtered = (s.presets || []).filter((p) => {
    if (cat === "all") return true;
    return (p.category || "viral") === cat;
  });

  return (
    <div className="wizard-screen">
      <div className="w3-grid">
        <div className="card w3-left">
          <div className="card-h"><h2>Caption style</h2></div>
          <div className="studio-tabs">
            <button className={"studio-tab" + (tab === "themes" ? " active" : "")} onClick={() => setTab("themes")}><Icons.library /><span className="studio-tab-lbl">Themes</span></button>
            <button className={"studio-tab" + (tab === "style" ? " active" : "")} onClick={() => setTab("style")}><Icons.create /><span className="studio-tab-lbl">Customize</span></button>
            <button className={"studio-tab" + (tab === "presets" ? " active" : "")} onClick={() => setTab("presets")}><Icons.download /><span className="studio-tab-lbl">My presets</span></button>
            <button className={"studio-tab" + (tab === "transcript" ? " active" : "")} onClick={() => setTab("transcript")}><Icons.bolt /><span className="studio-tab-lbl">Transcript</span></button>
          </div>

          {tab === "themes" && (
            <div className="studio-pane">
              <div className="toggle" style={{ marginBottom: "12px", width: "100%", justifyContent: "flex-start", gap: "4px" }}>
                {[
                  { id: "all", label: `All (${s.presets?.length || 0})` },
                  { id: "viral", label: "🔥 Viral" },
                  { id: "cyber", label: "⚡ Cyber & Tech" },
                  { id: "boxed", label: "📦 Boxed" },
                  { id: "podcast", label: "🎙️ Podcast & Clean" },
                ].map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={cat === c.id ? "active" : ""}
                    style={{ padding: "6px 12px", fontSize: "12px" }}
                    onClick={() => setCat(c.id)}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              <div className="chips" style={{ maxHeight: "420px" }}>
                {filtered.map((p) => (
                  <Chip
                    key={p.id}
                    label={p.label}
                    trending={p.trending}
                    cfg={p}
                    active={s.activeKey === p.id}
                    onClick={() => s.selectPreset(p.id)}
                  />
                ))}
              </div>
            </div>
          )}

          {tab === "style" && (
            <div className="studio-pane">
              <div className="style-head">
                <span className="eyebrow">Customize</span>
                <button className="save-btn" onClick={() => setSaveOpen((v) => !v)}><Icons.download /> Save current</button>
              </div>
              <SaveBlock s={s} open={saveOpen} setOpen={setSaveOpen} />
              <Customizer studio={s} onFontUpload={onFontUpload} />
            </div>
          )}

          {tab === "presets" && (
            <div className="studio-pane">
              <div className="style-head">
                <span className="eyebrow">My styles</span>
                <button className="save-btn" onClick={() => setSaveOpen((v) => !v)}><Icons.download /> Save current</button>
              </div>
              <SaveBlock s={s} open={saveOpen} setOpen={setSaveOpen} />
              <div className="chips">
                {s.userPresets.map((up) => (
                  <Chip key={up.id} label={up.label} custom active={s.activeKey === up.id}
                    cfg={effectiveCfg(s.presets, up.base, up.overrides)}
                    onClick={() => s.selectUserPreset(up)} onDelete={() => s.removeUserPreset(up.id)} />
                ))}
                {!s.userPresets.length && (
                  <div className="empty" style={{ gridColumn: "1/-1", padding: 24 }}>No saved styles yet — tune a look in <b>Customize</b> and hit “Save current”.</div>
                )}
              </div>
            </div>
          )}

          {tab === "transcript" && (
            <div className="studio-pane">
              <Transcript state={transcript} onSeek={seekTo} currentTime={curTime} onEditSegment={onEditSegment} />
            </div>
          )}
        </div>

        <div className="w3-right">
          <PhonePreview cfg={studio.cfg} cinematic={studio.cinematic} language={language} media={media}
            preparing={!media && sourceReady} aspect={aspect} fit={fit} squareCorners={squareCorners} barText={barText}
            barTextColor={barTextColor} barTextAnim={barTextAnim}
            signature={signature} setSig={setSig} videoRef={videoRef}
            imageWatermark={imageWatermark} setImageWatermark={setImageWatermark}
            overrides={studio.overrides} setOverride={studio.setOverride}
            splitScreen={splitScreen} splitDivider={splitDivider} splitBroll={splitBroll}
            customBrollPreviewUrl={customBrollPreviewUrl}
            progressBar={progressBar} progressBarColor={progressBarColor} progressBarPosition={progressBarPosition} progressBarHeight={progressBarHeight}
            onTimeUpdate={onTimeUpdate} onLoadedMetadata={onLoadedMetadata}
            onDurationChange={onDurationChange} onPlay={onPlay} onPause={onPause} onEnded={onEnded}
            isMuted={isMuted} />
          <div className={"prep prep-" + (prepView.phase || "idle")}>
            <div className="prep-row">
              <span className="prep-msg">
                {["downloading", "transcribing", "downloaded", "idle"].includes(prepView.phase) && <span className="spinner" />}
                {prepView.phase === "ready" && <span className="prep-ok">✓</span>}
                {prepView.phase === "error" && <span className="prep-ok" style={{ color: "var(--danger)" }}>!</span>}
                {prepView.message || "Preparing video…"}
              </span>
              {prepView.pct != null && <span className="prep-pct">{prepView.pct}%</span>}
            </div>
            <div className="track"><div className={"fill" + (prepView.pct == null ? " indeterminate" : "")} style={prepView.pct == null ? {} : { width: prepView.pct + "%" }} /></div>
          </div>
        </div>
      </div>

      <div className="wizard-nav">
        <button className="btn btn-ghost" onClick={onBack}>← Back</button>
        <button className="btn btn-primary" onClick={onNext}>Next →</button>
      </div>
    </div>
  );
}
