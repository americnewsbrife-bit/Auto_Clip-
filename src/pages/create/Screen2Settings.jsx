import { useState, useRef, useEffect } from "react";
import { api } from "../../api.js";
import { LANGS } from "../../caption.js";
import { Icons } from "../../components/Icons.jsx";
import PhonePreview from "../../components/PhonePreview.jsx";
import ClipMusicRange from "../../components/ClipMusicRange.jsx";

const ASPECTS = [
  ["9:16", "9:16 Vertical"],
  ["4:5", "4:5 Portrait"],
  ["16:9", "16:9 Landscape"],
  ["1:1", "1:1 Square"],
];

const SAMPLE_TITLE_WORDS = "NOBODY TELLS YOU THE TRUTH ABOUT THIS ONE SIMPLE HABIT THAT QUIETLY CHANGES EVERYTHING IN YOUR LIFE".split(" ");
function sampleTitle(n) {
  const k = Math.max(2, Math.min(15, Math.round(n) || 8));
  const w = SAMPLE_TITLE_WORDS.slice(0, k);
  if (k <= 6) return w.join(" ");
  const mid = Math.ceil(w.length / 2);
  return w.slice(0, mid).join(" ") + "\n" + w.slice(mid).join(" ");
}

function fmtTime(sec) {
  if (sec == null || isNaN(sec) || !isFinite(sec)) return "0:00";
  const clamped = Math.max(0, sec);
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  const sInt = Math.floor(s);
  const frac = Math.round((s - sInt) * 10);
  if (frac > 0 && frac < 10) {
    return `${m}:${String(sInt).padStart(2, "0")}.${frac}`;
  }
  return `${m}:${String(sInt).padStart(2, "0")}`;
}

function parseTime(val) {
  if (typeof val === "number") return Math.max(0, val);
  if (!val || typeof val !== "string") return 0;
  const trimmed = val.trim();
  if (trimmed.includes(":")) {
    const parts = trimmed.split(":");
    if (parts.length === 2) {
      const m = parseFloat(parts[0]) || 0;
      const s = parseFloat(parts[1]) || 0;
      return Math.max(0, m * 60 + s);
    }
    if (parts.length === 3) {
      const h = parseFloat(parts[0]) || 0;
      const m = parseFloat(parts[1]) || 0;
      const s = parseFloat(parts[2]) || 0;
      return Math.max(0, h * 3600 + m * 60 + s);
    }
  }
  return Math.max(0, parseFloat(trimmed) || 0);
}

