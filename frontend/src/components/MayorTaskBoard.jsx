import { useState } from "react";
import { getCyberAccent } from "../scene/sharedAssets";

/**
 * Glassmorphism modal «Доска задач Мэра» opened when clicking the Central Brain tower.
 * Displays 3 columns: В работе, Ждёт решения (Accept/Rollback evolutions), and Готово сегодня.
 */
export default function MayorTaskBoard({
  isOpen,
  stats = {},
  tasks = [],
  pipelines = [],
  evolutions = [],
  isEvolving = false,
  onClose,
  onFocusAgent,
  onRunEvolution,
  onRollbackEvolution,
}) {
  const [acceptedIds, setAcceptedIds] = useState(() => new Set());

  if (!isOpen) return null;

  const activeTasks = tasks.filter((t) => t.status !== "done");
  const doneTasks = tasks.filter((t) => t.status === "done").slice(0, 10);
  const activeItems = pipelines.length > 0 ? pipelines : activeTasks;
  const pendingDecisions = evolutions.slice(0, 8);

  const handleAccept = (evoId) => {
    setAcceptedIds((prev) => {
      const next = new Set(prev);
      next.add(evoId);
      return next;
    });
  };

  return (
    <div
      className="dossier-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Доска задач Мэра"
    >
      <section className="paris-glass mayor-board-card" onClick={(e) => e.stopPropagation()}>
        <header className="mayor-board-header">
          <div className="mayor-board-title-wrap">
            <span className="mayor-core-dot" />
            <div>
              <h2 className="mayor-board-title">🧠 МЭР • ЦЕНТРАЛЬНЫЙ МОЗГ — Доска задач</h2>
              <div className="mayor-board-sub">
                Агентов: {stats.active_agents ?? 0}/{stats.total_agents ?? 35} · Правил:{" "}
                {stats.total_lessons ?? 0} · Выполнено: {stats.tasks_done ?? 0}
              </div>
            </div>
          </div>
          <div className="mayor-board-head-actions">
            <button
              type="button"
              className="ctrl-btn primary active"
              disabled={isEvolving}
              onClick={onRunEvolution}
            >
              {isEvolving ? "⏳ Проверка..." : "🧬 Новая эволюция"}
            </button>
            <button type="button" className="mini-close-btn" onClick={onClose} title="Закрыть (Esc)">
              ✕
            </button>
          </div>
        </header>

        <div className="mayor-board-grid">
          {/* Column 1: В работе */}
          <div className="mayor-board-col">
            <div className="mayor-col-head">
              <span>⚡ В работе</span>
              <span className="mayor-col-cnt">{activeItems.length}</span>
            </div>
            <div className="mayor-col-list">
              {activeItems.length === 0 ? (
                <div className="mayor-col-empty">Сейчас нет активных эстафет.</div>
              ) : (
                activeItems.map((item) => {
                  const dept = item.department || item.building_name || "Академия";
                  const col = getCyberAccent(dept, item.color || "#22d3ee");
                  const progPct = Math.round((item.progress ?? 0.35) * 100);
                  const activeStep = Array.isArray(item.steps)
                    ? item.steps.find((s) => s.status === "in_progress") || item.steps[0]
                    : null;
                  const agentId = activeStep?.agent_id ?? item.assigned_agent_id;
                  const agentName = activeStep?.agent_name ?? item.agent_name;

                  return (
                    <div key={item.task_id ?? item.id} className="mayor-card-item">
                      <div className="mayor-card-top">
                        <span className="mayor-dept-badge" style={{ color: col, borderColor: col }}>
                          {dept}
                        </span>
                        <span className="mayor-prog-txt">{progPct}%</span>
                      </div>
                      <div className="mayor-card-title">{item.title}</div>
                      <div className="mayor-prog-track">
                        <div
                          className="mayor-prog-fill"
                          style={{ width: `${Math.max(8, progPct)}%`, backgroundColor: col }}
                        />
                      </div>
                      {agentName && (
                        <button
                          type="button"
                          className="mayor-agent-chip"
                          onClick={() => {
                            if (agentId) {
                              onClose?.();
                              onFocusAgent?.(agentId, true);
                            }
                          }}
                        >
                          👤 {agentName}
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Column 2: Ждёт решения (Эволюции / правки) */}
          <div className="mayor-board-col">
            <div className="mayor-col-head">
              <span>⚖️ Ждёт решения</span>
              <span className="mayor-col-cnt">{pendingDecisions.length}</span>
            </div>
            <div className="mayor-col-list">
              {pendingDecisions.length === 0 ? (
                <div className="mayor-col-empty">
                  Пока нет предложений Эволюции. Запустите «🧬 Новая эволюция».
                </div>
              ) : (
                pendingDecisions.map((evo) => {
                  const isAccepted = acceptedIds.has(evo.id);
                  return (
                    <div key={evo.id} className="mayor-card-item">
                      <div className="mayor-card-top">
                        <span
                          className={`mayor-status-pill ${
                            evo.status === "merged" ? "ok" : "warn"
                          }`}
                        >
                          {isAccepted ? "Принято ✓" : evo.status}
                        </span>
                        <span className="mayor-date-txt">{evo.created_at}</span>
                      </div>
                      <div className="mayor-card-title">{evo.title}</div>
                      <p className="mayor-card-desc">
                        {evo.mayor_verdict || evo.summary || "Ожидает подтверждения владельца."}
                      </p>
                      <div className="mayor-card-actions">
                        <button
                          type="button"
                          className={`mayor-act-btn accept ${isAccepted ? "done" : ""}`}
                          disabled={isAccepted}
                          onClick={() => handleAccept(evo.id)}
                        >
                          {isAccepted ? "✓ Принято" : "✓ Принять"}
                        </button>
                        {evo.can_rollback && (
                          <button
                            type="button"
                            className="mayor-act-btn rollback"
                            onClick={() => onRollbackEvolution?.(evo.id)}
                          >
                            ⏪ Откатить
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Column 3: Готово сегодня */}
          <div className="mayor-board-col">
            <div className="mayor-col-head">
              <span>✅ Готово сегодня</span>
              <span className="mayor-col-cnt">{doneTasks.length}</span>
            </div>
            <div className="mayor-col-list">
              {doneTasks.length === 0 ? (
                <div className="mayor-col-empty">Завершённых задач пока нет.</div>
              ) : (
                doneTasks.map((t) => {
                  const dept = t.building_name || "Город";
                  const col = getCyberAccent(dept);
                  const ok = t.verdict === "ok";
                  return (
                    <div key={t.id} className="mayor-card-item">
                      <div className="mayor-card-top">
                        <span className="mayor-dept-badge" style={{ color: col, borderColor: col }}>
                          {dept}
                        </span>
                        <span className={`mayor-verdict-pill ${ok ? "ok" : "fail"}`}>
                          {ok ? "OK" : t.verdict || "DONE"}
                        </span>
                      </div>
                      <div className="mayor-card-title">{t.title}</div>
                      {t.result && <p className="mayor-card-desc">{t.result.slice(0, 125)}</p>}
                      {t.agent_name && <div className="mayor-date-txt">Исполнитель: {t.agent_name}</div>}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
