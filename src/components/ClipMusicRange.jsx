import { useEffect, useRef, useState } from "react";

const MIN_GAP = 0.5;
const r2 = (n) => Math.round(n * 100) / 100;

// Per-clip music range picker: full track waveform with two draggable handles
// (start / end). Reports { start, end } in seconds via onChange.
export default function ClipMusicRange({ src, start = 0, end = null, onChange, onDuration }) {
  const canvasRef = useRef(null);
  const dragRef = useRef(null);
  const durRef = useRef(onDuration);
  durRef.current = onDuration;
  const [peaks, setPeaks] = useState(null);
  const [dur, setDur] = useState(0);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  const e = end != null ? end : dur;

  useEffect(() => {
    if (!src) return;
    let cancelled = false;
    setLoading(true); setErr(""); setPeaks(null);
    (async () => {
      try {
        const res = await fetch(src);
        const arr = await res.arrayBuffer();
        const Ctx = window.AudioContext || window.webkitAudioContext;
        const ac = new Ctx();
        const audio = await ac.decodeAudioData(arr);
        try { ac.close(); } catch { /* ignore */ }
        if (cancelled) return;
        const ch = audio.getChannelData(0);
        const N = 500;
        const block = Math.max(1, Math.floor(ch.length / N));
        const pk = new Float32Array(N);
        for (let i = 0; i < N; i++) {
          let m = 0;
          for (let j = 0; j < block; j++) { const v = Math.abs(ch[i * block + j] || 0); if (v > m) m = v; }
          pk[i] = m;
        }
        setPeaks(pk); setDur(audio.duration); setLoading(false);
        if (durRef.current) durRef.current(audio.duration);
      } catch {
        if (!cancelled) { setErr("Couldn't read this track."); setLoading(false); }
      }
    })();
    return () => { cancelled = true; };
  }, [src]);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv || !peaks || !dur) return;
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth, h = cv.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr;
    const g = cv.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const n = peaks.length, bw = w / n;
    for (let i = 0; i < n; i++) {
      const ph = Math.max(1, peaks[i] * h * 0.92);
      const t = (i / n) * dur;
      g.fillStyle = t >= start && t <= e ? "rgba(179,157,255,0.95)" : "rgba(124,77,255,0.2)";
      g.fillRect(i * bw, (h - ph) / 2, Math.max(1, bw - 0.6), ph);
    }
    const sx = (start / dur) * w, ex = (e / dur) * w;
    g.fillStyle = "#7c4dff";
    g.fillRect(sx - 1.5, 0, 3, h);
    g.fillRect(ex - 1.5, 0, 3, h);
    g.fillStyle = "#fff";
    g.beginPath(); g.arc(sx, 7, 5, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(ex, h - 7, 5, 0, Math.PI * 2); g.fill();
  }, [peaks, dur, start, e]);

  function timeAt(ev) {
    const r = canvasRef.current.getBoundingClientRect();
    return Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)) * dur;
  }
  function apply(t, handle) {
    if (handle === "start") {
      onChange({ start: r2(Math.max(0, Math.min(t, e - MIN_GAP))), end: r2(e) });
    } else {
      onChange({ start: r2(start), end: r2(Math.min(dur, Math.max(t, start + MIN_GAP))) });
    }
  }
  function down(ev) {
    if (!dur) return;
    const t = timeAt(ev);
    const handle = Math.abs(t - start) <= Math.abs(t - e) ? "start" : "end";
    dragRef.current = handle;
    canvasRef.current.setPointerCapture(ev.pointerId);
    apply(t, handle);
  }
  function move(ev) { if (dragRef.current && dur) apply(timeAt(ev), dragRef.current); }
  function up() { dragRef.current = null; }

  if (!src) return null;
  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, opacity: 0.85, marginBottom: 4 }}>
        <span>Drag the two handles: start (top) / end (bottom)</span>
        <span>
          {loading ? "Analyzing…" : err ? err : dur ? `${start.toFixed(1)}s → ${e.toFixed(1)}s · ${(e - start).toFixed(1)}s of ${dur.toFixed(1)}s` : ""}
        </span>
      </div>
      <canvas
        ref={canvasRef}
        style={{ width: "100%", height: 64, display: "block", cursor: "pointer", touchAction: "none", background: "rgba(255,255,255,0.03)", borderRadius: 8 }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      />
    </div>
  );
}