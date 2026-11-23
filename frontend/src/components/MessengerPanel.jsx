import { useEffect, useMemo, useRef, useState } from "react";
import { sendChatMessage } from "../api";

const CHANNELS = [
  "#все",
  "#академия",
  "#аналитика",
  "#контент",
  "#разработка",
  "#кафе",
];

/**
 * Right-hand collapsible real-time agent messenger with levels, Chief AI Mayor summaries,
 * clickable web source links, dossier trigger, and command/correction input.
 */
export default function MessengerPanel({
  isOpen,
  messages = [],
  agents = [],
  onClose,
  onFocusAgent,
  onOpenDossier,
  onCommandSent,
  onRollbackEvolution,
}) {
  const [activeChannel, setActiveChannel] = useState("#все");
  const [inputText, setInputText] = useState("");
  const [sending, setSending] = useState(false);
  const [errText, setErrText] = useState("");
  const listEndRef = useRef(null);

  const agentsById = useMemo(
    () => new Map(agents.map((a) => [a.id, a])),
    [agents]
  );

  const visibleMessages = useMemo(() => {
    if (activeChannel === "#все") return messages;
    return messages.filter((m) => m.channel === activeChannel);
  }, [messages, activeChannel]);

  useEffect(() => {
    if (isOpen && listEndRef.current) {
      listEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [visibleMessages.length, isOpen, activeChannel]);

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || sending) return;

    setSending(true);
    setErrText("");
    try {
      const res = await sendChatMessage({ channel: activeChannel, text: trimmed });
      setInputText("");
      onCommandSent?.(res);
    } catch (err) {
      setErrText(err.message || "Не удалось отправить команду");
    } finally {
      setSending(false);
    }
  }

  return (
    <aside className="paris-glass messenger-panel" aria-label="Мессенджер агентов">
      <div className="messenger-header">
        <div>
          <h2 className="messenger-title">Мессенджер агентов</h2>
          <span className="messenger-sub">Нажмите на имя — фокус в 3D и досье агента</span>
        </div>
        <button type="button" className="mini-close-btn" onClick={onClose} title="Свернуть">
          ✕
        </button>
      </div>

      <div className="channel-tabs" role="tablist" aria-label="Каналы чата">
        {CHANNELS.map((ch) => (
          <button
            key={ch}
            type="button"
            role="tab"
            aria-selected={activeChannel === ch}
            className={`channel-pill ${activeChannel === ch ? "active" : ""}`}
            onClick={() => setActiveChannel(ch)}
          >
            {ch}
          </button>
        ))}
      </div>

      <div className="messenger-messages">
        {visibleMessages.length === 0 ? (
          <div className="messenger-empty">
            В канале {activeChannel} пока нет сообщений. Напишите команду или поправку!
          </div>
        ) : (
          visibleMessages.map((msg) => {
            const isUser = msg.sender_name === "Вы";
            const isMayor = msg.origin === "mayor";
            const agentObj = msg.agent_id ? agentsById.get(msg.agent_id) : null;

            return (
              <div
                key={msg.id}
                className={`chat-bubble-row ${isUser ? "user" : isMayor ? "mayor" : "agent"}`}
              >
                <div className="chat-meta">
                  <span className="chat-sender-wrap">
                    {msg.agent_id ? (
                      <>
                        <button
                          type="button"
                          className="chat-agent-link"
                          style={{ color: msg.building_color || "#2563eb" }}
                          onClick={() => {
                            onFocusAgent?.(msg.agent_id);
                            onOpenDossier?.(msg.agent_id);
                          }}
                          title="Показать агента в 3D и открыть досье"
                        >
                          {msg.sender_name}
                        </button>
                        {agentObj && <span className="level-badge">Lv.{agentObj.level ?? 1}</span>}
                      </>
                    ) : (
                      <span className={isMayor ? "chat-mayor-name" : "chat-user-name"}>
                        {isMayor ? `👑 ${msg.sender_name}` : msg.sender_name}
                      </span>
                    )}
                    {msg.origin === "telegram" && (
                      <span className="origin-badge">📱 TG</span>
                    )}
                  </span>
                  <span className="chat-channel-tag">{msg.channel}</span>
                </div>

                <div className="chat-text">{msg.text}</div>

                {Array.isArray(msg.sources) && msg.sources.length > 0 && (
                  <div className="source-links-row">
                    {msg.sources.map((src, idx) => (
                      <a
                        key={idx}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="source-link-pill"
                        title={src.url}
                      >
                        🔗 {src.title || "Источник"}
                      </a>
                    ))}
                  </div>
                )}

                {msg.can_rollback && msg.evolution_id && (
                  <div style={{ marginTop: 6 }}>
                    <button
                      type="button"
                      className="rollback-inline-btn"
                      onClick={() => onRollbackEvolution?.(msg.evolution_id)}
                    >
                      ⏪ Откатить обновление
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
        <div ref={listEndRef} />
      </div>

      {errText && <div className="chat-error">{errText}</div>}

      <form className="messenger-form" onSubmit={handleSubmit}>
        <input
          type="text"
          className="messenger-input"
          placeholder={`Команда или «Запомни: ...» (${activeChannel})`}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          maxLength={350}
        />
        <button
          type="submit"
          className="messenger-send-btn"
          disabled={sending || !inputText.trim()}
        >
          {sending ? "..." : "Отправить"}
        </button>
      </form>
    </aside>
  );
}
