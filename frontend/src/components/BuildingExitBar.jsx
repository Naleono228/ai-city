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
            <div>
              <strong>{building.name} — Интерьер (Cutaway)</strong>
              <span className="exit-sub">
                Агентов: {building.total_agents} ({building.active_agents} в работе) • Выполнено задач: {building.tasks_done}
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
            <div>
              <strong>
                {agent.name} ({agent.role}) • Lv.{agent.level ?? 1} ({agent.xp ?? 0} XP)
              </strong>
              <span className="exit-sub">
                {agent.target_building_name} • {agent.live_status || `Статус: ${agent.status}`}
                {agent.current_task ? ` • Цель: «${agent.current_task.title}»` : ""}
              </span>
            </div>
          </>
        )}
      </div>

      <button type="button" className="exit-btn" onClick={onExit}>
        ← Выйти (Esc)
      </button>
    </div>
  );
}
