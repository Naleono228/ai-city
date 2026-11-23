/**
 * Bottom contextual bar shown when inspecting a building interior (cutaway) or tracking an agent.
 */
export default function BuildingExitBar({
  viewMode,
  building,
  agent,
  onExit,
}) {
  if (!viewMode || viewMode.type === "city") return null;

  return (
    <div className="paris-glass exit-bar" role="region" aria-label="Навигация внутри объекта">
      <div className="exit-bar-info">
        {viewMode.type === "building" && building && (
          <>
            <span
              className="exit-color-pill"
              style={{ backgroundColor: building.color }}
            />
            <div className="exit-text-stack">
              <div className="exit-title-row">
                <strong>{building.name}</strong>
                <span className="exit-meta-pill">Интерьер</span>
              </div>
              <span className="exit-sub">
                Агентов: {building.total_agents} ({building.active_agents} в работе) · Задач: {building.tasks_done}
              </span>
            </div>
          </>
        )}

        {viewMode.type === "agent" && agent && (
          <>
            <span
              className="exit-color-pill"
              style={{ backgroundColor: agent.color || "#2563eb" }}
            />
            <div className="exit-text-stack">
              <div className="exit-title-row">
                <strong>{agent.name}</strong>
                <span className="exit-meta-pill">Lv.{agent.level ?? 1} · {agent.xp ?? 0} XP</span>
                <span className="exit-role-txt">{agent.role}</span>
              </div>
              <span className="exit-sub">
                {agent.target_building_name} · {agent.live_status || `Статус: ${agent.status}`}
                {agent.current_task ? ` · «${agent.current_task.title}»` : ""}
              </span>
            </div>
          </>
        )}
      </div>

      <button type="button" className="exit-btn" onClick={onExit}>
        ← Обзор (Esc)
      </button>
    </div>
  );
}
