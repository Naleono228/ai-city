/**
 * Bottom-left floating live relay ticker showing active multi-agent task chains.
 */
export default function RelayTicker({
  pipelines = [],
  onFocusAgent,
  onOpenDossier,
}) {
  if (!pipelines || pipelines.length === 0) return null;

  return (
    <section className="paris-glass relay-ticker" aria-label="Активные эстафеты команд">
      <div className="relay-header">⚡ Командные эстафеты ({pipelines.length})</div>
      <div className="relay-list">
        {pipelines.slice(0, 3).map((pipe) => (
          <div key={pipe.task_id} className="relay-item">
            <div className="relay-title" title={pipe.title}>
              #{pipe.task_id} {pipe.title}
            </div>
            <div className="relay-steps">
              {(pipe.steps || []).map((st, idx) => {
                const shortName = st.agent_id ? st.agent_name : "Мэр";
                const clickable = st.agent_id != null;
                return (
                  <span key={`${st.key}-${idx}`} className="relay-step-wrap">
                    {idx > 0 && <span className="relay-arrow">→</span>}
                    {clickable ? (
                      <button
                        type="button"
                        className={`relay-chip ${st.status}`}
                        onClick={() => {
                          onFocusAgent?.(st.agent_id);
                          onOpenDossier?.(st.agent_id);
                        }}
                        title={`${st.label}: ${st.agent_name} (${st.building})`}
                      >
                        {st.status === "done" ? "✓ " : ""}
                        {shortName}
                      </button>
                    ) : (
                      <span className={`relay-chip ${st.status}`} title={st.label}>
                        {st.status === "done" ? "✓ " : ""}
                        {shortName}
                      </span>
                    )}
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
