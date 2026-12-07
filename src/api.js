// Thin API client for the FastAPI backend. All paths are proxied by Vite in dev
// (see vite.config.js) so these are plain same-origin fetches.

async function jget(path) {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`${path} → ${r.status}`);
  return r.json();
}

async function jpost(path, body) {
  const r = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.detail || `${path} → ${r.status}`);
  return data;
}

export const api = {
  health: () => jget("/health"),
  modelStatus: () => jget("/api/model-status"),
  retryModel: () => jpost("/api/model-retry", {}),
  devices: () => jget("/api/devices"),
  captionStyles: () => jget("/api/caption-styles"),
  fonts: () => jget("/api/fonts"),
  history: () => jget("/api/history"),
  generate: (payload) => jpost("/api/generate", payload),
  cancel: (jobId) => jpost(`/api/cancel/${jobId}`, {}),
  musicSuggest: (sourceId, language) => jget(`/api/music-suggest/${sourceId}` + (language ? `?language=${encodeURIComponent(language)}` : "")),
  transcript: (sourceId, language) => jget(`/api/transcript/${sourceId}` + (language ? `?language=${encodeURIComponent(language)}` : "")),
  updateTranscript: (sourceId, segments, language) => jpost(`/api/transcript/${sourceId}`, { segments, language }),
  result: (jobId) => jget(`/api/result/${jobId}`),
  prefetch: (video_url) => jpost("/api/prefetch", { video_url }),
  prefetchStatus: (id) => jget(`/api/prefetch/${id}`),
  pretranscribe: (source_id, device, language) => jpost("/api/pretranscribe", { source_id, device, language }),
  pretranscribeStatus: (id) => jget(`/api/pretranscribe/${id}`),
  deleteClip: async (clipId, index) => {
    const r = await fetch(`/api/clip/${clipId}/${index}`, { method: "DELETE" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.detail || "Could not delete this clip.");
    return !!d.deleted;
  },
  clipSourceUrl: (clipId, index) => `/api/clip/${clipId}/${index}/source`,
  reframeInfo: (clipId, index) => jget(`/api/clip/${clipId}/${index}/reframe`),
  reframeClip: (clipId, index, keyframes) => jpost(`/api/clip/${clipId}/${index}/reframe`, { keyframes }),
  music: () => jget("/api/music"),
  uploadMusic: async (file) => {
    const fd = new FormData();
    fd.append("file", file);
    const r = await fetch("/api/music/upload", { method: "POST", body: fd });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.detail || "Music upload failed.");
    return d; // { name, file }
  },
  uploadFont: async (file) => {
    const fd = new FormData();
    fd.append("file", file);
    const r = await fetch("/api/fonts/upload", { method: "POST", body: fd });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.detail || "Font upload failed.");
    return d; // { family, file }
  },
  uploadWatermark: async (file) => {
    const fd = new FormData();
    fd.append("file", file);
    const r = await fetch("/api/watermark/upload", { method: "POST", body: fd });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.detail || "Watermark upload failed.");
    return d; // { watermark_id, filename, ext, url, width, height }
  },
  listWatermarks: () => jget("/api/watermark/list"),
  upload: async (file, onProgress) =>
    new Promise((resolve, reject) => {
      const fd = new FormData();
      fd.append("file", file);
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/upload");
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = () => {
        let d = {};
        try { d = JSON.parse(xhr.responseText); } catch {}
        if (xhr.status === 200 && d.upload_id) resolve(d);
        else {
          let msg = d.detail || "Upload failed.";
          if (msg === "There was an error parsing the body") {
            msg = "Could not process upload. Please check the file format or ensure enough free disk space.";
          }
          reject(new Error(msg));
        }
      };
      xhr.onerror = () => reject(new Error("Upload failed — network error."));
      xhr.send(fd);
    }),
  cacheInfo: () => jget("/api/cache-info"),
  clearCache: () => jpost("/api/clear-cache", {}),
  shutdown: () => jpost("/api/shutdown", {}),
  revealClip: (clipId, index) => jpost("/api/reveal", { clip_id: clipId, index }),
};

// Subscribe to a job's Server-Sent Events. Returns a close() fn.
export function streamProgress(jobId, onSnap, onError) {
  let stopped = false;
  let pollTimer = null;
  let pollFailures = 0;
  const es = new EventSource(`/api/progress/${jobId}`);
  es.onmessage = (ev) => {
    try { onSnap(JSON.parse(ev.data)); } catch {}
  };
  async function pollResult() {
    if (stopped) return;
    try {
      const r = await fetch(`/api/result/${jobId}`);
      if (!r.ok) throw new Error(String(r.status));
      pollFailures = 0;
      const snap = await r.json();
      onSnap(snap);
      if (["done", "error", "cancelled"].includes(snap.status)) return;
    } catch {
      pollFailures += 1;
      if (pollFailures >= 5) { if (onError) onError(); return; }
    }
    pollTimer = setTimeout(pollResult, 1000);
  }
  es.onerror = () => {
    es.close();
    pollResult();
  };
  return () => { stopped = true; es.close(); clearTimeout(pollTimer); };
}
