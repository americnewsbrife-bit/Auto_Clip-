import { useState } from "react";
import { Icons } from "./Icons.jsx";

function fmt(t) {
  if (t == null || !isFinite(t)) return "0:00";
  t = Math.max(0, t);
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

// Left-rail "Transcript" tab — reference list of what Whisper heard,
// with inline editing support so users can fix mistranscribed words in place.
// Downstream ASS captions and clip generation use the edited transcript.
export default function Transcript({ state, onSeek, currentTime, onEditSegment }) {
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState("");

  if (state.loading && !state.ready) {
    return <div className="transcript-empty"><span className="spinner" /> Transcribing…</div>;
  }
  if (!state.ready) {
    return <div className="transcript-empty">Transcript will appear here once your video is processed.</div>;
  }
  if (!state.segments.length) {
    return <div className="transcript-empty">No speech detected.</div>;
  }

  function startEdit(seg, e) {
    if (e) e.stopPropagation();
    setEditingId(seg.id);
    setEditText((seg.text || "").trim());
  }

  function saveEdit(segId) {
    const trimmed = editText.trim();
    if (onEditSegment && trimmed) {
      onEditSegment(segId, trimmed);
    }
    setEditingId(null);
  }

  function cancelEdit(e) {
    if (e) e.stopPropagation();
    setEditingId(null);
  }

  function handleKeyDown(e, segId) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      saveEdit(segId);
    } else if (e.key === "Escape") {
      e.preventDefault();
      cancelEdit();
    }
  }

  return (
    <div className="transcript-list">
      {state.segments.map((seg) => {
        const isEditing = editingId === seg.id;
        const active = currentTime != null && currentTime >= seg.start && currentTime < seg.end;

        if (isEditing) {
          return (
            <div
              key={seg.id}
              className="transcript-row editing"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="transcript-edit-header">
                <span className="transcript-ts">{fmt(seg.start)} – {fmt(seg.end)}</span>
                <span className="transcript-edit-hint">Enter to save · Esc to cancel</span>
              </div>
              <textarea
                className="transcript-edit-input"
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                onKeyDown={(e) => handleKeyDown(e, seg.id)}
                rows={2}
                autoFocus
              />
              <div className="transcript-edit-actions">
                <button
                  type="button"
                  className="btn btn-sm btn-edit-save"
                  onClick={() => saveEdit(seg.id)}
                  title="Save changes"
                >
                  <Icons.check /> Save
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-edit-cancel"
                  onClick={cancelEdit}
                  title="Cancel editing"
                >
                  <Icons.close /> Cancel
                </button>
              </div>
            </div>
          );
        }

        return (
          <div
            key={seg.id}
            className={"transcript-row" + (active ? " active" : "")}
            onClick={() => onSeek(seg.start)}
            title={`Click to seek to ${fmt(seg.start)} – ${fmt(seg.end)}`}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSeek(seg.start);
              }
            }}
          >
            <span className="transcript-ts">{fmt(seg.start)}</span>
            <span className="transcript-text">{(seg.text || "").trim()}</span>
            <button
              type="button"
              className="transcript-edit-btn"
              onClick={(e) => startEdit(seg, e)}
              title="Edit this line"
              aria-label="Edit transcript line"
            >
              <Icons.edit />
            </button>
          </div>
        );
      })}
    </div>
  );
}
