import React from "react";
import { engineById } from "./catalog.js";
import { TEACHERS, teacherById } from "./teacher.js";
import { RATINGS } from "../people.js";
import { Loading } from "./EnginePicker.jsx";

/**
 * Who teaches you — a separate choice from who you play — and whether to hear
 * what players at your level would have done.
 */
export default function TeacherPicker({
  teacherId, onChooseTeacher, teacherProgress,
  people, onChoosePeople, peopleProgress,
  note,
}) {
  const maia = engineById("maia");
  const label = (e) => `${e.name}${e.size ? ` (${e.size})` : ""}`;
  return (
    <div className="engine-picker teacher-picker" role="group" aria-label="Your teacher">
      <label>
        <span>Teacher</span>
        <select value={teacherId} onChange={(e) => onChooseTeacher(e.target.value)}>
          {TEACHERS.map((t) => (
            <option key={t.id} value={t.id}>
              {label(engineById(t.id))}
            </option>
          ))}
        </select>
      </label>
      <p className="muted small">
        Gives the grades, hints and reviews. {teacherById(teacherId).about}
      </p>
      <Loading name={engineById(teacherId).name} progress={teacherProgress} />

      <div className="people-row">
        <label>
          <input
            type="checkbox"
            checked={people.on}
            onChange={(e) => onChoosePeople({ ...people, on: e.target.checked })}
          />
          <span>Show what players at my level do</span>
        </label>
        {people.on && (
          <label>
            <span>My rating</span>
            <select
              value={people.rating}
              onChange={(e) => onChoosePeople({ ...people, rating: Number(e.target.value) })}
            >
              {RATINGS.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      <p className="muted small">
        {people.on
          ? "Predicted by Maia-3, in Lichess blitz ratings. Chess.com ratings are on a different scale."
          : `Uses ${label(maia)}, which has learned how people of each rating play.`}
      </p>
      <Loading name={maia.name} progress={peopleProgress} />
      {note && (
        <p className="engine-note small" role="alert">
          {note}
        </p>
      )}
    </div>
  );
}
