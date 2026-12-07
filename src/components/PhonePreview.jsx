import { useEffect, useRef, useState } from "react";
import { captionLineStyle, captionSample, CINE_GRADE_CSS } from "../caption.js";

// Clip region inside the 19.5:9 iPhone screen (matches the burned canvas), as
// % of the SCREEN. 9:16 fills the width with thin bands; 16:9 is a centre strip;
// square is a centred 1:1 card.
// Same smoothstep easing as app/effects.py's _gradient_bands (the burned-in
// render), so the CSS preview traces the same soft falloff shape instead of a
// flat linear ramp that can read as a harder-edged band.
function smoothstep(f) { return f * f * (3 - 2 * f); }
function scrimGradient(strengthPct, side) {
  const m = Math.max(0, Math.min(1, (strengthPct || 0) / 100));
  const stops = [0, 0.25, 0.5, 0.75, 1].map((f) => {
    const eased = side === "top" ? 1 - smoothstep(f) : smoothstep(f);
    return `rgba(0,0,0,${(m * eased).toFixed(3)}) ${f * 100}%`;
  });
  return `linear-gradient(to bottom, ${stops.join(", ")})`;
}

function regions(aspect, fit, splitScreen, squareCorners = "round") {
  const radius = squareCorners === "square" ? "0px" : "14px";
  if (splitScreen) return { box: { left: 0, right: 0, top: "8.97%", height: "82.05%", borderRadius: "0px" }, top: 8.97, height: 82.05 };
  if (fit === "square") return { box: { left: "2.78%", top: "28.2%", width: "94.4%", height: "43.6%", borderRadius: radius }, top: 28.2, height: 43.6 };
  if (aspect === "4:5") return { box: { left: "3.5%", right: "3.5%", top: "16.8%", height: "66.4%", borderRadius: radius }, top: 16.8, height: 66.4 };
  if (aspect === "16:9") return { box: { left: 0, right: 0, top: "37%", height: "26%", borderRadius: radius }, top: 37, height: 26 };
  return { box: { left: 0, right: 0, top: "8.97%", height: "82.05%", borderRadius: radius }, top: 8.97, height: 82.05 };
}

function CaptionLine({ cfg, language, fontPx, scale }) {
  const samp = captionSample(language);
  const anim = cfg.karaoke ? "karaoke" : (cfg.animation || "none");
  const [i, setI] = useState(0);
  useEffect(() => {
    if (anim === "none") { setI(0); return; }
    const n = samp.words.length;
    const t = setInterval(() => setI((x) => (x + 1) % n), anim === "one_word" ? 620 : 520);
    return () => clearInterval(t);
  }, [anim, samp.words.length]);

  const base = cfg.primary_color || "#fff";
  const hi = cfg.highlight_color || "#FFD400";
  const style = captionLineStyle(cfg, { fontPx, scale });
  return (
    <span className="cap-line" style={style}>
      {samp.words.map((w, k) => {
        let color, opacity = 1, transform = "none", display = "inline";
        if (anim === "highlight") color = k === i ? hi : base;
        else if (anim === "karaoke") color = k <= i ? hi : base;
        else if (anim === "word_reveal") { opacity = k <= i ? 1 : 0; transform = k <= i ? "scale(1)" : "scale(.7)"; }
        else if (anim === "one_word") display = k === i ? "inline" : "none";
        else if (cfg.animation === "highlight" && k === samp.hl) color = hi;
        return <span key={k} style={{ color, opacity, transform, display, transition: "color .18s, opacity .25s, transform .25s" }}>{w} </span>;
      })}
    </span>
  );
}

