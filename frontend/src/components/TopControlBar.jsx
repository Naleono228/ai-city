import { useState } from "react";

const ATMOSPHERE_OPTIONS = [
  { id: "morning", icon: "🌤️", label: "Кибер-День" },
  { id: "sunset", icon: "🌆", label: "Неон-Закат" },
  { id: "night", icon: "🌃", label: "Кибер-Ночь" },
];

/**
 * Top frosted-glass Parisian control bar with counters, LLM queue status,
 * atmosphere switcher, quick navigation, speed/pause, Mayor Evolution, and Academy drawer.
 */
export default function TopControlBar({
  stats = {},
  buildings = [],
  lessons = [],
  evolutions = [],
  evolutionQuota = {},
  schedules = [],
  models = {},
  integrations = {},
  simulation = { speed: 1, paused: false },
  atmosphere = "morning",
  viewMode,
  showBubbles,
  isMessengerOpen,
  isEvolving = false,
  fpsElRef,
  error,
  onSelectOverview,
  onSelectBuilding,
  onChangeSpeed,
  onTogglePause,
  onToggleBubbles,
  onToggleMessenger,
  onRunEvolution,
  onRollbackEvolution,
  onRunScheduleNow,
  onChangeAtmosphere,
}) {
  const [academyOpen, setAcademyOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("rules");

  const activeBuildingId =
    viewMode?.type === "building" ? viewMode.buildingId : null;

  const q = models?.queue || {};
  const calls = q.calls_today || {};
  const queueTitle = `Очередь LLM: ${q.in_flight ?? 0}/${q.max_concurrent ?? 2} в работе, ждут ${q.waiting ?? 0} • Вызовов сегодня: Chat=${calls.chat ?? 0}, Mayor=${calls.mayor ?? 0}, Worker=${calls.worker ?? 0} (всего ${q.total_today ?? 0})`;

  return (
    <header className="top-hud-wrap">
      <div className="paris-glass top-control-bar">
        {/* Left: Brand + Live Status */}
        <div className="brand-group">
          <span className={`live-indicator ${error ? "offline" : ""}`} />
          <div className="brand-texts">
            <span className="brand-title">AI City • Paris</span>
            <span className="brand-sub">
              {error
                ? "Нет связи"
                : models?.provider === "openai"
                  ? "Web + OpenAI"
                  : models?.provider === "agy"
                    ? "Web + 3-Tier LLM"
                    : "Web Search"}
            </span>
          </div>
        </div>

        {/* Center: Compact Segmented District Navigation */}
        <nav className="nav-buildings-group" aria-label="Быстрый переход к зданиям">
          <button
            type="button"
            className={`nav-btn ${viewMode?.type === "city" ? "active" : ""}`}
            onClick={(e) => {
              e.currentTarget.blur();
              onSelectOverview();
            }}
            title="Общий вид города"
          >
            Город
          </button>
          {buildings.map((b) => (
            <button
              key={b.id}
              type="button"
              className={`nav-btn ${activeBuildingId === b.id ? "active" : ""}`}
              onClick={(e) => {
                e.currentTarget.blur();
                onSelectBuilding(b.id);
              }}
              title={b.name}
            >
              <span className="nav-dot" style={{ backgroundColor: b.color }} />
              <span>{b.name}</span>
            </button>
          ))}
        </nav>

        {/* Right: Unified Controls Cluster */}
        <div className="sim-controls-group">
          <div className="segmented-track" role="group" aria-label="Атмосфера Киберпанк-Парижа">
            {ATMOSPHERE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`seg-btn ${atmosphere === opt.id ? "active" : ""}`}
                onClick={() => onChangeAtmosphere?.(opt.id)}
                title={opt.label}
                aria-label={opt.label}
              >
                {opt.icon}
              </button>
            ))}
          </div>

          <span className="hud-divider" aria-hidden="true" />

          <div className="segmented-track" role="group" aria-label="Скорость симуляции">
            {[1, 2, 4].map((spd) => (
              <button
                key={spd}
                type="button"
                className={`seg-btn ${Number(simulation?.speed) === spd ? "active" : ""}`}
                onClick={() => onChangeSpeed(spd)}
                title={`Скорость ${spd}x`}
              >
                {spd}x
              </button>
            ))}
          </div>

          <span className="hud-divider" aria-hidden="true" />

          <button
            type="button"
            className={`ctrl-btn icon-only ${simulation?.paused ? "warning" : ""}`}
            onClick={onTogglePause}
            title={simulation?.paused ? "Продолжить симуляцию" : "Пауза симуляции"}
          >
            {simulation?.paused ? "▶" : "⏸"}
          </button>

          <button
            type="button"
            className={`ctrl-btn icon-only ${showBubbles ? "active" : ""}`}
            onClick={onToggleBubbles}
            title="Показывать облачка сообщений над головами агентов"
          >
            💬
          </button>

          <button
            type="button"
            className={`ctrl-btn icon-only ${isEvolving ? "active" : ""}`}
            disabled={isEvolving}
            onClick={onRunEvolution}
            title="Запустить практическую Git-эволюцию под контролем Главного ИИ-Мэра"
          >
            {isEvolving ? "⏳" : "🧬"}
          </button>

          <button
            type="button"
            className={`ctrl-btn primary ${isMessengerOpen ? "active" : ""}`}
            onClick={onToggleMessenger}
          >
            ✉ Чат
          </button>
        </div>
      </div>

      {/* Secondary Mini-Badges Strip */}
      <div className="hud-mini-badges" aria-label="Счётчики и статус">
        <div className="mini-badge" title="Решено задач">
          <span className="mini-badge-val" data-testid="tasks-done-count">
            {stats.tasks_done ?? 0}
          </span>
          <span className="mini-badge-lbl">задач</span>
        </div>
        <div className="mini-badge" title="Активных агентов">
          <span className="mini-badge-val">
            {stats.active_agents ?? 0}/{stats.total_agents ?? 35}
          </span>
          <span className="mini-badge-lbl">акт.</span>
        </div>
        <div className="mini-badge" title={queueTitle}>
          <span className="mini-badge-val">
            LLM {q.in_flight ?? 0}/{q.max_concurrent ?? 2}
          </span>
          <span className="mini-badge-lbl">⏳{q.waiting ?? 0}</span>
        </div>
        <button
          type="button"
          className={`mini-badge clickable ${academyOpen ? "active" : ""}`}
          onClick={() => setAcademyOpen((prev) => !prev)}
          title="Академия: правила, эволюция Мэра и расписание"
        >
          <span className="mini-badge-val">{stats.total_lessons ?? lessons.length}</span>
          <span className="mini-badge-lbl">правил ▾</span>
        </button>
        <div className="mini-badge fps-badge" title="Частота кадров 3D-сцены">
          <span className="mini-badge-val" ref={fpsElRef}>
            60 FPS
          </span>
        </div>
      </div>

      {/* Expandable 3-Tab Academy / Mayor / Scheduler Drawer */}
      {academyOpen && (
        <div className="paris-glass lessons-popover" aria-label="Панель Академии и Главного ИИ-Мэра">
          <div className="popover-header">
            <div className="popover-tabs">
              <button
                type="button"
                className={`popover-tab-btn ${activeTab === "rules" ? "active" : ""}`}
                onClick={() => setActiveTab("rules")}
              >
                Правила ({stats.total_lessons ?? lessons.length})
              </button>
              <button
                type="button"
                className={`popover-tab-btn ${activeTab === "evolutions" ? "active" : ""}`}
                onClick={() => setActiveTab("evolutions")}
              >
                Мэр ({evolutions.length})
              </button>
              <button
                type="button"
                className={`popover-tab-btn ${activeTab === "schedules" ? "active" : ""}`}
                onClick={() => setActiveTab("schedules")}
              >
                Расписание и Связь
              </button>
            </div>
            <button
              type="button"
              className="mini-close-btn"
              onClick={() => setAcademyOpen(false)}
            >
              ✕
            </button>
          </div>

          {activeTab === "rules" && (
            <div className="popover-list">
              {lessons.map((lesson) => (
                <div
                  key={lesson.id}
                  className="popover-lesson-item"
                  style={{ borderLeftColor: lesson.building_color || "#2563eb" }}
                >
                  <div className="popover-lesson-meta">
                    <span>
                      {lesson.agent_name} • {lesson.category || lesson.building_name}
                      {lesson.source === "user_correction" ? " • Поправка" : ""}
                    </span>
                    <span>{lesson.created_at}</span>
                  </div>
                  <p>{lesson.insight}</p>
                </div>
              ))}
            </div>
          )}

          {activeTab === "evolutions" && (
            <div className="popover-list">
              <div className="evo-quota-banner">
                <span>
                  Авто-лимит: {evolutionQuota.auto_used_today ?? 0}/{evolutionQuota.auto_max_daily ?? 2} в сутки
                </span>
                <span>Git: {evolutionQuota.current_commit || "не готов"}</span>
              </div>
              {evolutions.length === 0 ? (
                <div className="messenger-empty">
                  Пока нет циклов эволюции. Нажмите «🧬 Эволюция» в верхней панели.
                </div>
              ) : (
                evolutions.map((evo) => (
                  <div key={evo.id} className="popover-lesson-item" style={{ borderLeftColor: "#d97706" }}>
                    <div className="popover-lesson-meta">
                      <span>
                        {evo.branch_name} • <strong>{evo.status}</strong>
                      </span>
                      <span>{evo.created_at}</span>
                    </div>
                    <p>
                      <strong>{evo.title}</strong> — {evo.mayor_verdict}
                    </p>
                    {evo.can_rollback && (
                      <div style={{ marginTop: 6 }}>
                        <button
                          type="button"
                          className="rollback-inline-btn"
                          onClick={() => onRollbackEvolution(evo.id)}
                        >
                          ⏪ Откатить к {evo.prev_commit?.slice(0, 7)}
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === "schedules" && (
            <div className="popover-list">
              {schedules.map((sch) => (
                <div key={sch.id} className="popover-lesson-item" style={{ borderLeftColor: "#059669" }}>
                  <div className="popover-lesson-meta">
                    <span>
                      {sch.building_name} • {sch.schedule_time}
                    </span>
                    <button
                      type="button"
                      className="rollback-inline-btn"
                      onClick={() => onRunScheduleNow(sch.id)}
                    >
                      ▶ Запустить
                    </button>
                  </div>
                  <p>
                    <strong>{sch.name}</strong>: {sch.task_template}
                  </p>
                </div>
              ))}

              <div className="integrations-status-box">
                <div>
                  <strong>Интеграции и модели (.env):</strong>
                </div>
                <div className="integration-pills">
                  <span className="int-pill ok">Веб-поиск: {integrations.web_search || "live-open-web"}</span>
                  <span className={`int-pill ${models?.provider && models.provider !== "none" ? "ok" : "warn"}`}>
                    Провайдер: {models?.provider || (integrations.openai_configured ? "openai" : "fallback")}
                  </span>
                  <span className={`int-pill ${integrations.telegram_ready ? "ok" : "warn"}`}>
                    Telegram ({integrations.telegram_bot_username || "@naokiagentsbot"}):{" "}
                    {integrations.telegram_ready
                      ? `Подключён (@${integrations.telegram_admin_username || "naokillenoo"})`
                      : integrations.telegram_bot_configured
                        ? `Ждёт /start от @${integrations.telegram_admin_username || "naokillenoo"}`
                        : "Не задан токен"}
                  </span>
                </div>
                <div className="models-tier-list">
                  <span>💬 Chat/Router (Hydrogen Low): <code>{models?.chat_model || "gemini-4-hydrogen-low"}</code></span>
                  <span>👑 Мэр — план и проверка (Neon Extra High): <code>{models?.mayor_model || models?.task_model || "gemini-4-neon-xhigh"}</code></span>
                  <span>🛠 Агенты — исполнение (Hydrogen High): <code>{models?.worker_model || models?.code_fix_model || "gemini-4-hydrogen-high"}</code></span>
                  <span>⚡ Очередь LLM: <code>{q.in_flight ?? 0}/{q.max_concurrent ?? 2} в работе · ждут {q.waiting ?? 0} · вызовов сегодня {q.total_today ?? 0}</code></span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
