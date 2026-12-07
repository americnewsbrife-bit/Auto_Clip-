import { useEffect, useState } from "react";
import { api } from "../api.js";
import { Icons } from "../components/Icons.jsx";

export default function Settings() {
  const [d, setD] = useState(null);
  const [cache, setCache] = useState(null);
  const [clearing, setClearing] = useState(false);
  const [clearedMsg, setClearedMsg] = useState("");

  useEffect(() => {
    api.devices().then(setD).catch(() => setD({ devices: [], cuda_available: false }));
    api.cacheInfo().then(setCache).catch(() => setCache(null));
  }, []);

  const fmtBytes = (b) => {
    if (!b || b <= 0) return "0 MB";
    const mb = b / (1024 * 1024);
    if (mb < 1024) return `${mb.toFixed(1)} MB`;
    return `${(mb / 1024).toFixed(2)} GB`;
  };

  const handleClearCache = async () => {
    if (!window.confirm("Clear downloaded source videos and temporary cache files?\n\nYour finished clips in the Library are safe and will not be touched.")) {
      return;
    }
    setClearing(true);
    setClearedMsg("");
    try {
      const res = await api.clearCache();
      const mb = (res.freed_bytes / (1024 * 1024)).toFixed(1);
      setClearedMsg(`Freed ${mb} MB of disk space!`);
      const updated = await api.cacheInfo().catch(() => null);
      setCache(updated);
    } catch (err) {
      setClearedMsg("Could not clear cache: " + err.message);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 560 }}>
      {/* Compute Section */}
      <div className="card">
        <div className="card-h"><h2>Compute & Hardware</h2></div>
        {!d ? <div className="note">Checking…</div> : (
          <>
            <div className="row" style={{ justifyContent: "space-between", padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
              <span className="note" style={{ margin: 0 }}>GPU (CUDA)</span>
              <b>{d.cuda_available ? (d.gpu_name || "Available") : "Not available"}</b>
            </div>
            <div className="row" style={{ justifyContent: "space-between", padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
              <span className="note" style={{ margin: 0 }}>Active device</span>
              <b>{(d.default || "—").toUpperCase()}</b>
            </div>
            <div className="row" style={{ justifyContent: "space-between", padding: "10px 0" }}>
              <span className="note" style={{ margin: 0 }}>Available</span>
              <b>{(d.devices || []).map((x) => x.toUpperCase()).join(" · ") || "—"}</b>
            </div>
            <div className="note" style={{ marginTop: 16 }}>
              Everything runs locally — yt-dlp downloads, faster-whisper transcribes, and ffmpeg renders.
              No video or audio leaves this machine.
            </div>
          </>
        )}
      </div>

      {/* Storage & Cache Section */}
      <div className="card">
        <div className="card-h">
          <h2>Storage & Cache</h2>
        </div>
        {!cache ? <div className="note">Scanning storage…</div> : (
          <>
            <div className="row" style={{ justifyContent: "space-between", padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
              <span className="note" style={{ margin: 0 }}>Source Video Downloads</span>
              <b>{fmtBytes(cache.downloads_bytes)}</b>
            </div>
            <div className="row" style={{ justifyContent: "space-between", padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
              <span className="note" style={{ margin: 0 }}>Temporary Work Files</span>
              <b>{fmtBytes(cache.temp_bytes)}</b>
            </div>
            <div className="row" style={{ justifyContent: "space-between", padding: "10px 0" }}>
              <span className="note" style={{ margin: 0 }}>Total Recoverable Cache</span>
              <b style={{ color: "var(--primary)" }}>{fmtBytes(cache.total_bytes)}</b>
            </div>

            <div className="note" style={{ marginTop: 12, marginBottom: 16 }}>
              Clearing cache removes downloaded YouTube/uploaded source videos and temp slices.
              Your finished clips in <b>Library</b> are always preserved.
            </div>

            <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
              <button
                className="btn btn-secondary"
                onClick={handleClearCache}
                disabled={clearing || !cache || cache.total_bytes === 0}
                style={{ display: "inline-flex", alignItems: "center", gap: 8 }}
              >
                <Icons.trash style={{ width: 16, height: 16 }} />
                {clearing ? "Clearing..." : "Clear Source Cache"}
              </button>
              {clearedMsg && (
                <span style={{ fontSize: "13px", fontWeight: 600, color: "var(--ok, #22c55e)" }}>
                  ✓ {clearedMsg}
                </span>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
