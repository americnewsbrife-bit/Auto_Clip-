import { useState } from "react";
import { Icons } from "../../components/Icons.jsx";
import ClipPhone from "../../components/ClipPhone.jsx";
import { api } from "../../api.js";

// Screen 6 — Final Export. Reframe already re-renders each clip immediately,
// so there's no heavy render pass left here — just a wrap-up summary of the
// finished clips (with a proper download/copy-link) and a way to start over.
export default function Screen6Export({ clips, onBack, onRestart }) {
  const [copiedIdx, setCopiedIdx] = useState(null);

  function downloadAll() {
    clips.forEach((c, i) => {
      setTimeout(() => {
        const a = document.createElement("a");
        a.href = c.url; a.download = c.filename || `clip-${i + 1}.mp4`;
        document.body.appendChild(a); a.click(); a.remove();
      }, i * 400);
    });
  }

  async function revealClip(c) {
    const m = (c.url || "").match(/\/clips\/([0-9a-f]{32})\/(\d+)\.mp4/);
    if (m) {
      try { await api.revealClip(m[1], parseInt(m[2], 10)); } catch (_) {}
    }
  }

  function copyLink(index, url) {
    const full = location.origin + url;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(full).then(() => {
        setCopiedIdx(index);
        setTimeout(() => setCopiedIdx(null), 1500);
      }).catch(() => {});
    } else {
      const input = document.createElement("input");
      input.value = full;
      document.body.appendChild(input);
      input.select();
      try { document.execCommand("copy"); setCopiedIdx(index); setTimeout(() => setCopiedIdx(null), 1500); } catch (_) {}
      input.remove();
    }
  }

  return (
    <div className="wizard-screen">
      <div className="card">
        <div className="card-h">
          <h2>All done — {clips.length} clip{clips.length === 1 ? "" : "s"} ready</h2>
          <button className="btn btn-primary" onClick={downloadAll}><Icons.download /> Download all</button>
        </div>
        <div className="clips">
          {clips.map((c) => (
            <div className="clip" key={c.index}>
              <ClipPhone src={c.url} filename={c.filename} />
              <div className="meta">
                <h3>{c.title}</h3>
                <div className="sub">{(c.end - c.start).toFixed(1)}s · {c.start.toFixed(1)}–{c.end.toFixed(1)}s</div>
                <div className="acts">
                  <a href={c.url} download={c.filename || ""}>Download</a>
                  <button type="button" onClick={() => revealClip(c)} title="Open folder in File Explorer">
                    📁 Folder
                  </button>
                  <button type="button" onClick={() => copyLink(c.index, c.url)}>
                    {copiedIdx === c.index ? <>✓ Copied!</> : <><Icons.link /> Copy link</>}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="wizard-nav">
        <button className="btn btn-ghost" onClick={onBack}>← Back to review</button>
        <button className="btn btn-primary" onClick={onRestart}><Icons.bolt /> Create another video</button>
      </div>
    </div>
  );
}
