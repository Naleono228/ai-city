const KIND_ICONS = {
  thinking: "🧠",
  queue: "⏳",
  web: "🌐",
  coding: "⚡",
  done: "✅",
  learning: "📘",
  review: "🔎",
};

/**
 * 2D screen-space overlay of agent names, live status icons, and thin task progress bars.
 */
export default function AgentLabelsOverlay({
  agents = [],
  labelElsRef,
  onOpenDossier,
}) {
  if (!agents || agents.length === 0) return null;

  return (
    <div className="agent-labels-overlay" aria-hidden="false">
      {agents.map((agent) => {
        const icon = KIND_ICONS[agent.live_kind] || "";
        const hasProgress =
          agent.progress !== null &&
          agent.progress !== undefined &&
          !Number.isNaN(Number(agent.progress));
        const pct = hasProgress
          ? Math.round(Math.max(0, Math.min(1, Number(agent.progress))) * 100)
          : 0;

        return (
          <button
            key={agent.id}
            type="button"
            ref={(el) => {
              if (el) {
                labelElsRef.current[agent.id] = el;
              } else {
                delete labelElsRef.current[agent.id];
              }
            }}
            className={`agent-label ${agent.live_kind ? "active" : ""}`}
            style={{ opacity: 0 }}
            title={agent.live_status || `${agent.name} • ${agent.role}`}
            onClick={() => onOpenDossier?.(agent.id)}
          >
            <span className="agent-label-row">
              {icon ? (
                <span className="agent-label-icon">{icon}</span>
              ) : (
                <span
                  className="agent-label-dot"
                  style={{ backgroundColor: agent.color || "#2563eb" }}
                />
              )}
              <span className="agent-label-name">{agent.name}</span>
            </span>
            {hasProgress && (
              <span className="agent-label-bar">
                <i style={{ width: `${pct}%`, backgroundColor: agent.color || "#2563eb" }} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
