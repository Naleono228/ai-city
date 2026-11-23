import { useCallback, useEffect, useState } from "react";
import { createTask, fetchAgentDossier } from "../api";

const STATUS_ICONS = {
  thinking: "🧠",
  queue: "⏳",
  web: "🌐",
  coding: "⚡",
  done: "✅",
  learning: "📘",
  review: "🔎",
};

/**
 * Interactive specialist dossier card with XP bar, recent tasks, learned rules,
 * Academy history, 3D focus button, and direct task assignment.
 */
export default function AgentDossier({
  agentId,
  onClose,
  onFocusAgent,
  onTaskCreated,
}) {
  const [dossier, setDossier] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [taskTitle, setTaskTitle] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadDossier = useCallback(async (signal) => {
    if (!agentId) return;
    try {
      const data = await fetchAgentDossier(agentId, signal);
      setDossier(data);
      setError("");
    } catch (err) {
      if (err.name !== "AbortError") {
        setError(err.message || "Ошибка загрузки досье");
      }
    } finally {
      setLoading(false);
    }
  }, [agentId]);

  useEffect(() => {
    if (!agentId) return undefined;
    setLoading(true);
    setShowTaskForm(false);
    setTaskTitle("");
    const controller = new AbortController();
    loadDossier(controller.signal);
    const timer = setInterval(() => loadDossier(), 5000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [agentId, loadDossier]);

  if (!agentId) return null;

  const ag = dossier?.agent;
  const xpIn = dossier?.xp_in_level ?? 0;
  const xpNext = dossier?.next_level_xp ?? 100;
  const xpPct = Math.round(Math.min(100, (xpIn / Math.max(1, xpNext)) * 100));

  async function handleAssignTask(e) {
    e.preventDefault();
    const clean = taskTitle.trim();
    if (!clean || !ag || submitting) return;
    setSubmitting(true);
    try {
      await createTask({ title: clean, assigned_agent_id: ag.id });
      setTaskTitle("");
      setShowTaskForm(false);
      onTaskCreated?.(`Задача передана ${ag.name}`);
      await loadDossier();
    } catch (err) {
      setError(err.message || "Не удалось назначить задачу");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="dossier-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Досье агента">
      <section className="paris-glass dossier-card" onClick={(e) => e.stopPropagation()}>
        <div className="dossier-header">
          <div className="dossier-title-wrap">
            <span
              className="dossier-dot"
              style={{ backgroundColor: ag?.color || "#2563eb" }}
            />
            <div>
              <h2 className="dossier-name">
                {ag ? ag.name : `Агент #${agentId}`}
              </h2>
              <div className="dossier-sub">
                {ag ? `${ag.role} • ${ag.building_name}` : "Загрузка…"}
              </div>
            </div>
          </div>
          <button type="button" className="mini-close-btn" onClick={onClose} title="Закрыть">
            ✕
          </button>
        </div>

        {loading && !dossier && <div className="dossier-empty">Загружаю досье…</div>}
        {error && <div className="chat-error">{error}</div>}

        {ag && (
          <>
            <div className="dossier-status-row">
              <span className="dossier-status-pill">
                {STATUS_ICONS[ag.live_kind] || "•"} {ag.live_status || `Статус: ${ag.status}`}
              </span>
              <span className="dossier-tasks-pill">Задач: {ag.tasks_done}</span>
            </div>

            <div className="dossier-xp-box">
              <div className="dossier-xp-meta">
                <strong>Уровень Lv.{ag.level}</strong>
                <span>{xpIn}/{xpNext} XP (всего {ag.xp} XP)</span>
              </div>
              <div className="dossier-xp-track">
                <div
                  className="dossier-xp-fill"
                  style={{ width: `${xpPct}%`, backgroundColor: ag.color || "#2563eb" }}
                />
              </div>
            </div>

            {ag.current_task && (
              <div className="dossier-current-task">
                <strong>В работе:</strong> {ag.current_task.title}
              </div>
            )}

            <div className="dossier-actions">
              <button
                type="button"
                className="ctrl-btn primary active"
                onClick={() => setShowTaskForm((prev) => !prev)}
              >
                🎯 Дать задачу этому агенту
              </button>
              <button
                type="button"
                className="ctrl-btn"
                onClick={() => onFocusAgent?.(ag.id)}
              >
                📍 Показать в 3D
              </button>
            </div>

            {showTaskForm && (
              <form className="dossier-task-form" onSubmit={handleAssignTask}>
                <input
                  type="text"
                  className="messenger-input"
                  placeholder={`Поручить задачу для ${ag.name}…`}
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  maxLength={280}
                  autoFocus
                />
                <button
                  type="submit"
                  className="messenger-send-btn"
                  disabled={submitting || !taskTitle.trim()}
                >
                  {submitting ? "…" : "Отправить"}
                </button>
              </form>
            )}

            <div className="dossier-scroll">
              <div className="dossier-section">
                <h3>Последние задачи</h3>
                {(dossier.recent_tasks || []).length === 0 ? (
                  <p className="dossier-muted">Пока нет назначенных задач.</p>
                ) : (
                  dossier.recent_tasks.slice(0, 5).map((t) => (
                    <div key={t.id} className="dossier-item">
                      <div className="dossier-item-head">
                        <span>
                          {t.verdict === "fail" || t.verdict === "error"
                            ? "✕"
                            : t.status === "done"
                              ? "✓"
                              : "⏳"}{" "}
                          <strong>{t.title}</strong>
                        </span>
                      </div>
                      {t.result_excerpt && (
                        <p className="dossier-excerpt">{t.result_excerpt}</p>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="dossier-section">
                <h3>Выученные правила</h3>
                {(dossier.learned_rules || []).length === 0 ? (
                  <p className="dossier-muted">Пока нет зафиксированных правил.</p>
                ) : (
                  dossier.learned_rules.slice(0, 8).map((r) => (
                    <div key={`${r.via}-${r.lesson_id}`} className="dossier-item">
                      <div className="dossier-item-head">
                        <span className={`dossier-badge ${r.via === "academy" ? "acad" : "auth"}`}>
                          {r.via === "academy" ? "Академия" : "Автор"}
                        </span>
                        <span className="dossier-muted">{r.category}</span>
                      </div>
                      <p className="dossier-excerpt">{r.insight}</p>
                    </div>
                  ))
                )}
              </div>

              <div className="dossier-section">
                <h3>Академия</h3>
                {(dossier.academy || []).length === 0 ? (
                  <p className="dossier-muted">Экзамены ещё не проходил.</p>
                ) : (
                  dossier.academy.map((s) => (
                    <div key={s.id} className="dossier-item compact">
                      <span>
                        {s.status === "passed" ? "✓ Зачёт" : s.status === "failed" ? "✕ Незачёт" : "📘 Курс"}{" "}
                        ({s.solved}/3) • {s.case_tag}
                      </span>
                      <span className="dossier-muted">Стенд {s.stage}/5</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