export default function PhonePreview({
  cfg, cinematic, language, media, preparing, aspect, fit, squareCorners = "round", barText,
  barTextColor, barTextAnim, signature, setSig, setOverride, videoRef,
  captionsEnabled = true, splitScreen = false, splitDivider = "blue", splitBroll = "subway_surfers",
  customBrollPreviewUrl = null,
  progressBar = false, progressBarColor = "#FACC15", progressBarPosition = "top", progressBarHeight = 10,
  imageWatermark = null, setImageWatermark = null,
  onTimeUpdate, onLoadedMetadata, onDurationChange, onPlay, onPause, onEnded, isMuted = true,
}) {
  const screenRef = useRef(null);
  const brollRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [wmDragging, setWmDragging] = useState(false);
  const [screenW, setScreenW] = useState(224);
  const reg = regions(aspect, fit, splitScreen, squareCorners);

  const handleSpeakerPlay = (e) => {
    if (brollRef.current && brollRef.current.paused) {
      brollRef.current.play().catch(() => {});
    }
    if (onPlay) onPlay(e);
  };

  const handleSpeakerPause = (e) => {
    if (brollRef.current && !brollRef.current.paused) {
      brollRef.current.pause();
    }
    if (onPause) onPause(e);
  };

  // Measure the screen width so the signature's px size scales like the render.
  useEffect(() => {
    const el = screenRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setScreenW(el.clientWidth));
    ro.observe(el); setScreenW(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  function sigDown(e) {
    if (!setSig) return;
    e.preventDefault(); e.stopPropagation();
    const r = screenRef.current.getBoundingClientRect();
    const p = e.touches ? e.touches[0] : e;
    const startMouseX = ((p.clientX - r.left) / r.width) * 100;
    const startMouseY = ((p.clientY - r.top) / r.height) * 100;
    const startSigX = signature.pos_x != null ? signature.pos_x : 50;
    const startSigY = signature.pos_y != null ? signature.pos_y : 92;

    const move = (ev) => {
      const curP = ev.touches ? ev.touches[0] : ev;
      const curX = ((curP.clientX - r.left) / r.width) * 100;
      const curY = ((curP.clientY - r.top) / r.height) * 100;
      let px = Math.max(4, Math.min(96, startSigX + (curX - startMouseX)));
      let py = Math.max(4, Math.min(96, startSigY + (curY - startMouseY)));
      if (Math.abs(px - 50) < 1.5) px = 50;
      setSig("pos_x", Math.round(px));
      setSig("pos_y", Math.round(py));
    };
    const up = () => {
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
      document.removeEventListener("touchmove", move);
      document.removeEventListener("touchend", up);
    };
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
    document.addEventListener("touchmove", move, { passive: false });
    document.addEventListener("touchend", up);
  }

  // The 1080x1920 canvas within the phone screen (8.97% top, 82.05% height)
  const cTop = 8.97;
  const cHeight = 82.05;

  function wmDown(e) {
    if (!setImageWatermark || !imageWatermark) return;
    e.preventDefault(); e.stopPropagation();
    setWmDragging(true);

    const r = screenRef.current.getBoundingClientRect();
    const p = e.touches ? e.touches[0] : e;
    const startMouseX = ((p.clientX - r.left) / r.width) * 100;
    const startMouseY = (((p.clientY - r.top) / r.height) * 100 - cTop) / cHeight * 100;
    const startWmX = imageWatermark.pos_x != null ? imageWatermark.pos_x : 85;
    const startWmY = imageWatermark.pos_y != null ? imageWatermark.pos_y : 15;

    const move = (ev) => {
      const curP = ev.touches ? ev.touches[0] : ev;
      const curMouseX = ((curP.clientX - r.left) / r.width) * 100;
      const curMouseY = (((curP.clientY - r.top) / r.height) * 100 - cTop) / cHeight * 100;

      let newX = startWmX + (curMouseX - startMouseX);
      let newY = startWmY + (curMouseY - startMouseY);

      // Safe bounds across the entire visible preview canvas (2% to 98% for free movement)
      newX = Math.max(2, Math.min(98, newX));
      newY = Math.max(2, Math.min(98, newY));

      // Subtle, gentle snap to center X & Y
      if (Math.abs(newX - 50) < 1.5) newX = 50;
      if (Math.abs(newY - 50) < 1.5) newY = 50;

      setImageWatermark("pos_x", Math.round(newX * 10) / 10);
      setImageWatermark("pos_y", Math.round(newY * 10) / 10);
    };
    const up = () => {
      setWmDragging(false);
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
      document.removeEventListener("touchmove", move);
      document.removeEventListener("touchend", up);
    };
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
    document.addEventListener("touchmove", move, { passive: false });
    document.addEventListener("touchend", up);
  }

  // Cinematic state and letterbox bar height (% of clip height)
  const c = cinematic || {};
  const barH = c.letterbox ? (5 + ((c.letterbox_size != null ? c.letterbox_size : 50) / 100) * 9) : 0;

  // Caption point (x%, y%) within the canvas
  const free = cfg.pos_x != null && cfg.pos_y != null;
  const hasTitle = !splitScreen && !!(barText && barText.trim());
  const isSquare = fit === "square";
  const defTopY = isSquare
    ? 0.16
    : (hasTitle ? (c.letterbox ? Math.max(0.22, (barH / 100) + 0.12) : 0.22) : (c.letterbox ? Math.max(0.12, (barH / 100) + 0.04) : 0.12));
  const defBotY = isSquare
    ? 0.81
    : (c.letterbox ? Math.min(0.82, 1.0 - (barH / 100) - 0.04) : 0.82);
  const defSplitY = (cfg.position === "top")
    ? (c.letterbox ? Math.max(0.15, (barH / 100) + 0.04) : 0.15)
    : ((cfg.position === "center") ? 0.65 : (c.letterbox ? Math.min(0.80, 1.0 - (barH / 100) - 0.04) : 0.80));
  const rawYFrac = free
    ? cfg.pos_y / 100
    : splitScreen
    ? defSplitY
    : ({ top: defTopY, center: 0.5, bottom: defBotY }[cfg.position || "bottom"]);
  const yFrac = (splitScreen && rawYFrac >= 0.44 && rawYFrac <= 0.56) ? 0.65 : rawYFrac;
  const x = free ? cfg.pos_x : 50;
  const y = cTop + yFrac * cHeight;

  function onDown(e) {
    e.preventDefault();
    e.stopPropagation();
    setDragging(true);

    const r = screenRef.current.getBoundingClientRect();
    const p = e.touches ? e.touches[0] : e;
    const startMouseX = ((p.clientX - r.left) / r.width) * 100;
    const startMouseY = (((p.clientY - r.top) / r.height) * 100 - cTop) / cHeight * 100;

    // Record initial caption position in % of canvas
    const startPosX = x;
    const startPosY = free
      ? cfg.pos_y
      : splitScreen
      ? defSplitY * 100
      : ({ top: defTopY * 100, center: 50, bottom: defBotY * 100 }[cfg.position || "bottom"]);

    const move = (ev) => {
      const curP = ev.touches ? ev.touches[0] : ev;
      const curMouseX = ((curP.clientX - r.left) / r.width) * 100;
      const curMouseY = (((curP.clientY - r.top) / r.height) * 100 - cTop) / cHeight * 100;

      let newX = startPosX + (curMouseX - startMouseX);
      let newY = startPosY + (curMouseY - startMouseY);

      // Safe bounds within visible canvas (5% to 95%)
      newX = Math.max(6, Math.min(94, newX));
      newY = Math.max(4, Math.min(96, newY));

      // Gentle, subtle snap to center X (only within 1.5% threshold)
      if (Math.abs(newX - 50) < 1.5) newX = 50;

      // Gentle, subtle snap to center Y (only within 1.5% threshold)
      if (Math.abs(newY - 50) < 1.5) newY = 50;

      // Atomic single-render update for silky smooth 60fps dragging
      setOverride({
        pos_x: Math.round(newX * 10) / 10,
        pos_y: Math.round(newY * 10) / 10,
      });
    };

    const up = () => {
      setDragging(false);
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
      document.removeEventListener("touchmove", move);
      document.removeEventListener("touchend", up);
    };

    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
    document.addEventListener("touchmove", move, { passive: false });
    document.addEventListener("touchend", up);
  }

  const mediaFilter = (() => {
    let f = CINE_GRADE_CSS[c.color_grade] || "";
    if (c.glow) { const g = 1 + (c.glow_strength || 0) / 100 * 0.12; f += ` brightness(${g.toFixed(3)}) contrast(1.03)`; }
    return f.trim();
  })();
  const aspectScale = (aspect === "16:9" && fit !== "square") ? (1080 / 1920) : (aspect === "4:5" && fit !== "square") ? (1350 / 1920) : 1.0;
  const previewScale = (screenW || 240) / 1080;
  const fontPx = Math.max(10, Math.round((cfg.font_size || 90) * (cfg.font_scale || 1) * aspectScale * previewScale));
  const lineScale = previewScale * aspectScale * (cfg.font_scale || 1);

  return (
    <div className="phone">
      <div ref={screenRef} className={"phone-screen" + (!media ? " empty" : "")}>
        <div className="island" />
        <div className="preview-pill"><span className="dot" />Preview</div>

        {/* A link's embed fills the whole screen (just to confirm the source);
            once downloaded it becomes a real <video> in the clip region below. */}
        {media?.kind === "embed" && (
          <iframe className="embed-fill" src={media.src} allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
        )}

        {splitScreen ? (
          <div className="media-box split-media-box" style={{ ...reg.box, filter: mediaFilter, display: "flex", flexDirection: "column" }}>
            {/* Top: Speaker (AI Centered) */}
            <div className="split-half split-top" style={{ flex: 1, position: "relative", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
              {media?.kind === "video" && (
                <video
                  ref={videoRef}
                  src={media.src}
                  muted={isMuted}
                  loop
                  autoPlay
                  playsInline
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  onTimeUpdate={onTimeUpdate}
                  onLoadedMetadata={onLoadedMetadata}
                  onDurationChange={onDurationChange}
                  onPlay={handleSpeakerPlay}
                  onPause={handleSpeakerPause}
                  onEnded={onEnded}
                />
              )}
              {(!media || media.kind === "unknown") && (
                <div className="media-ph" style={{ fontSize: "11px" }}>
                  {preparing ? <><span className="spinner" /> Preparing…</> : "Speaker Video"}
                </div>
              )}
              <div className="split-badge split-badge-top">👤 Speaker (AI Centered)</div>
            </div>

            {/* Split Divider Line */}
            <div className={`split-divider-line split-divider-${splitDivider || "blue"}`} />

            {/* Bottom: Dynamic B-Roll Loop (Subway Surfers, Oddly Satisfying, or Custom) */}
            <div className="split-half split-bottom" style={{ flex: 1, position: "relative", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", background: "#050b14" }}>
              {splitBroll === "custom" && !customBrollPreviewUrl ? (
                <div style={{ textAlign: "center", padding: "16px 12px", color: "var(--text-dim)", fontSize: "11px" }}>
                  <div style={{ fontSize: "22px", marginBottom: "4px" }}>🎮</div>
                  Custom B-Roll placeholder<br />Upload video in Settings!
                </div>
              ) : (
                <video
                  ref={brollRef}
                  key={splitBroll === "custom" ? customBrollPreviewUrl : splitBroll}
                  src={splitBroll === "custom" ? customBrollPreviewUrl : `/broll/${splitBroll === "satisfying" ? "satisfying.mp4" : "subway_surfers.mp4"}`}
                  muted
                  loop
                  autoPlay
                  playsInline
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              )}
              <div className="split-badge split-badge-bot">
                {splitBroll === "custom"
                  ? "🎮 Custom Gameplay"
                  : splitBroll === "satisfying"
                  ? "✨ Oddly Satisfying"
                  : "🏄 Subway Surfers"}
              </div>
            </div>

            {c.bottom_gradient && <div className="ov" style={{ left: 0, right: 0, bottom: 0, height: (c.bottom_gradient_height || 25) + "%", background: scrimGradient(c.bottom_gradient_strength, "bottom") }} />}
            {c.top_gradient && <div className="ov" style={{ left: 0, right: 0, top: 0, height: (c.top_gradient_height || 20) + "%", background: scrimGradient(c.top_gradient_strength, "top") }} />}
            {c.vignette && <div className="ov" style={{ inset: 0, background: `radial-gradient(ellipse 75% 75% at 50% 50%, rgba(0,0,0,0) 45%, rgba(0,0,0,${((c.vignette_strength || 0) / 100 * 0.9).toFixed(3)}) 115%)` }} />}
            {c.letterbox && <>
              <div className="ov" style={{ left: 0, right: 0, top: 0, height: barH + "%", background: "#000", zIndex: 10 }} />
              <div className="ov" style={{ left: 0, right: 0, bottom: 0, height: barH + "%", background: "#000", zIndex: 10 }} />
            </>}
          </div>
        ) : (
          <div className="media-box" style={{ ...reg.box, filter: mediaFilter }}>
            {media?.kind === "video" && (
              <video
                ref={videoRef}
                src={media.src}
                muted={isMuted}
                loop
                autoPlay
                playsInline
                onTimeUpdate={onTimeUpdate}
                onLoadedMetadata={onLoadedMetadata}
                onDurationChange={onDurationChange}
                onPlay={onPlay}
                onPause={onPause}
                onEnded={onEnded}
              />
            )}
            {(!media || media.kind === "unknown") && (
              <div className="media-ph">
                {preparing
                  ? <><span className="spinner" /> Preparing preview…</>
                  : media?.kind === "unknown"
                    ? "Can't embed this link — it'll still render"
                    : "Add a video to preview"}
              </div>
            )}
            {/* Cinematic overlay (inside the clip region, under captions) */}
            {c.bottom_gradient && <div className="ov" style={{ left: 0, right: 0, bottom: 0, height: (c.bottom_gradient_height || 25) + "%", background: scrimGradient(c.bottom_gradient_strength, "bottom") }} />}
            {c.top_gradient && <div className="ov" style={{ left: 0, right: 0, top: 0, height: (c.top_gradient_height || 20) + "%", background: scrimGradient(c.top_gradient_strength, "top") }} />}
            {c.vignette && <div className="ov" style={{ inset: 0, background: `radial-gradient(ellipse 75% 75% at 50% 50%, rgba(0,0,0,0) 45%, rgba(0,0,0,${((c.vignette_strength || 0) / 100 * 0.9).toFixed(3)}) 115%)` }} />}
            {c.letterbox && <>
              <div className="ov" style={{ left: 0, right: 0, top: 0, height: barH + "%", background: "#000", zIndex: 10 }} />
              <div className="ov" style={{ left: 0, right: 0, bottom: 0, height: barH + "%", background: "#000", zIndex: 10 }} />
            </>}
          </div>
        )}

        {!splitScreen && barText && (
          <div
            key={barText + barTextAnim}
            className={"frame-title" + (barTextAnim === "fade" ? " ft-fade" : barTextAnim === "slide" ? " ft-slide" : "")}
            style={{
              top: fit === "square" ? "22%" : aspect === "16:9" ? "30.5%" : aspect === "4:5" ? "11%" : (c.letterbox ? Math.max(11.5, barH + 2) + "%" : "11.5%"),
              whiteSpace: "pre-line",
              color: barTextColor || "#fff",
            }}
          >
            {barText}
          </div>
        )}

        {captionsEnabled !== false && (
          <div className={"cap-preview" + (dragging ? " dragging" : "")}
            style={{ left: x + "%", top: y + "%", transform: "translate(-50%, -50%)", right: "auto", bottom: "auto", maxWidth: "92%" }}>
            <span className="cap-line-wrap" onMouseDown={onDown} onTouchStart={onDown}>
              <CaptionLine cfg={cfg} language={language} fontPx={fontPx} scale={lineScale} />
            </span>
          </div>
        )}

        {signature?.enabled && (signature.text || "").trim() && (
          <div className="sig-preview" onMouseDown={sigDown}
            style={{
              left: (signature.pos_x != null ? signature.pos_x : 50) + "%",
              top: (signature.pos_y != null ? signature.pos_y : 92) + "%",
              transform: `translate(${-(signature.pos_x != null ? signature.pos_x : 50)}%, ${-(signature.pos_y != null ? signature.pos_y : 92)}%)`,
              color: signature.color || "#fff",
              opacity: (signature.opacity != null ? signature.opacity : 75) / 100,
              fontSize: Math.max(7, (signature.size != null ? signature.size : 34) * screenW / 1080) + "px",
            }}>
            {signature.text}
          </div>
        )}

        {/* Personal preference image watermark (strictly 1:1 square ratio, free movement anywhere on preview window) */}
        {isSquare && imageWatermark?.enabled && imageWatermark?.url && (
          <div
            className={"wm-preview" + (wmDragging ? " dragging" : "")}
            onMouseDown={wmDown}
            onTouchStart={wmDown}
            style={{
              position: "absolute",
              left: (imageWatermark.pos_x != null ? imageWatermark.pos_x : 85) + "%",
              top: (cTop + ((imageWatermark.pos_y != null ? imageWatermark.pos_y : 15) / 100) * cHeight) + "%",
              width: (imageWatermark.scale != null ? imageWatermark.scale : 18) + "%",
              transform: `translate(-${imageWatermark.pos_x != null ? imageWatermark.pos_x : 85}%, -${imageWatermark.pos_y != null ? imageWatermark.pos_y : 15}%)`,
              opacity: (imageWatermark.opacity != null ? imageWatermark.opacity : 85) / 100,
              zIndex: 35,
            }}
            title="Drag to place anywhere in the preview window"
          >
            <img
              src={imageWatermark.url}
              alt="Watermark"
              style={{
                width: "100%",
                height: "auto",
                display: "block",
                pointerEvents: "none",
                filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.65))",
              }}
            />
            <div className="wm-drag-border" />
          </div>
        )}

        {/* Retention Progress Bar (CapCut style) */}
        {progressBar && (
          <div
            className="progress-bar-preview"
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: progressBarPosition === "bottom" ? "auto" : 0,
              bottom: progressBarPosition === "bottom" ? 0 : "auto",
              height: Math.max(3, Math.round((progressBarHeight || 10) * screenW / 1080 * 2.8)) + "px",
              background: "rgba(0,0,0,0.5)",
              zIndex: 40,
              overflow: "hidden",
            }}
          >
            <div
              className="progress-bar-fill-anim"
              style={{
                height: "100%",
                background: progressBarColor || "#FACC15",
                boxShadow: `0 0 8px ${progressBarColor || "#FACC15"}aa`,
                borderRadius: "0 2px 2px 0",
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