// Screen 2 — Basic Settings & Clip Selection.
// Supports both AI Auto Highlights and Custom Timestamp Ranges.
export default function Screen2Settings({
  media, sourceReady, prepView, outputAspect, setOutputAspect,
  squareCorners, setSquareCorners, barText, setBarText, barTextColor, setBarTextColor,
  barTextAnim, setBarTextAnim,
  barTextFont = "", setBarTextFont, autoTitle = false, setAutoTitle = null, autoTitleWords = 8, setAutoTitleWords = null, setPreviewTitleStyle = null, barTextSize = 100, setBarTextSize, barTextOutline = "#000000", setBarTextOutline,
  language, changeLanguage, device, setDevice, devices,
  numClips, setNumClips, clipLen, setClipLen,
  removeEmptyAir, setRemoveEmptyAir,
  faceTracking, setFaceTracking,
  clipMode = "auto", setClipMode,
  customClips = [], setCustomClips,
  curTime = 0, vidDuration = null, seekTo,
  isPlaying = false, togglePlay, isMuted = true, toggleMute,
  transcript,
  onTimeUpdate, onLoadedMetadata, onDurationChange, onPlay, onPause, onEnded,
  studio, aspect, fit, signature, setSig, videoRef,
  onBack, onNext, nextEnabled,
  captionsEnabled = true,
  splitScreen = false, setSplitScreen,
  splitBroll = "subway_surfers", setSplitBroll,
  splitDivider = "black", setSplitDivider,
  splitFaceTracking = true, setSplitFaceTracking,
  customBrollId, setCustomBrollId,
  customBrollName, setCustomBrollName,
  customBrollPreviewUrl, setCustomBrollPreviewUrl,
  imageWatermark = null, setImageWatermark = null,
  tracks = [], onMusicUpload = null,
}) {
  const isSquare = outputAspect === "1:1";
  const previewTimerRef = useRef(null);
  const brollInputRef = useRef(null);
  const audioRef = useRef(null);
  const musicFileRef = useRef(null);
  const musicTargetRef = useRef(null);
  const [musicBusy, setMusicBusy] = useState(null);
  const [brollUploading, setBrollUploading] = useState(false);
  const [brollUpPct, setBrollUpPct] = useState(0);

  async function handleBrollUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (setCustomBrollName) setCustomBrollName(file.name);
    if (setCustomBrollPreviewUrl) setCustomBrollPreviewUrl(URL.createObjectURL(file));
    if (setSplitBroll) setSplitBroll("custom");
    setBrollUploading(true);
    setBrollUpPct(0);
    try {
      const res = await api.upload(file, (pct) => setBrollUpPct(pct));
      if (res && res.upload_id) {
        if (setCustomBrollId) setCustomBrollId(res.upload_id);
      }
    } catch (err) {
      alert("Failed to upload custom B-Roll: " + (err.message || err));
    } finally {
      setBrollUploading(false);
    }
  }

  const effectiveDuration = (vidDuration && isFinite(vidDuration) && vidDuration > 0)
    ? vidDuration
    : (transcript?.duration || prepView?.duration || 0);

  const [activeClipId, setActiveClipId] = useState(null);
  const activeCustomClip = (customClips && customClips.find((c) => c.id === activeClipId)) || (customClips && customClips[0]) || null;
  const effectiveBarText = clipMode === "custom"
    ? (activeCustomClip?.header && typeof activeCustomClip.header === "string" && activeCustomClip.header.trim() !== ""
        ? activeCustomClip.header
        : barText)
    : barText;

  function updateClip(id, patch) {
    if (!setCustomClips) return;
    setCustomClips((cls) => cls.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }

  const clipsRef = useRef(customClips);
  clipsRef.current = customClips;

  useEffect(() => () => {
    if (previewTimerRef.current) clearInterval(previewTimerRef.current);
    if (audioRef.current) audioRef.current.pause();
  }, []);

  function setClipMusic(id, base) {
    updateClip(id, { music: { start: 0, end: null, volume: 60, ...base } });
  }
  function patchClipMusic(id, patch) {
    if (!setCustomClips) return;
    setCustomClips((cls) => cls.map((c) => (c.id === id && c.music ? { ...c, music: { ...c.music, ...patch } } : c)));
  }
  function removeClipMusic(id) { updateClip(id, { music: null }); }
  // Default end = track length, capped to the clip length (only when not chosen yet).
  function initMusicEnd(id, trackDur) {
    if (!setCustomClips) return;
    setCustomClips((cls) => cls.map((c) => {
      if (c.id !== id || !c.music || c.music.end != null) return c;
      const clipDur = Math.max(1, c.end - c.start);
      return { ...c, music: { ...c.music, end: Math.round(Math.min(trackDur, clipDur) * 100) / 100 } };
    }));
  }
  async function pickClipMusicFile(file) {
    const id = musicTargetRef.current;
    if (!file || !onMusicUpload || id == null) return;
    setMusicBusy(id);
    try {
      const t = await onMusicUpload(file);
      setClipMusic(id, { file: t.file, name: t.name });
    } catch (err) {
      alert("Music upload failed: " + (err.message || err));
    } finally {
      setMusicBusy(null);
      if (musicFileRef.current) musicFileRef.current.value = "";
    }
  }
  const listenTimerRef = useRef(null);
  const [listening, setListening] = useState(null);

  function stopMusicListen() {
    if (listenTimerRef.current) { clearInterval(listenTimerRef.current); listenTimerRef.current = null; }
    const a = audioRef.current;
    if (a) a.pause();
    setListening(null);
  }

  // Play only the chosen music segment (start -> end) at the chosen volume.
  function listenMusic(id) {
    if (listening === id) { stopMusicListen(); return; }
    const m = clipsRef.current.find((c) => c.id === id)?.music;
    const a = audioRef.current;
    if (!m || !m.file || !a) return;
    if (previewTimerRef.current) { clearInterval(previewTimerRef.current); previewTimerRef.current = null; }
    const v = videoRef?.current;
    if (v && !v.paused) { v.pause(); if (onPause) onPause(); }
    if (listenTimerRef.current) { clearInterval(listenTimerRef.current); listenTimerRef.current = null; }
    a.pause();
    const ms = m.start || 0;
    const begin = () => {
      try { a.currentTime = ms; } catch {}
      a.play().catch(() => {});
    };
    a.src = `/music/${encodeURIComponent(m.file)}`;
    a.volume = Math.max(0, Math.min(1, (m.volume ?? 60) / 100));
    a.addEventListener("loadedmetadata", begin, { once: true });
    a.load();
    setListening(id);
    listenTimerRef.current = setInterval(() => {
      const mm = clipsRef.current.find((c) => c.id === id)?.music;
      if (!mm || !mm.file) { stopMusicListen(); return; }
      a.volume = Math.max(0, Math.min(1, (mm.volume ?? 60) / 100));
      const me = mm.end != null ? mm.end : (isFinite(a.duration) ? a.duration : ms + 30);
      if (a.ended || (a.currentTime >= me && a.readyState >= 2 && a.currentTime > ms)) stopMusicListen();
    }, 100);
  }
  function updateClipInput(id, field, text) {
    updateClip(id, { [field]: text });
  }

  function commitClipTime(id, field) {
    if (!setCustomClips) return;
    setCustomClips((cls) =>
      cls.map((c) => {
        if (c.id !== id) return c;
        const inputKey = field === "start" ? "startInput" : "endInput";
        const valStr = c[inputKey];
        if (valStr == null) return c;
        const parsed = parseTime(valStr);
        return {
          ...c,
          [field]: parsed,
          [inputKey]: undefined,
        };
      })
    );
  }

  function setClipToCurrent(id, field) {
    const current = videoRef?.current?.currentTime ?? curTime ?? 0;
    const rounded = Math.round(current * 10) / 10;
    if (!setCustomClips) return;
    setCustomClips((cls) =>
      cls.map((c) => {
        if (c.id !== id) return c;
        const inputKey = field === "start" ? "startInput" : "endInput";
        return {
          ...c,
          [field]: rounded,
          [inputKey]: undefined,
        };
      })
    );
  }

  function addClip() {
    if (!setCustomClips) return;
    setCustomClips((cls) => {
      const last = cls[cls.length - 1];
      const start = last ? Math.round(last.end * 10) / 10 : 0;
      const durationTarget = 30;
      const end = vidDuration ? Math.min(vidDuration, start + durationTarget) : start + durationTarget;
      const newId = Date.now() + Math.random();
      return [
        ...cls,
        {
          id: newId,
          start,
          end: Math.max(start + 1, end),
          title: `Custom Clip ${cls.length + 1}`,
          header: "",
        },
      ];
    });
  }

  function removeClip(id) {
    if (!setCustomClips || customClips.length <= 1) return;
    setCustomClips((cls) => cls.filter((c) => c.id !== id));
  }

  function previewRange(start, end, clipId) {
    if (!videoRef?.current) return;
    const v = videoRef.current;
    const a = audioRef.current;
    if (previewTimerRef.current) {
      clearInterval(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    if (a) a.pause();

    // Unmute the video so the clip's own voice plays together with the music.
    if (v.muted) { if (toggleMute) toggleMute(); else v.muted = false; }
        const applyVoice = () => {
      const cc = clipsRef.current.find((x) => x.id === clipId);
      const vol = cc?.clipMute ? 0 : Math.max(0, Math.min(1, (cc?.clipVolume ?? 100) / 100));
      try { v.volume = vol; } catch {}
    };
    applyVoice();
    stopMusicListen();
    const m0 = clipsRef.current.find((c) => c.id === clipId)?.music;
    try {
      v.currentTime = Math.max(0, start);
      v.play().catch(() => {});
      if (onPlay) onPlay();
    } catch {}

    if (m0 && m0.file && a) {
      a.src = `/music/${encodeURIComponent(m0.file)}`;
      a.volume = Math.max(0, Math.min(1, (m0.volume ?? 60) / 100));
      try { a.currentTime = m0.start || 0; } catch {}
      a.play().catch(() => {});
    }

    const interval = setInterval(() => {
      if (!v || v.paused || v.currentTime >= end) { try { v.volume = 1; } catch {} } else { applyVoice(); }
      if (!v || v.paused) {
        clearInterval(interval);
        if (a) a.pause();
        return;
      }
      if (v.currentTime >= end) {
        v.pause();
        if (onPause) onPause();
        clearInterval(interval);
        if (a) a.pause();
        return;
      }
      const m = clipsRef.current.find((c) => c.id === clipId)?.music;
      if (m && m.file && a) {
        a.volume = Math.max(0, Math.min(1, (m.volume ?? 60) / 100));
        const ms = m.start || 0;
        const me = m.end != null ? m.end : (isFinite(a.duration) ? a.duration : ms + 1);
        const segLen = Math.max(0.5, me - ms);
        // Same rule as export: loop the chosen segment; if it is longer than the clip, it is simply cut.
        const expected = ms + ((((v.currentTime - start) % segLen) + segLen) % segLen);
        if (a.paused) a.play().catch(() => {});
        if (Math.abs(a.currentTime - expected) > 0.35) { try { a.currentTime = expected; } catch {} }
      }
    }, 100);
    previewTimerRef.current = interval;
  }

  const titleFonts = (() => { const seen = new Set(); return [...((studio && studio.fonts && studio.fonts.user) || []), ...((studio && studio.fonts && studio.fonts.multilingual) || []), ...((studio && studio.fonts && studio.fonts.bundled) || [])].filter((f) => f && f.file && !seen.has(f.file) && seen.add(f.file)); })();
  const _hf = clipMode === "custom" && activeCustomClip ? (activeCustomClip.hFont || "") : "";
  const _hs = clipMode === "custom" && activeCustomClip && activeCustomClip.hSize != null ? activeCustomClip.hSize : null;
  const _ho = clipMode === "custom" && activeCustomClip ? (activeCustomClip.hOutline || "") : "";
  useEffect(() => {
    if (!setPreviewTitleStyle) return undefined;
    setPreviewTitleStyle({ font: _hf, size: _hs, outline: _ho });
    return () => setPreviewTitleStyle(null);
  }, [_hf, _hs, _ho]);
  const _customHasHdr = clipMode === "custom" && activeCustomClip && typeof activeCustomClip.header === "string" && activeCustomClip.header.trim() !== "";
  const previewTitleText = (autoTitle && !_customHasHdr) ? sampleTitle(autoTitleWords) : effectiveBarText;
  const customValid = clipMode !== "custom" || customClips.some((c) => c.end > c.start);

  return (
    <div className="wizard-screen">
      <audio ref={audioRef} preload="auto" style={{ display: "none" }} />
      <input ref={musicFileRef} type="file" hidden
        accept="audio/*,video/*,.mp3,.m4a,.wav,.aac,.ogg,.flac,.mp4,.mov,.mkv,.webm,.m4v"
        onChange={(e) => pickClipMusicFile(e.target.files[0])} />
      <div className="w3-grid">
        <div className="card w3-left">
          <div className="card-h"><h2>Basic settings</h2></div>

          <label className="fieldlabel">Layout Mode</label>
          <div className="toggle" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", marginBottom: 14 }}>
            <button
              type="button"
              className={!splitScreen ? "active" : ""}
              onClick={() => setSplitScreen && setSplitScreen(false)}
            >
              📱 Standard Video
            </button>
            <button
              type="button"
              className={splitScreen ? "active" : ""}
              onClick={() => {
                if (setSplitScreen) setSplitScreen(true);
                setOutputAspect("9:16");
              }}
            >
              🏄 Viral Split-Screen
            </button>
          </div>

          {splitScreen ? (
            <div className="split-screen-card" style={{ marginBottom: 16 }}>
              <label className="fieldlabel">B-Roll Retention Loop</label>
              <div className="toggle" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", marginBottom: 12 }}>
                <button
                  type="button"
                  className={splitBroll === "subway_surfers" ? "active" : ""}
                  onClick={() => setSplitBroll && setSplitBroll("subway_surfers")}
                >
                  🏄 Subway (4K)
                </button>
                <button
                  type="button"
                  className={splitBroll === "satisfying" ? "active" : ""}
                  onClick={() => setSplitBroll && setSplitBroll("satisfying")}
                >
                  ✨ Satisfying
                </button>
                <button
                  type="button"
                  className={splitBroll === "custom" ? "active" : ""}
                  onClick={() => {
                    setSplitBroll && setSplitBroll("custom");
                    if (!customBrollId && brollInputRef.current) {
                      brollInputRef.current.click();
                    }
                  }}
                >
                  📁 Custom...
                </button>
              </div>

              {splitBroll === "custom" && (
                <div style={{ marginBottom: 12, padding: "12px 14px", background: "rgba(56, 189, 248, 0.07)", border: "1px dashed rgba(56, 189, 248, 0.4)", borderRadius: 10 }}>
                  <input
                    ref={brollInputRef}
                    type="file"
                    accept="video/*"
                    style={{ display: "none" }}
                    onChange={handleBrollUpload}
                  />
                  {customBrollId ? (
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <span style={{ fontSize: 22 }}>🎮</span>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 13, color: "var(--text)" }}>{customBrollName || "Custom B-Roll Video"}</div>
                          <div style={{ fontSize: 11, color: "var(--accent)" }}>✓ Uploaded & active in bottom split</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        style={{ padding: "4px 10px", fontSize: 12 }}
                        onClick={() => brollInputRef.current?.click()}
                      >
                        Change
                      </button>
                    </div>
                  ) : brollUploading ? (
                    <div style={{ textAlign: "center", padding: "8px 0" }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: "var(--accent)", marginBottom: 6 }}>
                        Uploading B-roll video… {brollUpPct}%
                      </div>
                      <div style={{ height: 6, background: "rgba(255,255,255,0.1)", borderRadius: 3, overflow: "hidden" }}>
                        <div style={{ height: "100%", width: `${brollUpPct}%`, background: "var(--accent)", transition: "width 0.2s" }} />
                      </div>
                    </div>
                  ) : (
                    <div
                      style={{ textAlign: "center", cursor: "pointer", padding: "8px 4px" }}
                      onClick={() => brollInputRef.current?.click()}
                    >
                      <div style={{ fontSize: 20, marginBottom: 4 }}>📤</div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: "var(--accent)" }}>Click to upload custom gameplay / B-roll</div>
                      <div style={{ fontSize: 11, color: "var(--text-dim)", marginTop: 2 }}>Supports MP4, MOV, WEBM, MKV (Minecraft, GTA, ASMR, etc.)</div>
                    </div>
                  )}
                </div>
              )}

              <div className="split-screen-notice">
                <span className="split-badge-icon">{splitBroll === "custom" ? "🎮" : splitBroll === "satisfying" ? "✨" : "🏄"}</span>
                <div>
                  <div style={{ fontWeight: 600, fontSize: "13px", color: "var(--accent)" }}>
                    {splitBroll === "custom"
                      ? (customBrollName ? `Custom B-Roll: ${customBrollName}` : "Custom B-Roll Split Active")
                      : splitBroll === "satisfying"
                      ? "Oddly Satisfying ASMR Split Active"
                      : "Subway Surfers Viral Split Active"}
                  </div>
                  <div style={{ fontSize: "11px", color: "var(--text-dim)", marginTop: 2 }}>
                    {splitBroll === "custom"
                      ? "Top speaker auto-centered via AI face tracking; bottom uses your custom uploaded video loop (auto-scaled & muted). Formatted for TikTok, Reels & Shorts."
                      : splitBroll === "satisfying"
                      ? "Top speaker auto-centered via AI face tracking; bottom Oddly Satisfying worker & restoration compilation (muted). Formatted for TikTok, Reels & Shorts."
                      : "Top speaker auto-centered via AI face tracking; bottom Subway Surfers 4K endless run loop (muted). Formatted for TikTok, Reels & Shorts."}
                  </div>
                </div>
              </div>

              <div className="row" style={{ gap: 12, marginTop: 12, flexWrap: "wrap" }}>
                <div style={{ flex: 1, minWidth: 140 }}>
                  <label className="fieldlabel">Divider Style</label>
                  <div className="toggle">
                    {[["black", "⬛ Black (Best)"], ["none", "None"], ["blue", "⚡ Blue"]].map(([v, l]) => (
                      <button
                        key={v}
                        type="button"
                        className={splitDivider === v ? "active" : ""}
                        onClick={() => setSplitDivider && setSplitDivider(v)}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ flex: 1, minWidth: 140 }}>
                  <label className="fieldlabel">Speaker Tracking</label>
                  <button
                    type="button"
                    className={`btn-toggle-option ${splitFaceTracking ? "active" : ""}`}
                    onClick={() => setSplitFaceTracking && setSplitFaceTracking(!splitFaceTracking)}
                    style={{ width: "100%", height: 36, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 12px" }}
                  >
                    <span>🎯 AI Center</span>
                    <span className={`badge-pill ${splitFaceTracking ? "badge-pill-active" : ""}`}>
                      {splitFaceTracking ? "ON" : "OFF"}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <label className="fieldlabel">Output aspect ratio</label>
              <div className="toggle">
                {ASPECTS.map(([v, l]) => <button key={v} className={outputAspect === v ? "active" : ""} onClick={() => setOutputAspect(v)}>{l}</button>)}
              </div>

              <label className="fieldlabel">Corners</label>
              <div className="toggle">
                {["round", "square"].map((c) => <button key={c} className={squareCorners === c ? "active" : ""} onClick={() => setSquareCorners(c)}>{c[0].toUpperCase() + c.slice(1)}</button>)}
              </div>

              <label className="fieldlabel">Title text (top) — Shift+Enter for a new line</label>
              <textarea className="title-area" placeholder="Title shown over the video…&#10;Second line…" rows={2} maxLength={120}
                value={barText} onChange={(e) => setBarText(e.target.value)} />
              <div className="row" style={{ gap: 12, marginTop: 10, alignItems: "center" }}>
                <label className="swatch">Title colour<input type="color" value={barTextColor} onChange={(e) => setBarTextColor(e.target.value)} /></label>
                <div style={{ flex: 1 }}>
                  <label className="fieldlabel">Animation</label>
                  <select value={barTextAnim} onChange={(e) => setBarTextAnim(e.target.value)}>
                    <option value="none">None</option>
                    <option value="fade">Fade in</option>
                    <option value="slide">Slide up</option>
                  </select>
                </div>
              </div>
            </>
          )}

          <details className="ts-box">
            <summary className="ts-sum"><span>🎨 Title style</span><span className="ts-badge">{(barTextFont || barTextSize !== 100 || (barTextOutline || "").toLowerCase() !== "#000000") ? "Custom" : "Default"}</span></summary>
            <div className="row" style={{ gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
              <div style={{ flex: 1, minWidth: 180 }}>
                <label className="fieldlabel">Font</label>
                <select value={barTextFont} onChange={(e) => setBarTextFont && setBarTextFont(e.target.value)}>
                  <option value="">Default (Roboto Bold)</option>
                  {titleFonts.map((f) => <option key={f.file} value={f.file}>{f.family}</option>)}
                </select>
              </div>
              <label className="swatch">Text colour<input type="color" value={barTextColor} onChange={(e) => setBarTextColor(e.target.value)} /></label>
              <label className="swatch">Outline colour<input type="color" value={barTextOutline} onChange={(e) => setBarTextOutline && setBarTextOutline(e.target.value)} /></label>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10 }}>
              <label style={{ fontSize: 12, minWidth: 90 }}>Size {Math.round(barTextSize)}%</label>
              <input type="range" min="60" max="160" value={barTextSize} onChange={(e) => setBarTextSize && setBarTextSize(parseFloat(e.target.value))} style={{ flex: 1 }} />
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setBarTextFont && setBarTextFont(""); setBarTextSize && setBarTextSize(100); setBarTextOutline && setBarTextOutline("#000000"); }}>Reset</button>
            </div>
            </details>
          <div style={{ marginTop: 12, padding: "10px 12px", border: "1px solid rgba(124,77,255,0.35)", borderRadius: 12, background: "linear-gradient(135deg, rgba(124,77,255,0.08), rgba(56,189,248,0.06))" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <span style={{ fontWeight: 700, fontSize: 13 }}>✨ AI catchy title (top text)</span>
              <div className="toggle">
                <button type="button" className={!autoTitle ? "active" : ""} onClick={() => setAutoTitle && setAutoTitle(false)}>OFF</button>
                <button type="button" className={autoTitle ? "active" : ""} onClick={() => setAutoTitle && setAutoTitle(true)}>ON</button>
              </div>
            </div>
            {autoTitle && (
              <>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 12 }}>Words</span>
                  <div className="toggle">
                    {[3, 5, 8, 10, 12, 15].map((n) => (
                      <button key={n} type="button" className={autoTitleWords === n ? "active" : ""} onClick={() => setAutoTitleWords && setAutoTitleWords(n)}>{n}</button>
                    ))}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 10 }}>
                  <select value={barTextFont} onChange={(e) => setBarTextFont && setBarTextFont(e.target.value)} style={{ maxWidth: 170 }} title="Title font">
                    <option value="">Font: default</option>
                    {titleFonts.map((f) => <option key={f.file} value={f.file}>{f.family}</option>)}
                  </select>
                  <label className="swatch">Text<input type="color" value={barTextColor} onChange={(e) => setBarTextColor(e.target.value)} /></label>
                  <label className="swatch">Outline<input type="color" value={barTextOutline} onChange={(e) => setBarTextOutline && setBarTextOutline(e.target.value)} /></label>
                  <label style={{ fontSize: 12 }}>Size {Math.round(barTextSize)}%</label>
                  <input type="range" min="60" max="160" value={barTextSize} onChange={(e) => setBarTextSize && setBarTextSize(parseFloat(e.target.value))} style={{ width: 110 }} />
                </div>
                <div className="fieldhint" style={{ marginTop: 6 }}>Each clip gets its own title. A header you type yourself is kept.</div>
              </>
            )}
          </div>
          <div className="row" style={{ gap: 16, marginTop: 14, flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 200 }}>
              <label className="fieldlabel">Processing mode</label>
              <select value={device} onChange={(e) => setDevice(e.target.value)}>
                {["auto", ...devices.filter((d) => d !== "auto")].filter((v, i, a) => a.indexOf(v) === i).map((d) => <option key={d} value={d}>{d === "cuda" ? "GPU (CUDA)" : d.toUpperCase()}</option>)}
              </select>
            </div>
            <div style={{ flex: 1, minWidth: 200, opacity: captionsEnabled ? 1 : 0.45 }}>
              <label className="fieldlabel">Caption language {captionsEnabled ? "" : "(Captions Off)"}</label>
              <select value={language} disabled={!captionsEnabled} onChange={(e) => changeLanguage(e.target.value)}>{LANGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </div>
          </div>

          {/* Clip Selection Mode Toggle */}
          <div style={{ marginTop: 18 }}>
            <label className="fieldlabel">Clip Selection Mode</label>
            <div className="toggle clip-mode-toggle">
              <button
                type="button"
                className={clipMode === "auto" ? "active" : ""}
                onClick={() => setClipMode && setClipMode("auto")}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <Icons.bolt /> Auto Highlights (AI)
                </span>
              </button>
              <button
                type="button"
                className={clipMode === "custom" ? "active" : ""}
                onClick={() => setClipMode && setClipMode("custom")}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <Icons.clock /> Custom Timestamps
                </span>
              </button>
            </div>
          </div>

          <div style={{ marginTop: 16 }}>
            <label className="fieldlabel">Remove Empty Air</label>
            <div className="toggle">
              <button type="button" className={!removeEmptyAir ? "active" : ""} onClick={() => setRemoveEmptyAir(false)}>OFF</button>
              <button type="button" className={removeEmptyAir ? "active" : ""} onClick={() => setRemoveEmptyAir(true)}>ON</button>
            </div>
            <span style={{ fontSize: "0.82rem", opacity: 0.7, marginTop: 4, display: "block" }}>
              Tightens long, unnecessary silence gaps inside clips while preserving natural conversational pacing.
            </span>
          </div>

          <div style={{ marginTop: 16 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <label className="fieldlabel" style={{ marginBottom: 0 }}>Auto Face Tracking</label>
              <span style={{
                fontSize: "0.75rem",
                padding: "2px 6px",
                borderRadius: "4px",
                background: isSquare ? "rgba(56, 189, 248, 0.15)" : "rgba(156, 163, 175, 0.15)",
                color: isSquare ? "var(--accent-hi)" : "#9ca3af",
                fontWeight: 500,
              }}>
                {isSquare ? "1:1 Square Only" : "Locked (1:1 Only)"}
              </span>
            </div>
            {isSquare ? (
              <>
                <div className="toggle" style={{ marginTop: 6 }}>
                  <button type="button" className={!faceTracking ? "active" : ""} onClick={() => setFaceTracking(false)}>OFF</button>
                  <button type="button" className={faceTracking ? "active" : ""} onClick={() => setFaceTracking(true)}>ON</button>
                </div>
                <span style={{ fontSize: "0.82rem", opacity: 0.7, marginTop: 4, display: "block" }}>
                  Smoothly follows the speaker's face with cinematic camera panning instead of a static center crop.
                </span>
              </>
            ) : (
              <div style={{
                marginTop: 6,
                padding: "8px 12px",
                borderRadius: "6px",
                background: "rgba(255, 255, 255, 0.04)",
                border: "1px dashed rgba(255, 255, 255, 0.15)",
                fontSize: "0.82rem",
                opacity: 0.65,
              }}>
                🔒 Available only when 1:1 Square aspect ratio is selected.
              </div>
            )}
          </div>

          {/* AUTO HIGHLIGHTS MODE */}
          {clipMode === "auto" && (
            <div className="w2-clip-settings" style={{ borderTop: "1px solid var(--line)", marginTop: 18, paddingTop: 14 }}>
              <div className="row" style={{ gap: 16, flexWrap: "wrap" }}>
                <div>
                  <label className="fieldlabel">Clips</label>
                  <div className="counter">
                    <button type="button" onClick={() => setNumClips((n) => Math.max(1, n - 1))}>−</button>
                    <input type="number" min="1" max="100" value={numClips} onChange={(e) => setNumClips(Math.max(1, Math.min(100, +e.target.value || 1)))} />
                    <button type="button" onClick={() => setNumClips((n) => Math.min(100, n + 1))}>+</button>
                  </div>
                </div>
                <div style={{ flex: 1, minWidth: 220 }}>
                  <label className="fieldlabel">Clip length</label>
                  <div className="toggle">
                    {[["Smart Auto", null], ["30s", 30], ["45s", 45], ["60s", 60]].map(([lbl, v]) => (
                      <button key={lbl} type="button" className={clipLen === v ? "active" : ""} onClick={() => setClipLen(v)}>{lbl}</button>
                    ))}
                    <button type="button" className={clipLen != null && ![30, 45, 60].includes(clipLen) ? "active" : ""}
                      onClick={() => setClipLen((c) => (c != null && ![30, 45, 60].includes(c) ? c : 90))}>Custom</button>
                  </div>
                  {clipLen != null && ![30, 45, 60].includes(clipLen) && (
                    <div className="counter" style={{ marginTop: 8, width: "fit-content" }}>
                      <input type="number" min="5" max="600" value={clipLen}
                        onChange={(e) => setClipLen(Math.max(5, Math.min(600, +e.target.value || 5)))} />
                      <span style={{ padding: "0 10px", opacity: 0.7 }}>sec</span>
                    </div>
                  )}
                  {clipLen == null && (
                    <div className="fieldhint" style={{ marginTop: 7 }}>
                      Chooses each highlight's strongest natural ending, usually 25–55 seconds.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* CUSTOM TIMESTAMPS BUILDER */}
          {clipMode === "custom" && (
            <div className="custom-clips-builder">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
                <span className="fieldlabel" style={{ margin: 0, fontWeight: 700 }}>Custom Clip Ranges</span>
                <span style={{ fontSize: "11px", color: "var(--accent-hi)", fontWeight: 600 }}>
                  {customClips.length} {customClips.length === 1 ? "clip" : "clips"} defined
                </span>
              </div>
              <p className="custom-clips-help">
                Set exact start and end timestamps. Use <strong>📍 Current</strong> to grab the preview position, and <strong>▶ Preview</strong> to test the section.
              </p>

              {customClips.map((c, idx) => {
                const dur = c.end - c.start;
                const isInvalid = dur <= 0;
                return (
                  <div className="custom-clip-card" key={c.id}>
                    <div className="custom-clip-top">
                      <span className="custom-clip-badge">Clip {idx + 1}</span>
                      <input
                        type="text"
                        className="custom-clip-title-input"
                        placeholder={`Clip ${idx + 1} title (optional)`}
                        value={c.title || ""}
                        onChange={(e) => updateClip(c.id, { title: e.target.value })}
                        onFocus={() => setActiveClipId(c.id)}
                      />
                      {customClips.length > 1 && (
                        <button
                          type="button"
                          className="custom-clip-del-btn"
                          onClick={() => removeClip(c.id)}
                          title="Remove clip"
                        >
                          <Icons.trash />
                        </button>
                      )}
                    </div>

                    <div className="custom-clip-header-row">
                      <label className="custom-clip-header-label">
                        <Icons.type /> Header:
                      </label>
                      <textarea
                        rows={2}
                        style={{ resize: "vertical", minHeight: 44, lineHeight: 1.3, fontFamily: "inherit" }}
                        className="custom-clip-header-input"
                        placeholder={`(Enter = 2nd line) Caption header above Clip ${idx + 1} (e.g. "Wait till the end 😱")`}
                        value={c.header || ""}
                        onChange={(e) => updateClip(c.id, { header: e.target.value })}
                        onFocus={() => setActiveClipId(c.id)}
                        maxLength={120}
                      />
                    </div>

                    <details className="ts-box ts-clip">
                      <summary className="ts-sum">
                        <span>🎨 Header style</span>
                        <span className="ts-badge">{(c.hFont || c.hColor || c.hOutline || c.hSize != null) ? "Custom" : "Default"}</span>
                      </summary>
                      <div className="ts-grid">
                        <select value={c.hFont || ""} onChange={(e) => updateClip(c.id, { hFont: e.target.value })} title="Header font">
                          <option value="">Font: default</option>
                          {titleFonts.map((f) => <option key={f.file} value={f.file}>{f.family}</option>)}
                        </select>
                        <label className="swatch">Text<input type="color" value={c.hColor || barTextColor} onChange={(e) => updateClip(c.id, { hColor: e.target.value })} /></label>
                        <label className="swatch">Outline<input type="color" value={c.hOutline || barTextOutline} onChange={(e) => updateClip(c.id, { hOutline: e.target.value })} /></label>
                        <div className="ts-sz">
                          <span>Size {Math.round(c.hSize ?? barTextSize)}%</span>
                          <input type="range" min="60" max="160" value={c.hSize ?? barTextSize} onChange={(e) => updateClip(c.id, { hSize: parseFloat(e.target.value) })} />
                        </div>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => updateClip(c.id, { hFont: "", hColor: "", hOutline: "", hSize: null })}>Reset</button>
                      </div>
                    </details>

                    <div className="custom-clip-range-row">
                      <div className="custom-ts-field">
                        <label className="custom-ts-label">Start</label>
                        <div className="custom-ts-input-group">
                          <input
                            type="text"
                            className="custom-ts-input"
                            placeholder="0:00"
                            value={c.startInput !== undefined ? c.startInput : fmtTime(c.start)}
                            onChange={(e) => updateClipInput(c.id, "startInput", e.target.value)}
                            onBlur={() => commitClipTime(c.id, "start")}
                          />
                          <button
                            type="button"
                            className="btn-pin-current"
                            onClick={() => setClipToCurrent(c.id, "start")}
                            title="Set Start to current preview time"
                          >
                            <Icons.pin /> Current
                          </button>
                        </div>
                      </div>

                      <div className="custom-ts-field">
                        <label className="custom-ts-label">End</label>
                        <div className="custom-ts-input-group">
                          <input
                            type="text"
                            className="custom-ts-input"
                            placeholder="0:30"
                            value={c.endInput !== undefined ? c.endInput : fmtTime(c.end)}
                            onChange={(e) => updateClipInput(c.id, "endInput", e.target.value)}
                            onBlur={() => commitClipTime(c.id, "end")}
                          />
                          <button
                            type="button"
                            className="btn-pin-current"
                            onClick={() => setClipToCurrent(c.id, "end")}
                            title="Set End to current preview time"
                          >
                            <Icons.pin /> Current
                          </button>
                        </div>
                      </div>
                    </div>

                    <div style={{ marginTop: 10, padding: "10px 12px", border: "1px dashed rgba(124,77,255,0.45)", borderRadius: 10, background: "rgba(124,77,255,0.06)" }}>
                                          <div style={{ marginTop: 10, padding: "10px 12px", border: "1px dashed rgba(56,189,248,0.45)", borderRadius: 10, background: "rgba(56,189,248,0.06)" }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                        <span style={{ fontWeight: 700, fontSize: 13 }}>🔊 Clip volume (this clip's own audio)</span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={c.clipMute ? { background: "rgba(239,68,68,0.18)", border: "1px solid rgba(239,68,68,0.45)" } : {}}
                          onClick={() => updateClip(c.id, { clipMute: !c.clipMute })}
                        >
                          {c.clipMute ? "🔇 Muted" : "🔊 Mute"}
                        </button>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8 }}>
                        <label style={{ fontSize: 12, minWidth: 90 }}>Volume {c.clipMute ? 0 : Math.round(c.clipVolume ?? 100)}%</label>
                        <input
                          type="range" min="0" max="100"
                          disabled={!!c.clipMute}
                          value={c.clipVolume ?? 100}
                          onChange={(e) => updateClip(c.id, { clipVolume: parseFloat(e.target.value) })}
                          style={{ flex: 1, opacity: c.clipMute ? 0.4 : 1 }}
                        />
                      </div>
                    </div>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                        <span style={{ fontWeight: 700, fontSize: 13 }}>{"\u{1F3B5}"} Background music (this clip)</span>
                        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                          <select
                            value={c.music?.file || ""}
                            onChange={(e) => {
                              const f = e.target.value;
                              if (!f) removeClipMusic(c.id);
                              else setClipMusic(c.id, { file: f, name: (tracks.find((t) => t.file === f) || {}).name || f });
                            }}
                            style={{ maxWidth: 200 }}
                          >
                            <option value="">No music</option>
                            {tracks.map((t) => <option key={t.file} value={t.file}>{t.name}</option>)}
                          </select>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            disabled={musicBusy === c.id || !onMusicUpload}
                            onClick={() => { musicTargetRef.current = c.id; musicFileRef.current?.click(); }}
                          >
                            {musicBusy === c.id ? "Uploading..." : "\u2B06 Upload BGM"}
                          </button>
                          {c.music && (
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeClipMusic(c.id)}>Remove</button>
                          )}
                        </div>
                      </div>

                      {c.music && c.music.file && (
                        <>
                          <ClipMusicRange
                            key={c.music.file}
                            src={`/music/${encodeURIComponent(c.music.file)}`}
                            start={c.music.start || 0}
                            end={c.music.end}
                            onChange={(r) => patchClipMusic(c.id, r)}
                            onDuration={(d) => initMusicEnd(c.id, d)}
                          />
                          <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8 }}>
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => listenMusic(c.id)}>
                              {listening === c.id ? "\u23F9 Stop" : "\u25B6 Listen"}
                            </button>
                            <label style={{ fontSize: 12, minWidth: 90 }}>Volume {Math.round(c.music.volume ?? 60)}%</label>
                            <input
                              type="range" min="0" max="100"
                              value={c.music.volume ?? 60}
                              onChange={(e) => patchClipMusic(c.id, { volume: parseFloat(e.target.value) })}
                              style={{ flex: 1 }}
                            />
                          </div>
                          {c.music.end != null && !isInvalid && (
                            <div style={{ fontSize: 11.5, opacity: 0.8, marginTop: 6 }}>
                              {(c.music.end - (c.music.start || 0)) < dur - 0.05
                                ? `\u{1F501} Music part (${(c.music.end - (c.music.start || 0)).toFixed(1)}s) will repeat to fill the ${dur.toFixed(1)}s clip.`
                                : `\u2702\uFE0F Music part is longer than the clip, so it will be trimmed to ${dur.toFixed(1)}s.`}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                    <div className="custom-clip-footer">
                      <div className="custom-clip-duration">
                        {isInvalid ? (
                          <span className="custom-clip-dur-err">⚠️ End must be greater than Start</span>
                        ) : (
                          <span>Duration: <strong>{dur.toFixed(1)}s</strong> ({fmtTime(c.start)} → {fmtTime(c.end)})</span>
                        )}
                      </div>
                      <button
                        type="button"
                        className="btn-preview-range"
                        disabled={isInvalid}
                        onClick={() => {
                          setActiveClipId(c.id);
                          previewRange(c.start, c.end, c.id);
                        }}
                        title="Play this section in preview"
                      >
                        <Icons.play /> Preview Range
                      </button>
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                className="btn-add-clip"
                onClick={addClip}
              >
                <Icons.create /> Add Another Clip
              </button>
            </div>
          )}
        </div>

        <div className="w3-right">
          <PhonePreview
            cfg={studio.cfg}
            cinematic={studio.cinematic}
            language={language}
            media={media}
            preparing={!media && sourceReady}
            aspect={aspect}
            fit={fit}
            squareCorners={squareCorners}
            barText={previewTitleText}
            barTextColor={(clipMode === "custom" && activeCustomClip && activeCustomClip.hColor) ? activeCustomClip.hColor : barTextColor}
            barTextAnim={barTextAnim}
            signature={signature}
            setSig={setSig}
            videoRef={videoRef}
            imageWatermark={imageWatermark}
            setImageWatermark={setImageWatermark}
            overrides={studio.overrides}
            setOverride={studio.setOverride}
            captionsEnabled={captionsEnabled}
            splitScreen={splitScreen}
            splitDivider={splitDivider}
            splitBroll={splitBroll}
            customBrollPreviewUrl={customBrollPreviewUrl}
            onTimeUpdate={onTimeUpdate}
            onLoadedMetadata={onLoadedMetadata}
            onDurationChange={onDurationChange}
            onPlay={onPlay}
            onPause={onPause}
            onEnded={onEnded}
            isMuted={isMuted}
          />

          {/* Interactive Scrubbing Bar below Phone Preview */}
          {media?.kind === "video" && (
            <div className="video-scrubber-card">
              <div className="scrubber-row">
                <button
                  type="button"
                  className="btn-scrub-play"
                  onClick={() => {
                    if (togglePlay) togglePlay();
                    else if (videoRef?.current) {
                      if (videoRef.current.paused) videoRef.current.play().catch(() => {});
                      else videoRef.current.pause();
                    }
                  }}
                  title={isPlaying ? "Pause preview" : "Play preview"}
                >
                  {isPlaying ? <Icons.pause /> : <Icons.play />}
                </button>
                <input
                  type="range"
                  className="scrubber-slider"
                  min="0"
                  max={effectiveDuration > 0 ? effectiveDuration : 100}
                  step="0.05"
                  value={Math.min(curTime || 0, effectiveDuration || 100)}
                  onChange={(e) => seekTo && seekTo(parseFloat(e.target.value))}
                />
                <span className="scrubber-ts">
                  {fmtTime(curTime)} / {fmtTime(effectiveDuration)}
                </span>
                <button
                  type="button"
                  className="btn-scrub-mute"
                  onClick={() => {
                    if (toggleMute) toggleMute();
                    else if (videoRef?.current) videoRef.current.muted = !videoRef.current.muted;
                  }}
                  title={isMuted ? "Unmute preview" : "Mute preview"}
                >
                  {isMuted ? <Icons.mute /> : <Icons.volume />}
                </button>
              </div>
            </div>
          )}

          <div className={"prep prep-" + (prepView.phase || "idle")}>
            <div className="prep-row" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
              <span className="prep-msg" style={{ display: "inline-flex", alignItems: "center", gap: 6, flex: 1, minWidth: 200 }}>
                {["downloading", "transcribing", "downloaded", "idle"].includes(prepView.phase) && <span className="spinner" />}
                {prepView.phase === "ready" && <span className="prep-ok">✓</span>}
                {prepView.phase === "error" && <span className="prep-ok" style={{ color: "var(--danger)" }}>!</span>}
                {prepView.message || "Preparing video…"}
              </span>
              {prepView.pct != null && <span className="prep-pct">{prepView.pct}%</span>}
              {prepView.phase === "error" && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={onBack}
                  style={{
                    fontSize: "12px",
                    padding: "3px 10px",
                    borderRadius: "6px",
                    background: "rgba(239, 68, 68, 0.15)",
                    border: "1px solid rgba(239, 68, 68, 0.35)",
                    color: "var(--text)",
                    cursor: "pointer",
                  }}
                >
                  ← Change Link
                </button>
              )}
            </div>
            <div className="track"><div className={"fill" + (prepView.pct == null ? " indeterminate" : "")} style={prepView.pct == null ? {} : { width: prepView.pct + "%" }} /></div>
          </div>
        </div>
      </div>

      <div className="wizard-nav">
        <button className="btn btn-ghost" onClick={onBack}>← Back</button>
        <button className="btn btn-primary" disabled={!nextEnabled || !customValid} onClick={onNext}>Next →</button>
      </div>
    </div>
  );
}
