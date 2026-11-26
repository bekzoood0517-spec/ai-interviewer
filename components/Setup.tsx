import { DIFFICULTY_LABEL, GRADE_LABEL, TONE_LABEL } from "@/lib/labels";
import { DIFFICULTIES, GRADES, TONES, type Difficulty, type Draft, type Grade, type Tone } from "@/lib/types";

const ROWS = [
  { key: "grade" as const, label: "Грейд", options: GRADES },
  { key: "difficulty" as const, label: "Сложность", options: DIFFICULTIES },
  { key: "tone" as const, label: "Тон", options: TONES },
];

function optionLabel(key: (typeof ROWS)[number]["key"], option: Grade | Difficulty | Tone) {
  if (key === "grade") return GRADE_LABEL[option as Grade];
  if (key === "difficulty") return DIFFICULTY_LABEL[option as Difficulty];
  return TONE_LABEL[option as Tone];
}

export function Setup({
  draft,
  pending,
  failed,
  onChange,
  onStart,
  onRetry,
}: {
  draft: Draft;
  pending: boolean;
  failed: boolean;
  onChange: (patch: Partial<Draft>) => void;
  onStart: () => void;
  onRetry: () => void;
}) {
  const ready = Boolean(
    draft.vacancyTitle.trim() && draft.grade && draft.difficulty && draft.tone,
  );
  const tone = draft.tone === "blunt" ? "tone-blunt" : "tone-polite";

  return (
    <main className={`room setup ${tone}`}>
      <div className="setup-inner">
        <p className="kicker eyebrow">Кабинет</p>
        <input
          className="vacancy"
          value={draft.vacancyTitle}
          placeholder="Должность"
          aria-label="Должность"
          onChange={(event) => onChange({ vacancyTitle: event.target.value })}
        />
        <textarea
          className="brief"
          value={draft.vacancyBrief}
          placeholder="Описание, если есть"
          aria-label="Описание вакансии"
          onChange={(event) => onChange({ vacancyBrief: event.target.value })}
        />
        <div className="choices">
          {ROWS.map((row) => (
            <div className="choice" key={row.key} role="group" aria-label={row.label}>
              <p className="kicker">{row.label}</p>
              <div className="options">
                {row.options.map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={draft[row.key] === option}
                    onClick={() => onChange({ [row.key]: option })}
                  >
                    {optionLabel(row.key, option)}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <button className="start" type="button" disabled={!ready || pending} onClick={onStart}>
          Начать
        </button>
        {failed && (
          <p className="fail">
            Ответ не дошёл
            <button className="retry" type="button" onClick={onRetry}>
              Повторить ход
            </button>
          </p>
        )}
      </div>
    </main>
  );
}
