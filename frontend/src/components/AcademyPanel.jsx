const STAND_TABS = [
  { idx: 0, short: "1 ЗНАНИЯ", title: "1 · ЗНАНИЯ" },
  { idx: 1, short: "2 ЗАДАЧА", title: "2 · ЗАДАЧА ИЗ ЖИЗНИ" },
  { idx: 2, short: "3 ЭКЗАМЕН", title: "3 · ЭКЗАМЕН (3/3)" },
  { idx: 3, short: "4 ПРОВЕРКА", title: "4 · ПРОВЕРКА" },
  { idx: 4, short: "5 ЗАЧЁТ", title: "5 · ✓ ЗАЧЁТ" },
];

/**
 * Academy control panel shown when viewing «Академия»: stand switcher,
 * daily LLM exam counter, stand details, and «Кто учится» two-color progress list.
 */
export default function AcademyPanel({
  academy,
  lessons = [],
  standIndex = 0,
  onChangeStand,
  onRunExam,
  onOpenDossier,
  isRunningExam = false,
}) {
  const daily = academy?.daily || { llm_exams_used: 0, limit: 6 };
  const used = daily.llm_exams_used ?? 0;
  const limit = daily.limit ?? 6;
  const waiting = academy?.waiting ?? 0;
  const active = academy?.active || [];
  const recent = academy?.recent || [];
  const learners = academy?.learners || [];
  const etalons = academy?.etalons || [];

  const activeExam = active.find((s) => s.stage === 3) || active[0] || recent[0] || null;
  const activeCheck = active.find((s) => s.stage === 4) || recent[0] || null;
  const passedRecent = recent.filter((s) => s.status === "passed");

  return (
    <aside className="paris-glass academy-panel" aria-label="Академия — кто учится">
      <div className="academy-header">
        <div>
          <h2 className="academy-title">🎓 Академия — кто учится</h2>
          <div className="academy-quota-row">
            <span>
              LLM-экзамены сегодня: <strong>{used}/{limit}</strong>
            </span>
            <span>Очередь: {waiting}</span>
          </div>
        </div>
        <button
          type="button"
          className="ctrl-btn primary active"
          disabled={used >= limit || isRunningExam}
          onClick={onRunExam}
          title={used >= limit ? "Дневной лимит LLM-экзаменов исчерпан" : "Запустить внеочередной экзамен"}
        >
          {isRunningExam ? "…" : "▶ Экзамен"}
        </button>
      </div>

      {/* 5-stand switcher with arrows & chips */}
      <div className="stand-switcher">
        <button
          type="button"
          className="stand-arrow-btn"
          onClick={() => onChangeStand?.((standIndex + 4) % 5)}
          title="Предыдущий стенд (←)"
        >
          ◀
        </button>
        <div className="stand-chips">
          {STAND_TABS.map((tab) => (
            <button
              key={tab.idx}
              type="button"
              className={`stand-chip ${standIndex === tab.idx ? "active" : ""}`}
              onClick={() => onChangeStand?.(tab.idx)}
            >
              {tab.short}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="stand-arrow-btn"
          onClick={() => onChangeStand?.((standIndex + 1) % 5)}
          title="Следующий стенд (→)"
        >
          ▶
        </button>
      </div>

      {/* Selected stand detail */}
      <div className="stand-detail-box">
        <div className="stand-detail-title">{STAND_TABS[standIndex]?.title}</div>

        {standIndex === 0 && (
          <div className="stand-detail-list">
            {etalons.slice(0, 4).map((et) => (
              <div key={et.id} className="stand-mini-row">
                <span className={et.kind === "good" ? "mark-ok" : "mark-bad"}>
                  {et.kind === "good" ? "✓" : "✕"}
                </span>
                <span>
                  <strong>{et.category}:</strong> {et.text}
                </span>
              </div>
            ))}
            {lessons.slice(0, 3).map((l) => (
              <div key={l.id} className="stand-mini-row rule">
                <span>📘</span>
                <span>{l.insight}</span>
              </div>
            ))}
          </div>
        )}

        {standIndex === 1 && (
          <div className="stand-detail-list">
            {[...active, ...recent].slice(0, 3).map((s) => (
              <div key={s.id} className="stand-mini-row">
                <span className={`case-tag ${s.case_tag === "Прошлая ошибка" ? "err" : ""}`}>
                  {s.case_tag}
                </span>
                <span>
                  <strong>{s.agent_name}:</strong> {s.case_text.slice(0, 120)}
                </span>
              </div>
            ))}
            {active.length === 0 && recent.length === 0 && (
              <div className="dossier-muted">Кейсы появятся после задач и поправок /rule.</div>
            )}
          </div>
        )}

        {standIndex === 2 && (
          <div className="stand-detail-list">
            {activeExam ? (
              <>
                <div className="stand-mini-row">
                  <strong>{activeExam.agent_name}</strong>
                  <span>— {activeExam.rule_text.slice(0, 95)}</span>
                </div>
                <div className="attempt-chips">
                  {[1, 2, 3].map((n) => {
                    const att = (activeExam.attempts || []).find((a) => a.n === n);
                    const cls = !att ? "wait" : att.ok ? "ok" : "bad";
                    const sym = !att ? "…" : att.ok ? "✓" : "✕";
                    return (
                      <span key={n} className={`attempt-chip ${cls}`} title={att?.note || "Ожидание"}>
                        {n} {sym} {att?.note ? `• ${att.note}` : ""}
                      </span>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="dossier-muted">Сейчас за столами экзаменов никого нет.</div>
            )}
          </div>
        )}

        {standIndex === 3 && (
          <div className="stand-detail-list">
            {activeCheck ? (
              <>
                <div className="stand-mini-row">
                  <span>Проверяющий: <strong>{activeCheck.reviewer_name || "Афина-01"}</strong></span>
                  <span>({activeCheck.agent_name})</span>
                </div>
                {(activeCheck.checklist || []).map((c) => (
                  <div key={c.key} className="stand-mini-row">
                    <span className={c.ok ? "mark-ok" : "mark-bad"}>{c.ok ? "✓" : "✕"}</span>
                    <span>
                      <strong>{c.label}:</strong> {c.detail}
                    </span>
                  </div>
                ))}
              </>
            ) : (
              <div className="dossier-muted">Ожидает отчётов на проверку.</div>
            )}
          </div>
        )}

        {standIndex === 4 && (
          <div className="stand-detail-list">
            {passedRecent.length === 0 ? (
              <div className="dossier-muted">Пока нет сданных зачётов 3/3.</div>
            ) : (
              passedRecent.slice(0, 4).map((s) => (
                <div key={s.id} className="stand-mini-row">
                  <span className="mark-ok">✓ ЗАЧЁТ</span>
                  <span>
                    <strong>{s.agent_name}</strong> (+25 XP) — {s.rule_text.slice(0, 85)}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Who is learning list with two-color progress bars */}
      <div className="learners-section-title">Кто учится</div>
      <div className="learners-list">
        {learners.length === 0 ? (
          <div className="dossier-muted">Нет активных или недавних курсов.</div>
        ) : (
          learners.map((lr) => {
            const solvedPct = Math.round(((lr.solved || 0) / 3) * 100);
            const greenPct = lr.passed ? 100 : lr.verified ? solvedPct : 0;
            return (
              <button
                key={lr.agent_id}
                type="button"
                className="learner-row"
                onClick={() => onOpenDossier?.(lr.agent_id)}
              >
                <div className="learner-top">
                  <span className="learner-name">
                    <i className="learner-dot" style={{ backgroundColor: lr.color || "#2563eb" }} />
                    <strong>{lr.name}</strong>
                    <small>{lr.role}</small>
                  </span>
                  <span className="learner-stage">Стенд {lr.stage}/5</span>
                </div>
                <div className="learner-bar-row">
                  <div className="learn-bar" title="Синий: решено попыток · Зелёный: проверено и сдано">
                    <div className="blue" style={{ width: `${solvedPct}%` }} />
                    <div className="green" style={{ width: `${greenPct}%` }} />
                  </div>
                  <span className="learner-score">{lr.solved}/3</span>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
