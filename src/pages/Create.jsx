import { useEffect, useMemo, useRef, useState } from "react";
import { api, streamProgress } from "../api.js";
import { parseEmbed, cineActive } from "../caption.js";
import { useStudio } from "../useStudio.js";
import { usePrep } from "../usePrep.js";
import ReframeEditor from "../components/ReframeEditor.jsx";
import Screen1Input from "./create/Screen1Input.jsx";
import Screen2Settings from "./create/Screen2Settings.jsx";
import Screen3Captions from "./create/Screen3Captions.jsx";
import Screen4Effects from "./create/Screen4Effects.jsx";
import Screen5Music from "./create/Screen5Music.jsx";
import Screen6Review from "./create/Screen5Review.jsx";
import Screen7Export from "./create/Screen6Export.jsx";

// Screen numbers 1-7: Source, Settings, Captions, Effects, Music, Review, Export.
// (Component file names kept as Screen5Review.jsx/Screen6Export.jsx from an
// earlier layout — only the wizard's step NUMBERS shifted when Music became
// its own screen.)
const WIZARD_LABELS = ["Source", "Settings", "Captions", "Effects", "Music", "Review", "Export"];

const SAMPLE_TITLE_WORDS = "NOBODY TELLS YOU THE TRUTH ABOUT THIS ONE SIMPLE HABIT THAT QUIETLY CHANGES EVERYTHING IN YOUR LIFE".split(" ");
function makeSampleTitle(n) {
  const k = Math.max(2, Math.min(15, Math.round(n) || 8));
  const w = SAMPLE_TITLE_WORDS.slice(0, k);
  if (k <= 6) return w.join(" ");
  const mid = Math.ceil(w.length / 2);
  return w.slice(0, mid).join(" ") + "\n" + w.slice(mid).join(" ");
}

function targetAspectNum(aspect, fit, splitScreen = false) {
  if (splitScreen) return 1080 / 960;
  if (fit === "square") return 1;
  if (aspect === "16:9") return 16 / 9;
  if (aspect === "4:5") return 4 / 5;
  return 9 / 16;
}

