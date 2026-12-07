import { useRef, useState } from "react";
import { api } from "../api.js";
import { Icons } from "./Icons.jsx";

const WM_POS_PRESETS = [
  { label: "Top Left", x: 6, y: 6 },
  { label: "Top Center", x: 50, y: 6 },
  { label: "Top Right", x: 94, y: 6 },
  { label: "Mid Left", x: 6, y: 50 },
  { label: "Center", x: 50, y: 50 },
  { label: "Mid Right", x: 94, y: 50 },
  { label: "Bottom Left", x: 6, y: 94 },
  { label: "Bottom Center", x: 50, y: 94 },
  { label: "Bottom Right", x: 94, y: 94 },
];

function WmSlider({ label, unit, min, max, value, onChange }) {
  const clamp = (v) => Math.max(min, Math.min(max, v));
  return (
    <div className="ctl" style={{ margin: "4px 0" }}>
      <label>
        {label}
        <span className="val">
          <input
            type="number"
            className="val-num"
            min={min}
            max={max}
            value={Math.round(value)}
            onChange={(e) => onChange(e.target.value === "" ? value : clamp(parseFloat(e.target.value) || 0))}
          />
          {unit}
        </span>
      </label>
      <input
        type="range"
        className="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </div>
  );
}

export default function ImageWatermarkPane({ wm, setWm, isSquare, onSwitchToSquare }) {
  const fileInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  if (!isSquare) {
    return (
      <div className="card" style={{ padding: 16, marginTop: 14, background: "var(--surface-2)", border: "1px solid var(--line)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: "16px" }}>🖼️</span>
            <span style={{ fontWeight: 600, fontSize: "13px" }}>Personal Image Watermark</span>
          </div>
          <span style={{
            fontSize: "11px",
            padding: "2px 8px",
            borderRadius: "6px",
            background: "rgba(156, 163, 175, 0.15)",
            color: "var(--muted)",
            fontWeight: 500,
          }}>
            🔒 1:1 Square Only
          </span>
        </div>
        <p style={{ fontSize: "12px", color: "var(--muted)", margin: "6px 0 12px", lineHeight: 1.4 }}>
          Image watermark overlay is exclusively tailored for 1:1 Square video clips. Switch your aspect ratio to 1:1 Square to position and resize your personal watermark on the preview window.
        </p>
        {onSwitchToSquare && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onSwitchToSquare}
            style={{ fontSize: "12px", padding: "6px 12px", width: "100%", justifyContent: "center" }}
          >
            📐 Switch to 1:1 Square Ratio
          </button>
        )}
      </div>
    );
  }

  const enabled = !!wm?.enabled;
  const px = wm?.pos_x != null ? wm.pos_x : 85;
  const py = wm?.pos_y != null ? wm.pos_y : 15;
  const scale = wm?.scale != null ? wm.scale : 18;
  const opacity = wm?.opacity != null ? wm.opacity : 85;

  // Find nearest preset in 3x3 grid
  const activePresetIdx = WM_POS_PRESETS.reduce((best, p, i) => {
    const dist = Math.hypot(p.x - px, p.y - py);
    return dist < best.dist ? { idx: i, dist } : best;
  }, { idx: 2, dist: 1e9 }).idx;

  const handleFile = async (file) => {
    if (!file) return;
    const name = file.name.toLowerCase();
    if (!name.endsWith(".png") && !name.endsWith(".jpg") && !name.endsWith(".jpeg")) {
      setUploadError("Please select a PNG, JPG, or JPEG image.");
      return;
    }
    setUploadError("");
    setUploading(true);

    // Instant local blob preview
    const localUrl = URL.createObjectURL(file);
    setWm("url", localUrl);
    setWm("filename", file.name);
    setWm("enabled", true);

    try {
      const res = await api.uploadWatermark(file);
      if (res && res.watermark_id) {
        setWm("image_id", res.watermark_id);
        setWm("url", res.url || localUrl);
      }
    } catch (err) {
      setUploadError(err.message || "Failed to upload watermark image.");
    } finally {
      setUploading(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  return (
    <div className="card" style={{ padding: 16, marginTop: 14, background: "var(--surface-2)", border: "1px solid var(--line)" }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: "16px" }}>🖼️</span>
          <div>
            <div style={{ fontWeight: 600, fontSize: "13px" }}>Personal Image Watermark</div>
            <div style={{ fontSize: "11px", color: "var(--muted)" }}>PNG, JPG, JPEG · Resizable & Placable</div>
          </div>
        </div>
        <button
          type="button"
          className={"tg fxtoggle" + (enabled ? " active" : "")}
          onClick={() => setWm("enabled", !enabled)}
          style={{ minWidth: 100 }}
        >
          {enabled ? "Watermark ON" : "Watermark OFF"}
        </button>
      </div>

      {enabled && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 10 }}>
          {/* File Picker / Preview Card */}
          <input
            type="file"
            ref={fileInputRef}
            accept=".png,.jpg,.jpeg,.PNG,.JPG,.JPEG"
            style={{ display: "none" }}
            onChange={(e) => handleFile(e.target.files && e.target.files[0])}
          />

          {wm?.url ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "10px 12px",
                background: "var(--surface)",
                border: "1px solid var(--line-2)",
                borderRadius: 10,
              }}
            >
              {/* Checkered thumbnail container for transparency visibility */}
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: 8,
                  overflow: "hidden",
                  display: "grid",
                  placeItems: "center",
                  background:
                    "repeating-conic-gradient(#1e2430 0% 25%, #2a3142 0% 50%) 50% / 12px 12px",
                  border: "1px solid var(--line-2)",
                  flexShrink: 0,
                }}
              >
                <img
                  src={wm.url}
                  alt="Watermark preview"
                  style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
                />
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontWeight: 600,
                    fontSize: "12.5px",
                    color: "var(--text)",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {wm.filename || "Watermark Image"}
                </div>
                <div style={{ fontSize: "11px", color: "var(--muted)", marginTop: 2 }}>
                  {uploading ? "Uploading to server…" : "Ready on 1:1 window"}
                </div>
              </div>

              <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => fileInputRef.current && fileInputRef.current.click()}
                  style={{ fontSize: "11.5px", padding: "4px 8px" }}
                  title="Change image"
                >
                  Change
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    setWm("url", null);
                    setWm("image_id", null);
                    setWm("filename", "");
                  }}
                  style={{ fontSize: "11.5px", padding: "4px 8px", color: "var(--danger)" }}
                  title="Remove image"
                >
                  Remove
                </button>
              </div>
            </div>
          ) : (
            <div
              onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current && fileInputRef.current.click()}
              style={{
                border: "2px dashed var(--line-2)",
                borderRadius: 12,
                padding: "20px 14px",
                textAlign: "center",
                cursor: "pointer",
                background: "rgba(56, 189, 248, 0.03)",
                transition: "border-color .15s, background .15s",
              }}
            >
              <div style={{ fontSize: "24px", marginBottom: 6 }}>📤</div>
              <div style={{ fontWeight: 600, fontSize: "12.5px", color: "var(--accent-hi)" }}>
                Click or drag & drop image watermark
              </div>
              <div style={{ fontSize: "11px", color: "var(--muted)", marginTop: 4 }}>
                Supports PNG, JPG, or JPEG (transparent PNG recommended)
              </div>
            </div>
          )}

          {uploadError && (
            <div style={{ fontSize: "11.5px", color: "var(--danger)", background: "var(--danger-soft)", padding: "6px 10px", borderRadius: 8 }}>
              ⚠️ {uploadError}
            </div>
          )}

          {/* Size & Opacity Controls */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <WmSlider
              label="Watermark Size"
              unit="%"
              min={8}
              max={50}
              value={scale}
              onChange={(v) => setWm("scale", v)}
            />
            <WmSlider
              label="Opacity"
              unit="%"
              min={10}
              max={100}
              value={opacity}
              onChange={(v) => setWm("opacity", v)}
            />
          </div>

          {/* 3x3 Position Grid & Fine-tuning */}
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 4 }}>
            <label className="fieldlabel" style={{ marginBottom: 0 }}>Placement Presets</label>
            <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
              <div className="cz-posgrid" style={{ width: 84, height: 84, gridTemplateColumns: "repeat(3, 1fr)", padding: 6 }}>
                {WM_POS_PRESETS.map((p, i) => (
                  <button
                    key={p.label}
                    type="button"
                    title={p.label}
                    className={"cz-posdot" + (activePresetIdx === i ? " active" : "")}
                    onClick={() => {
                      setWm("pos_x", p.x);
                      setWm("pos_y", p.y);
                    }}
                  />
                ))}
              </div>

              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11.5px" }}>
                  <span style={{ color: "var(--muted)" }}>Coordinates:</span>
                  <span style={{ fontFamily: "var(--mono)", color: "var(--accent-hi)" }}>X: {Math.round(px)}% · Y: {Math.round(py)}%</span>
                </div>
                <div style={{ fontSize: "11px", color: "var(--muted)", lineHeight: 1.4 }}>
                  Click dots for standard corners or <b>drag the watermark directly</b> on the 1:1 preview window!
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
