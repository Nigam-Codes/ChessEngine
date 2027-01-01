import React from "react";
import { ENGINES, LAB, engineById, licenceUrl } from "./catalog.js";

/** A line that says an engine is on its way, with a bar once there is a size. */
export function Loading({ name, progress }) {
  if (progress == null) return null;
  return (
    <p className="engine-loading small" role="status">
      Getting {name} ready…{" "}
      {progress > 0 && (
        <progress max="1" value={progress} aria-label="Downloaded">
          {Math.round(progress * 100)}%
        </progress>
      )}
    </p>
  );
}

/**
 * Who you are playing: a menu, a line about the one you chose, and, folded
 * away, who made every engine and on what terms. The credits are not only
 * manners — several of these licences ask for exactly this.
 */
export default function EnginePicker({ engineId, onChoose, progress, note }) {
  const engine = engineById(engineId);
  return (
    <div className="engine-picker">
      <label>
        <span>Opponent</span>
        <select value={engineId} onChange={(e) => onChoose(e.target.value)}>
          {ENGINES.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
              {e.size ? ` (${e.size})` : ""}
            </option>
          ))}
        </select>
      </label>
      <p className="muted small">
        {engine.about}
        {engine.id !== LAB && " Who teaches you is a separate choice, under Teacher mode."}
      </p>
      <Loading name={engine.name} progress={progress} />
      {note && (
        <p className="engine-note small" role="alert">
          {note}
        </p>
      )}
      <details>
        <summary>All engines, their authors and licences</summary>
        <dl className="engine-credits">
          {ENGINES.filter((e) => e.id !== LAB).map((e) => (
            <div key={e.id}>
              <dt>{e.name}</dt>
              <dd>
                By {e.by}. {e.about}
                <br />
                <a href={licenceUrl(e)} target="_blank" rel="noreferrer">
                  Licence: {e.licence}
                </a>
                {" · "}
                <a href={e.source} target="_blank" rel="noreferrer">
                  Source code
                </a>
                {" · "}
                {e.size}
              </dd>
            </div>
          ))}
        </dl>
        <p className="muted small">
          Each runs unmodified on your own device. It is downloaded the first time you choose it
          and then works offline.
        </p>
      </details>
    </div>
  );
}
