/**
 * 2D screen-space overlay of speech bubbles projected from 3D agent head positions.
 */
export default function SpeechBubblesOverlay({
  activeBubbles = [],
  showBubbles = true,
  bubbleElsRef,
}) {
  if (!showBubbles || activeBubbles.length === 0) return null;

  return (
    <div className="bubbles-overlay" aria-hidden="true">
      {activeBubbles.map((bubble) => (
        <div
          key={bubble.agentId}
          ref={(el) => {
            if (el) {
              bubbleElsRef.current[bubble.agentId] = el;
            } else {
              delete bubbleElsRef.current[bubble.agentId];
            }
          }}
          className="agent-speech-bubble"
          style={{
            borderColor: bubble.color || "#2563eb",
            opacity: 0,
          }}
        >
          <span
            className="bubble-sender"
            style={{ color: bubble.color || "#2563eb" }}
          >
            {bubble.senderName}
          </span>
          <span className="bubble-text">{bubble.text}</span>
        </div>
      ))}
    </div>
  );
}
