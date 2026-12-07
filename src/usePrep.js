import { useEffect, useRef, useState } from "react";
import { api } from "./api.js";

const mb = (b) => (b / 1048576).toFixed(b >= 10485760 ? 0 : 1);

// Background "preparation" on Step 2: download the URL video (progress), then
// pre-transcribe it (progress) so Generate is instant. For uploads the file is
// already on disk, so it skips straight to transcription. Mirrors the vanilla
// app's prefetch + pretranscribe pipeline.
export function usePrep(device, language) {
  const [prep, setPrep] = useState({ phase: "idle", message: "", pct: null });
  const [downloadId, setDownloadId] = useState(null);
  const [downloadUrl, setDownloadUrl] = useState(null);
  const r = useRef({ pf: null, pt: null, sourceId: null, urlKey: null, generation: 0 });

  const lang = () => (language === "auto" ? null : language);
  const clear = () => { clearTimeout(r.current.pf); clearTimeout(r.current.pt); r.current.pf = r.current.pt = null; };

  function reset() {
    clear(); setDownloadId(null); setDownloadUrl(null);
    r.current.generation += 1;
    r.current.sourceId = null; r.current.urlKey = null;
    setPrep({ phase: "idle", message: "", pct: null });
  }

  async function pollPrefetch(id, generation) {
    if (generation !== r.current.generation) return;
    try {
      const s = await api.prefetchStatus(id);
      if (generation !== r.current.generation) return;
      if (s.status === "done") {
        setDownloadId(s.download_id);
        setDownloadUrl(r.current.urlKey);
        setPrep({ phase: "downloaded", message: "Downloaded — preparing transcript…", pct: 100 });
        startTranscribe(s.download_id, lang(), generation);
      } else if (s.status === "error") {
        r.current.urlKey = null;  // allow an automatic retry on re-entry
        setPrep({ phase: "error", message: s.error || s.message || "Download failed.", pct: null });
      } else {
        const total = s.total_bytes || 0, done = s.downloaded_bytes || 0;
        setPrep({ phase: "downloading", pct: total ? Math.round((done / total) * 100) : null,
          message: total ? `Downloading ${mb(done)} / ${mb(total)} MB`
            : done ? `Downloading ${mb(done)} MB…`
            : (s.message || "Starting download…") });
        r.current.pf = setTimeout(() => pollPrefetch(id, generation), 500);
      }
    } catch {
      if (generation !== r.current.generation) return;
      r.current.urlKey = null;
      setPrep((p) => ({ ...p, phase: "error", message: "Lost contact with the download." }));
    }
  }

  async function pollTranscribe(id, generation) {
    if (generation !== r.current.generation) return;
    try {
      const s = await api.pretranscribeStatus(id);
      if (generation !== r.current.generation) return;
      if (s.status === "done") setPrep({ phase: "ready", message: "Ready — video & transcript prepared", pct: 100 });
      else if (s.status === "error") setPrep({ phase: "ready", message: "Video ready (transcript runs on Generate)", pct: 100 });
      else { setPrep({ phase: "transcribing", message: s.message || "Transcribing in the background…", pct: Math.round((s.progress || 0) * 100) }); r.current.pt = setTimeout(() => pollTranscribe(id, generation), 700); }
    } catch {
      if (generation !== r.current.generation) return;
      setPrep({ phase: "ready", message: "Video ready (transcript runs on Generate)", pct: 100 });
    }
  }

  async function startTranscribe(sourceId, l, generation = r.current.generation) {
    clearTimeout(r.current.pt);
    r.current.sourceId = sourceId;
    setPrep({ phase: "transcribing", message: "Preparing transcript…", pct: 0 });
    try {
      const s = await api.pretranscribe(sourceId, device, l);
      if (generation !== r.current.generation) return;
      if (s.status === "running") { setPrep({ phase: "transcribing", message: s.message || "Transcribing in the background…", pct: Math.round((s.progress || 0) * 100) }); r.current.pt = setTimeout(() => pollTranscribe(s.pretranscribe_id, generation), 700); }
      else if (s.status === "done") setPrep({ phase: "ready", message: "Ready — video & transcript prepared", pct: 100 });
      else if (s.status === "error") setPrep({ phase: "ready", message: "Video ready (transcript runs on Generate)", pct: 100 });
    } catch {
      if (generation !== r.current.generation) return;
      setPrep({ phase: "ready", message: "Video ready (transcript runs on Generate)", pct: 100 });
    }
  }

  function startUrl(url) {
    if (!url) return;
    if (r.current.urlKey === url) return; // already started/preparing this URL
    reset(); r.current.urlKey = url;
    const generation = r.current.generation;
    setPrep({ phase: "downloading", message: "Starting download…", pct: null });
    api.prefetch(url).then((s) => {
      if (generation !== r.current.generation) return;
      if (s.status === "done") { setDownloadId(s.download_id); setDownloadUrl(url); startTranscribe(s.download_id, lang(), generation); }
      else r.current.pf = setTimeout(() => pollPrefetch(s.prefetch_id, generation), 500);
    }).catch((e) => {
      if (generation !== r.current.generation) return;
      r.current.urlKey = null;  // let re-entering Step 2 retry this URL
      setPrep({ phase: "error", message: "Could not start download: " + e.message, pct: null });
    });
  }

  function startUpload(uploadId) {
    if (!uploadId) return;
    if (r.current.sourceId === uploadId) return; // already preparing this upload
    clear(); setDownloadId(null); setDownloadUrl(null);
    r.current.generation += 1;
    r.current.urlKey = null;
    startTranscribe(uploadId, lang(), r.current.generation);
  }

  // Re-prepare the transcript in a newly chosen language (download is reused).
  function relang(newLang) {
    if (r.current.sourceId) {
      r.current.generation += 1;
      startTranscribe(r.current.sourceId, newLang === "auto" ? null : newLang, r.current.generation);
    }
  }

  useEffect(() => () => { r.current.generation += 1; clear(); }, []);
  return { prep, downloadId, downloadUrl, startUrl, startUpload, relang, reset };
}