export default function Create({ step, setStep }) {
  const [presets, setPresets] = useState([]);
  const [fonts, setFonts] = useState({ bundled: [], multilingual: [], user: [] });
  const [devices, setDevices] = useState(["auto"]);

  // Source
  const [source, setSource] = useState("url");
  const [url, setUrl] = useState("");
  const [upload, setUpload] = useState(null);
  const [upPct, setUpPct] = useState(null);
  const [objUrl, setObjUrl] = useState(null);
  const objectUrlRef = useRef(null);
  const uploadEpochRef = useRef(0);
  const [drag, setDrag] = useState(false);

  // Output
  const [aspect, setAspect] = useState("9:16");
  const [fit, setFit] = useState("crop");
  const [barText, setBarText] = useState("");
  const [barTextColor, setBarTextColor] = useState("#FFFFFF");
  const [barTextAnim, setBarTextAnim] = useState("none");
  const [barTextFont, setBarTextFont] = useState("");        // font file in assets/fonts ("" = default)
  const [barTextSize, setBarTextSize] = useState(100);       // % of the default title size
  const [barTextOutline, setBarTextOutline] = useState("#000000");
  const [autoTitle, setAutoTitle] = useState(false);
  const [autoTitleWords, setAutoTitleWords] = useState(8);
  const [pvTitle, setPvTitle] = useState(null); // per-clip title style for the live preview
  // Live-preview styling of the title: CSS variables + flags read by styles.css.
  useEffect(() => {
    const all = [...(fonts.user || []), ...(fonts.multilingual || []), ...(fonts.bundled || [])];
    const eff = pvTitle || {};
    const effFont = eff.font ? eff.font : barTextFont;
    const effSize = eff.size != null ? eff.size : barTextSize;
    const effOutline = eff.outline ? eff.outline : barTextOutline;
    const fam = (all.find((f) => f.file === effFont) || {}).family;
    const root = document.documentElement;
    if (fam) root.style.setProperty("--ft-font", `'${fam}', sans-serif`);
    root.style.setProperty("--ft-scale", String((effSize || 100) / 100));
    root.style.setProperty("--ft-outline", effOutline || "#000000");
    document.body.toggleAttribute("data-ft-font", !!fam);
    document.body.toggleAttribute("data-ft-size", effSize !== 100);
    document.body.toggleAttribute("data-ft-outline", (effOutline || "").toLowerCase() !== "#000000");
  }, [fonts, barTextFont, barTextSize, barTextOutline, pvTitle]);
  const [numClips, setNumClips] = useState(3);
  const [clipLen, setClipLen] = useState(null);   // target clip length in seconds; null = Auto (adaptive)
  const [language, setLanguage] = useState("auto");
  const [device, setDevice] = useState("auto");
  const [squareCorners, setSquareCorners] = useState("round");

  // Viral Split-Screen Layout (Speaker Top + B-Roll Bottom)
  const [splitScreen, setSplitScreen] = useState(false);
  const [splitBroll, setSplitBroll] = useState("subway_surfers");
  const [splitDivider, setSplitDivider] = useState("black");
  const [splitFaceTracking, setSplitFaceTracking] = useState(true);
  const [customBrollId, setCustomBrollId] = useState(null);
  const [customBrollName, setCustomBrollName] = useState("");
  const [customBrollPreviewUrl, setCustomBrollPreviewUrl] = useState(null);

  // Retention Progress Bar (CapCut style)
  const [progressBar, setProgressBar] = useState(false);
  const [progressBarColor, setProgressBarColor] = useState("#FACC15");
  const [progressBarPosition, setProgressBarPosition] = useState("top");
  const [progressBarHeight, setProgressBarHeight] = useState(10);

  const outputAspect = fit === "square" ? "1:1" : aspect;
  function setOutputAspect(v) {
    if (v === "1:1") {
      setFit("square");
      setSplitScreen(false);
      setSquareCorners("round");
    } else {
      setFit("crop");
      setAspect(v);
      setFaceTracking(false);
      if (v !== "9:16") {
        setSplitScreen(false);
      }
      setSquareCorners("square");
    }
  }

  // Background music
  const [tracks, setTracks] = useState([]);
  const [musicTrack, setMusicTrack] = useState("");
  const [musicVolume, setMusicVolume] = useState(35);
  const [musicDuck, setMusicDuck] = useState(70);
  const [musicStart, setMusicStart] = useState(0);
  const [musicSuggest, setMusicSuggest] = useState(null);

  // Signature / watermark
  const [signature, setSignature] = useState({ enabled: false, text: "@autoclip.tool", pos_x: 50, pos_y: 92, size: 34, color: "#FFFFFF", opacity: 75 });
  const setSig = (k, v) => setSignature((s) => ({ ...s, [k]: v }));

  // Personal preference image watermark (JPG, PNG, JPEG · 1:1 square only)
  const [imageWatermark, setImageWatermark] = useState({
    enabled: false,
    image_id: null,
    url: null,
    filename: "",
    pos_x: 85,
    pos_y: 15,
    scale: 18,
    opacity: 85,
  });
  const setWm = (k, v) => setImageWatermark((w) => ({ ...w, [k]: v }));

  // Empty-air / silence removal toggle (default OFF)
  const [removeEmptyAir, setRemoveEmptyAir] = useState(false);

  // Auto Face Tracking toggle (1:1 only, default OFF)
  const [faceTracking, setFaceTracking] = useState(false);

  // Early captions processing choice (default ON)
  const [captionsEnabled, setCaptionsEnabled] = useState(true);

  // Custom Timestamps mode
  const [clipMode, setClipMode] = useState("auto"); // "auto" | "custom"
  const [customClips, setCustomClips] = useState([
    { id: 1, start: 0, end: 30, title: "Custom Clip 1", header: "" },
  ]);

  // Generate
  const [busy, setBusy] = useState(false);
  const [snap, setSnap] = useState(null);
  const [clips, setClips] = useState([]);
  const [clipId, setClipId] = useState(null);
  const [error, setError] = useState("");
  const closeRef = useRef(null);
  const jobRef = useRef(null);
  const fileRef = useRef(null);
  const generatedRef = useRef(false);

  // Reframe
  const [reframeTarget, setReframeTarget] = useState(null); // the clip object being reframed
  const reframeCache = useRef({}); // clipId:index -> last keyframes edited this session

  const videoRef = useRef(null);
  const [curTime, setCurTime] = useState(0);
  const [vidDuration, setVidDuration] = useState(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [transcript, setTranscript] = useState({ ready: false, loading: false, segments: [], duration: null });

  const studio = useStudio(presets, fonts, language);
  const prep = usePrep(device, language);

  function startPrep() {
    if (source === "url" && url.trim()) prep.startUrl(url.trim());
    else if (source === "upload" && upload?.upload_id) prep.startUpload(upload.upload_id);
  }

  // Background download/pre-transcribe kicks off the moment Screen 2 is
  // entered, so it's finished (or well underway) by the time Screen 3/5 need it.
  useEffect(() => {
    if (step >= 2) startPrep();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step >= 2, source, upload?.upload_id, url]);

  useEffect(() => {
    api.captionStyles().then((p) => setPresets(p || [])).catch(() => {});
    api.fonts().then((f) => setFonts(f || { bundled: [], multilingual: [], user: [] })).catch(() => {});
    api.devices().then((d) => { setDevices(d.devices || ["auto"]); setDevice(d.cuda_available ? "cuda" : "cpu"); }).catch(() => {});
    api.music().then((m) => setTracks(m.tracks || [])).catch(() => {});
    return () => {
      uploadEpochRef.current += 1;
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
      closeRef.current && closeRef.current();
    };
  }, []);

  const refreshMusic = () => api.music().then((m) => setTracks(m.tracks || [])).catch(() => {});
  async function onMusicUpload(file) { const t = await api.uploadMusic(file); await refreshMusic(); return t; }

  useEffect(() => {
    const all = [...(fonts.user || []), ...(fonts.multilingual || []), ...(fonts.bundled || [])];
    let css = "";
    all.forEach((f) => { css += `@font-face{font-family:'${f.family}';src:url('/fonts/${encodeURIComponent(f.file)}');font-display:swap;}`; });
    let el = document.getElementById("cf-fontfaces");
    if (!el) { el = document.createElement("style"); el.id = "cf-fontfaces"; document.head.appendChild(el); }
    el.textContent = css;
  }, [fonts]);

  const readyDownloadId = source === "url" && prep.downloadUrl === url.trim() ? prep.downloadId : null;
  const media = useMemo(() => {
    if (source === "upload") return objUrl ? { kind: "video", src: objUrl } : null;
    if (readyDownloadId) return { kind: "video", src: `/api/download/${readyDownloadId}/video` };
    return parseEmbed(url.trim());
  }, [source, objUrl, url, readyDownloadId]);

  const srcId = (source === "upload" ? upload?.upload_id : readyDownloadId) || null;
  useEffect(() => {
    if (!srcId) { setMusicSuggest(null); return; }
    let alive = true;
    api.musicSuggest(srcId, language === "auto" ? null : language)
      .then((m) => { if (alive && m && m.ready) setMusicSuggest(m); })
      .catch(() => {});
    return () => { alive = false; };
  }, [srcId, language, prep.prep?.phase]);

  useEffect(() => {
    if (!srcId) { setTranscript({ ready: false, loading: false, segments: [], duration: null }); return; }
    let alive = true;
    setTranscript((t) => ({ ...t, loading: true }));
    api.transcript(srcId, language === "auto" ? null : language)
      .then((d) => { if (alive) setTranscript({ ready: !!d.ready, loading: false, segments: d.segments || [], duration: d.duration ?? null }); })
      .catch(() => { if (alive) setTranscript((t) => ({ ...t, loading: false })); });
    return () => { alive = false; };
  }, [srcId, language, prep.prep?.phase]);

  const handleTimeUpdate = (e) => {
    if (e?.target) {
      setCurTime(e.target.currentTime);
      if (isFinite(e.target.duration) && e.target.duration > 0 && !vidDuration) {
        setVidDuration(e.target.duration);
      }
    }
  };

  const handleLoadedMetadata = (e) => {
    if (e?.target) {
      const d = e.target.duration;
      if (isFinite(d) && d > 0) setVidDuration(d);
    }
  };

  const handlePlay = () => setIsPlaying(true);
  const handlePause = () => setIsPlaying(false);

  function togglePlay() {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      setIsPlaying(true);
    } else {
      v.pause();
      setIsPlaying(false);
    }
  }

  function toggleMute() {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setIsMuted(v.muted);
  }

  function seekTo(t) {
    if (t == null || !isFinite(t)) return;
    const v = videoRef.current;
    if (v) {
      try { v.currentTime = Math.max(0, t); } catch { /* not seekable yet */ }
    }
    setCurTime(t);
  }

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onTime = () => setCurTime(v.currentTime);
    const onMeta = () => {
      if (isFinite(v.duration) && v.duration > 0) setVidDuration(v.duration);
    };
    const onP = () => setIsPlaying(!v.paused);
    v.addEventListener("timeupdate", onTime);
    v.addEventListener("loadedmetadata", onMeta);
    v.addEventListener("durationchange", onMeta);
    v.addEventListener("play", onP);
    v.addEventListener("pause", onP);
    if (v.readyState >= 1 && isFinite(v.duration) && v.duration > 0) setVidDuration(v.duration);
    setIsPlaying(!v.paused);
    setIsMuted(v.muted);
    return () => {
      v.removeEventListener("timeupdate", onTime);
      v.removeEventListener("loadedmetadata", onMeta);
      v.removeEventListener("durationchange", onMeta);
      v.removeEventListener("play", onP);
      v.removeEventListener("pause", onP);
    };
  }, [media, step, splitScreen]);

  async function doUpload(file) {
    const generation = ++uploadEpochRef.current;
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = null;
    if (!file) { setSource("url"); setUpload(null); setUpPct(null); setObjUrl(null); return; }
    setSource("upload"); setUpload(null); setUpPct(0); setError("");
    objectUrlRef.current = URL.createObjectURL(file);
    setObjUrl(objectUrlRef.current);
    try {
      const d = await api.upload(file, (pct) => { if (generation === uploadEpochRef.current) setUpPct(pct); });
      if (generation !== uploadEpochRef.current) return;
      setUpload({ upload_id: d.upload_id, filename: d.filename || file.name }); setUpPct(null);
    } catch (e) {
      if (generation !== uploadEpochRef.current) return;
      setError(e.message); setUpPct(null);
    }
  }

  async function onFontUpload(file) {
    const d = await api.uploadFont(file);
    const fresh = await api.fonts();
    setFonts(fresh);
    return d.family;
  }

  function changeLanguage(v) { setLanguage(v); studio.onLanguageChange(v); prep.relang(v); }

  const sourceReady = source === "upload" ? !!upload : !!url.trim();

  const prepView = useMemo(() => {
    if (source === "upload" && upPct != null && !upload) {
      return { phase: "downloading", pct: upPct, message: upPct >= 100 ? "Processing upload…" : "Uploading your video…" };
    }
    return prep.prep;
  }, [source, upPct, upload, prep.prep]);

  async function handleEditSegment(segId, newText) {
    const updatedSegments = (transcript.segments || []).map((s) =>
      s.id === segId ? { ...s, text: newText } : s
    );
    setTranscript((t) => ({ ...t, segments: updatedSegments }));

    if (srcId) {
      try {
        const resp = await api.updateTranscript(
          srcId,
          updatedSegments,
          language === "auto" ? null : language
        );
        if (resp && resp.transcript) {
          setTranscript((t) => ({
            ...t,
            segments: resp.transcript.segments || updatedSegments,
            words: resp.transcript.words || t.words,
          }));
        }
      } catch (err) {
        console.error("Failed to update transcript on server:", err);
      }
    }
  }

  async function generate() {
    setError("");
    const payload = {
      aspect_ratio: aspect, fit_mode: fit,
      bar_text: (!splitScreen && barText.trim()) ? barText.trim() : null,
      bar_text_color: barTextColor, bar_text_anim: barTextAnim,
      bar_text_font: barTextFont || null, bar_text_size: barTextSize, bar_text_outline: barTextOutline,
      auto_title: autoTitle, auto_title_words: autoTitleWords,
      num_clips: numClips, device, caption_style: studio.styleId,
      language: language === "auto" ? null : language,
      square_corners: squareCorners,
      remove_empty_air: removeEmptyAir,
      face_tracking: fit === "square" && faceTracking,
      captions_enabled: captionsEnabled,
      split_screen: splitScreen,
      split_broll: splitBroll,
      split_divider: splitDivider,
      split_face_tracking: splitFaceTracking,
      custom_broll_id: splitBroll === "custom" ? customBrollId : null,
      progress_bar: progressBar,
      progress_bar_color: progressBarColor,
      progress_bar_position: progressBarPosition,
      progress_bar_height: progressBarHeight,
    };
    if (clipMode === "custom") {
      const validClips = customClips
        .filter((c) => parseFloat(c.end) > parseFloat(c.start))
        .map((c, i) => ({
          start: Math.max(0, parseFloat(c.start)),
          end: Math.max(0.5, parseFloat(c.end)),
          title: (c.title || "").trim() || `Custom Clip ${i + 1}`,
          header: (c.header || "").trim() || null,
          header_font: c.hFont || null,
          header_color: c.hColor || null,
          header_outline: c.hOutline || null,
          header_size: c.hSize ?? null,
                    clip_volume: c.clipVolume ?? 100,
          clip_mute: !!c.clipMute,
          ...(c.music && c.music.file
            ? {
                music: {
                  track: c.music.file,
                  start: c.music.start || 0,
                  end: c.music.end != null ? c.music.end : null,
                  volume: c.music.volume ?? 60,
                },
              }
            : {}),
        }));
      if (!validClips.length) {
        setError("Please define at least one valid custom clip range with End > Start.");
        return;
      }
      payload.custom_clips = validClips;
    } else {
      if (clipLen != null) payload.clip_length = clipLen;
    }
    if (Object.keys(studio.overrides).length) payload.caption_overrides = studio.overrides;
    if (cineActive(studio.cinematic)) payload.cinematic = studio.cinematic;
    if (musicTrack) { payload.music_track = musicTrack; payload.music_volume = musicVolume; payload.music_duck = musicDuck; payload.music_start = musicStart; }
    if (signature.enabled && (signature.text || "").trim()) payload.signature = signature;
    if (fit === "square" && imageWatermark.enabled && imageWatermark.image_id) {
      payload.image_watermark = {
        enabled: true,
        image_id: imageWatermark.image_id,
        pos_x: imageWatermark.pos_x,
        pos_y: imageWatermark.pos_y,
        scale: imageWatermark.scale,
        opacity: imageWatermark.opacity,
      };
    }
    if (source === "upload") {
      if (!upload) { setError("Wait for the upload to finish."); return; }
      payload.upload_id = upload.upload_id; payload.upload_name = upload.filename;
    } else {
      if (!url.trim()) { setError("Paste a video URL."); return; }
      payload.video_url = url.trim();
      if (readyDownloadId) payload.download_id = readyDownloadId;
    }

    setBusy(true); setClips([]); setSnap({ stage: "queued", progress: 0.02, message: "Starting…", status: "running" });
    try {
      const { job_id } = await api.generate(payload);
      jobRef.current = job_id;
      closeRef.current = streamProgress(job_id, (sn) => {
        setSnap(sn);
        if (sn.clips) setClips(sn.clips);
        if (sn.clip_id) setClipId(sn.clip_id);
        if (sn.status === "done" || sn.status === "error" || sn.status === "cancelled") {
          setBusy(false);
          if (sn.status === "error") setError(sn.error || sn.message || "Pipeline failed.");
          closeRef.current && closeRef.current();
        }
      }, () => { setBusy(false); setError("Lost connection to the progress stream."); });
    } catch (e) { setBusy(false); setError(e.message); }
  }

  function cancelGenerate() {
    if (jobRef.current) api.cancel(jobRef.current).catch(() => {});
    closeRef.current && closeRef.current();
    setBusy(false); setSnap(null); setError("");
    generatedRef.current = false;
  }

  function openReframe(clip) {
    setReframeTarget(clip);
  }
  function closeReframe() { setReframeTarget(null); }
  function onReframeSaved(index, newUrl, keyframes) {
    reframeCache.current[`${clipId}:${index}`] = keyframes;
    setClips((cs) => cs.map((c) => (c.index === index ? { ...c, url: newUrl } : c)));
    setReframeTarget(null);
  }

  function restart() {
    uploadEpochRef.current += 1;
    setStep(1);
    setSource("url"); setUrl(""); setUpload(null); setUpPct(null);
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = null;
    setObjUrl(null);
    setClips([]); setSnap(null); setError(""); setClipId(null);
    setCaptionsEnabled(true);
    generatedRef.current = false;
    prep.reset();
  }

  if (reframeTarget) {
    const key = `${clipId}:${reframeTarget.index}`;
    return (
      <ReframeEditor
        clipId={clipId}
        clip={reframeTarget}
        targetAspect={targetAspectNum(aspect, fit, splitScreen)}
        initialKeyframes={reframeCache.current[key]}
        onClose={closeReframe}
        onSaved={onReframeSaved}
      />
    );
  }

  const showStepper = step >= 2 && step <= 7;

  return (
    <>
      {step === 1 && (
        <Screen1Input
          source={source} setSource={setSource} url={url} setUrl={setUrl}
          upload={upload} upPct={upPct} drag={drag} setDrag={setDrag} fileRef={fileRef}
          doUpload={doUpload} onClear={() => doUpload(null)} sourceReady={sourceReady} error={error}
          onContinue={() => { startPrep(); setStep(2); }}
          captionsEnabled={captionsEnabled} setCaptionsEnabled={setCaptionsEnabled}
        />
      )}

      {step === 2 && (
        <Screen2Settings
          media={media} sourceReady={sourceReady} prepView={prepView}
          outputAspect={outputAspect} setOutputAspect={setOutputAspect}
          squareCorners={squareCorners} setSquareCorners={setSquareCorners}
          barText={barText} setBarText={setBarText} barTextColor={barTextColor} setBarTextColor={setBarTextColor}
          barTextAnim={barTextAnim} setBarTextAnim={setBarTextAnim}
          barTextFont={barTextFont} setBarTextFont={setBarTextFont} barTextSize={barTextSize} setBarTextSize={setBarTextSize} barTextOutline={barTextOutline} setBarTextOutline={setBarTextOutline} autoTitle={autoTitle} setAutoTitle={setAutoTitle} autoTitleWords={autoTitleWords} setAutoTitleWords={setAutoTitleWords} setPreviewTitleStyle={setPvTitle}
          language={language} changeLanguage={changeLanguage}
          device={device} setDevice={setDevice} devices={devices}
          numClips={numClips} setNumClips={setNumClips} clipLen={clipLen} setClipLen={setClipLen}
          removeEmptyAir={removeEmptyAir} setRemoveEmptyAir={setRemoveEmptyAir}
          faceTracking={faceTracking} setFaceTracking={setFaceTracking}
          clipMode={clipMode} setClipMode={setClipMode}
          customClips={customClips} setCustomClips={setCustomClips}
          curTime={curTime} vidDuration={vidDuration} seekTo={seekTo}
          isPlaying={isPlaying} togglePlay={togglePlay} isMuted={isMuted} toggleMute={toggleMute}
          transcript={transcript}
          onTimeUpdate={handleTimeUpdate} onLoadedMetadata={handleLoadedMetadata}
          onDurationChange={handleLoadedMetadata} onPlay={handlePlay} onPause={handlePause}
          studio={studio} fonts={fonts} aspect={aspect} fit={fit} signature={signature} setSig={setSig} videoRef={videoRef}
          onBack={() => setStep(1)}
          onNext={() => setStep(captionsEnabled ? 3 : 4)}
          nextEnabled={!["downloading", "idle", "error"].includes(prepView.phase)}
          captionsEnabled={captionsEnabled}
          splitScreen={splitScreen} setSplitScreen={setSplitScreen}
          splitBroll={splitBroll} setSplitBroll={setSplitBroll}
          splitDivider={splitDivider} setSplitDivider={setSplitDivider}
          splitFaceTracking={splitFaceTracking} setSplitFaceTracking={setSplitFaceTracking}
          customBrollId={customBrollId} setCustomBrollId={setCustomBrollId}
          customBrollName={customBrollName} setCustomBrollName={setCustomBrollName}
          customBrollPreviewUrl={customBrollPreviewUrl} setCustomBrollPreviewUrl={setCustomBrollPreviewUrl}
          tracks={tracks} onMusicUpload={onMusicUpload}
          imageWatermark={imageWatermark} setImageWatermark={setWm}
        />
      )}

      {(() => {
        const _hasCustomHdr = clipMode === "custom" && customClips && customClips[0]?.header && typeof customClips[0].header === "string" && customClips[0].header.trim();
        const previewBarText = _hasCustomHdr ? customClips[0].header : (autoTitle ? makeSampleTitle(autoTitleWords) : barText);
        return (
          <>
            {step === 3 && (
              <Screen3Captions
                studio={studio} language={language} onFontUpload={onFontUpload}
                media={media} prepView={prepView} sourceReady={sourceReady}
                transcript={transcript} curTime={curTime} seekTo={seekTo} videoRef={videoRef} duration={vidDuration}
                aspect={aspect} fit={fit} squareCorners={squareCorners}
                barText={previewBarText} barTextColor={barTextColor} barTextAnim={barTextAnim}
                signature={signature} setSig={setSig}
                imageWatermark={imageWatermark} setImageWatermark={setWm}
                onBack={() => setStep(2)} onNext={() => setStep(4)}
                onEditSegment={handleEditSegment}
                splitScreen={splitScreen} splitDivider={splitDivider} splitBroll={splitBroll}
                customBrollPreviewUrl={customBrollPreviewUrl}
                progressBar={progressBar} progressBarColor={progressBarColor} progressBarPosition={progressBarPosition} progressBarHeight={progressBarHeight}
                onTimeUpdate={handleTimeUpdate} onLoadedMetadata={handleLoadedMetadata}
                onDurationChange={handleLoadedMetadata} onPlay={handlePlay} onPause={handlePause}
                isMuted={isMuted}
              />
            )}

            {step === 4 && (
              <Screen4Effects
                studio={studio} language={language} media={media} sourceReady={sourceReady}
                aspect={aspect} fit={fit} squareCorners={squareCorners}
                barText={previewBarText} barTextColor={barTextColor} barTextAnim={barTextAnim}
                signature={signature} setSig={setSig} videoRef={videoRef}
                imageWatermark={imageWatermark} setImageWatermark={setWm} onSwitchToSquare={() => setOutputAspect("1:1")}
                onBack={() => setStep(captionsEnabled ? 3 : 2)} onNext={() => setStep(5)}
                captionsEnabled={captionsEnabled}
                splitScreen={splitScreen} splitDivider={splitDivider} splitBroll={splitBroll}
                customBrollPreviewUrl={customBrollPreviewUrl}
                progressBar={progressBar} setProgressBar={setProgressBar}
                progressBarColor={progressBarColor} setProgressBarColor={setProgressBarColor}
                progressBarPosition={progressBarPosition} setProgressBarPosition={setProgressBarPosition}
                progressBarHeight={progressBarHeight} setProgressBarHeight={setProgressBarHeight}
                onTimeUpdate={handleTimeUpdate} onLoadedMetadata={handleLoadedMetadata}
                onDurationChange={handleLoadedMetadata} onPlay={handlePlay} onPause={handlePause}
                isMuted={isMuted}
              />
            )}

            {step === 5 && (
              <Screen5Music
                tracks={tracks} musicTrack={musicTrack} musicVolume={musicVolume} musicDuck={musicDuck}
                musicStart={musicStart} musicSuggest={musicSuggest}
                onTrack={(t) => { setMusicTrack(t); setMusicStart(0); }} onVolume={setMusicVolume} onDuck={setMusicDuck} onStart={setMusicStart}
                onMusicUpload={onMusicUpload} onRefreshMusic={refreshMusic}
                studio={studio} language={language} media={media} sourceReady={sourceReady}
                aspect={aspect} fit={fit} squareCorners={squareCorners}
                barText={previewBarText} barTextColor={barTextColor} barTextAnim={barTextAnim}
                signature={signature} setSig={setSig} videoRef={videoRef}
                imageWatermark={imageWatermark} setImageWatermark={setWm}
                onBack={() => setStep(4)} onNext={() => setStep(6)}
                captionsEnabled={captionsEnabled}
                splitScreen={splitScreen} splitDivider={splitDivider} splitBroll={splitBroll}
                customBrollPreviewUrl={customBrollPreviewUrl}
                progressBar={progressBar} progressBarColor={progressBarColor} progressBarPosition={progressBarPosition} progressBarHeight={progressBarHeight}
                onTimeUpdate={handleTimeUpdate} onLoadedMetadata={handleLoadedMetadata}
                onDurationChange={handleLoadedMetadata} onPlay={handlePlay} onPause={handlePause}
                isMuted={isMuted}
              />
            )}

            {step === 6 && (
              <Screen6Review
                busy={busy} snap={snap} clips={clips} error={error}
                onStartGenerate={generate}
                onCancel={cancelGenerate} onOpenReframe={openReframe}
                onBack={() => setStep(5)} onNext={() => setStep(7)}
                summary={{
                  splitScreen, splitBroll, splitDivider, splitFaceTracking, customBrollName,
                  outputAspect, squareCorners, barText, clipMode,
                  customClips, numClips, clipLen,
                  hasCustomHeaders: clipMode === "custom" && customClips.some((c) => (c.header || "").trim().length > 0),
                  styleName: studio.cfg?.label || studio.styleId,
                  language, captionsEnabled, musicTrack, removeEmptyAir,
                  progressBar, progressBarColor, progressBarPosition,
                }}
              />
            )}
          </>
        );
      })()}

      {step === 7 && (
        <Screen7Export clips={clips} onBack={() => setStep(6)} onRestart={restart} />
      )}

      {showStepper && (
        <div className="wizard-steps wizard-steps-bottom">
          {(captionsEnabled
            ? [
                { n: 2, label: "Settings" },
                { n: 3, label: "Captions" },
                { n: 4, label: "Effects" },
                { n: 5, label: "Music" },
                { n: 6, label: "Review" },
                { n: 7, label: "Export" },
              ]
            : [
                { n: 2, label: "Settings" },
                { n: 4, label: "Effects" },
                { n: 5, label: "Music" },
                { n: 6, label: "Review" },
                { n: 7, label: "Export" },
              ]
          ).map((st, idx) => (
            <button key={st.label} type="button" className={"wizard-step" + (step === st.n ? " active" : step > st.n ? " done" : "")}
              onClick={() => setStep(st.n)} title={`Jump to ${st.label}`}>
              <span className="wizard-step-dot">{step > st.n ? "✓" : idx + 1}</span>
              <span className="wizard-step-lbl">{st.label}</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
