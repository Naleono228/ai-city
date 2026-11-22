import { Component, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchCityState,
  rollbackEvolution,
  runScheduleNow,
  triggerEvolution,
  updateSimulationControl,
} from "./api";
import CityScene from "./components/CityScene";
import TopControlBar from "./components/TopControlBar";
import MessengerPanel from "./components/MessengerPanel";
import SpeechBubblesOverlay from "./components/SpeechBubblesOverlay";
import BuildingExitBar from "./components/BuildingExitBar";

class SceneErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || "Ошибка WebGL-рендеринга" };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="canvas-fallback">
          <div className="paris-glass" style={{ padding: 24, maxWidth: 460 }}>
            <h3>Не удалось инициализировать 3D-сцену</h3>
            <p>{this.state.message}</p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [cityState, setCityState] = useState({
    mode: "live-web",
    simulation: { speed: 1, paused: false },
    stats: {},
    buildings: [],
    agents: [],
    tasks: [],
    lessons: [],
    messages: [],
    evolutions: [],
    evolution_quota: {},
    schedules: [],
    models: {},
    integrations: {},
    logs: [],
  });
  const [error, setError] = useState(null);
  const [viewMode, setViewMode] = useState({ type: "city", nonce: 0 });
  const [selectedAgentId, setSelectedAgentId] = useState(null);
  const [showBubbles, setShowBubbles] = useState(true);
  const [isMessengerOpen, setIsMessengerOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth > 900 : true
  );
  const [isEvolving, setIsEvolving] = useState(false);
  const [toast, setToast] = useState("");
  const [activeBubbles, setActiveBubbles] = useState([]);

  const viewNonceRef = useRef(0);
  const agentPositionsRef = useRef(new Map());
  const bubbleElsRef = useRef({});
  const fpsElRef = useRef(null);
  const inFlightRef = useRef(false);
  const seenMsgIdsRef = useRef(new Set());
  const seededInitialBubblesRef = useRef(false);

  const syncSpeechBubbles = useCallback((data) => {
    const msgs = data?.messages || [];
    const agentsById = new Map((data?.agents || []).map((a) => [a.id, a]));
    const now = Date.now();

    if (!seededInitialBubblesRef.current) {
      seededInitialBubblesRef.current = true;
      msgs.forEach((m) => seenMsgIdsRef.current.add(m.id));

      const starter = [];
      const seenAgents = new Set();
      for (let i = msgs.length - 1; i >= 0 && starter.length < 2; i -= 1) {
        const m = msgs[i];
        if (m.agent_id && !seenAgents.has(m.agent_id)) {
          seenAgents.add(m.agent_id);
          const ag = agentsById.get(m.agent_id);
          starter.push({
            agentId: m.agent_id,
            senderName: m.sender_name,
            color: m.building_color || ag?.color || "#2563eb",
            text: m.text,
            expiresAt: now + 9000,
          });
        }
      }
      if (starter.length > 0) {
        setActiveBubbles(starter);
      }
      return;
    }

    const freshBubbles = [];
    for (const m of msgs) {
      if (seenMsgIdsRef.current.has(m.id)) continue;
      seenMsgIdsRef.current.add(m.id);
      if (m.agent_id) {
        const ag = agentsById.get(m.agent_id);
        freshBubbles.push({
          agentId: m.agent_id,
          senderName: m.sender_name,
          color: m.building_color || ag?.color || "#2563eb",
          text: m.text,
          expiresAt: now + 8000,
        });
      }
    }

    if (freshBubbles.length > 0) {
      setActiveBubbles((prev) => {
        const byAgent = new Map(prev.map((b) => [b.agentId, b]));
        for (const nb of freshBubbles) {
          byAgent.set(nb.agentId, nb);
        }
        return Array.from(byAgent.values())
          .sort((a, b) => b.expiresAt - a.expiresAt)
          .slice(0, 5);
      });
    }
  }, []);

  const loadState = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const data = await fetchCityState();
      setCityState(data);
      syncSpeechBubbles(data);
      setError(null);
    } catch (err) {
      setError(err?.message || "Нет связи с сервером");
    } finally {
      inFlightRef.current = false;
    }
  }, [syncSpeechBubbles]);

  useEffect(() => {
    loadState();
    const timer = setInterval(loadState, 2000);
    return () => clearInterval(timer);
  }, [loadState]);

  useEffect(() => {
    const prune = setInterval(() => {
      const now = Date.now();
      setActiveBubbles((prev) => {
        const next = prev.filter((b) => b.expiresAt > now);
        return next.length === prev.length ? prev : next;
      });
    }, 1000);
    return () => clearInterval(prune);
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(""), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  // Combine live web/code action bubbles (e.g. «🌐 Ищет в сети...») with recent messenger bubbles
  const displayBubbles = useMemo(() => {
    const byAgent = new Map();
    for (const ag of cityState.agents || []) {
      if (ag.live_status) {
        byAgent.set(ag.id, {
          agentId: ag.id,
          senderName: `${ag.name} • Lv.${ag.level ?? 1}`,
          color: ag.color || "#2563eb",
          text: ag.live_status,
        });
      }
    }
    for (const b of activeBubbles) {
      if (!byAgent.has(b.agentId)) {
        byAgent.set(b.agentId, b);
      }
    }
    return Array.from(byAgent.values()).slice(0, 6);
  }, [cityState.agents, activeBubbles]);

  const handleExitToCity = useCallback(() => {
    viewNonceRef.current += 1;
    setViewMode({ type: "city", nonce: viewNonceRef.current });
    setSelectedAgentId(null);
  }, []);

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === "Escape") {
        handleExitToCity();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleExitToCity]);

  const handleSelectBuilding = useCallback((buildingId) => {
    viewNonceRef.current += 1;
    setSelectedAgentId(null);
    setViewMode({ type: "building", buildingId, nonce: viewNonceRef.current });
  }, []);

  const handleFocusAgent = useCallback(
    (agentOrId) => {
      const agentId = typeof agentOrId === "object" ? agentOrId.id : agentOrId;
      const agent = cityState.agents?.find((a) => a.id === agentId);
      const pos = agentPositionsRef.current.get(agentId);
      let cutawayBuildingId = null;

      if (agent) {
        const targetB = cityState.buildings?.find(
          (b) => b.id === (agent.target_building_id || agent.building_id)
        );
        if (targetB && pos) {
          const dist = Math.hypot(pos.x - targetB.x, pos.z - targetB.z);
          if (dist < 9.5) {
            cutawayBuildingId = targetB.id;
          }
        } else if (targetB) {
          cutawayBuildingId = targetB.id;
        }
      }

      viewNonceRef.current += 1;
      setSelectedAgentId(agentId);
      setViewMode({
        type: "agent",
        agentId,
        buildingId: cutawayBuildingId,
        nonce: viewNonceRef.current,
      });
    },
    [cityState.agents, cityState.buildings]
  );

  const handleChangeSpeed = useCallback(
    async (newSpeed) => {
      setCityState((prev) => ({
        ...prev,
        simulation: { ...prev.simulation, speed: newSpeed },
      }));
      try {
        await updateSimulationControl({
          speed: newSpeed,
          paused: cityState.simulation?.paused ?? false,
        });
      } catch (err) {
        setError(err.message);
      }
    },
    [cityState.simulation?.paused]
  );

  const handleTogglePause = useCallback(async () => {
    const nextPaused = !(cityState.simulation?.paused ?? false);
    setCityState((prev) => ({
      ...prev,
      simulation: { ...prev.simulation, paused: nextPaused },
    }));
    try {
      await updateSimulationControl({
        speed: cityState.simulation?.speed ?? 1,
        paused: nextPaused,
      });
    } catch (err) {
      setError(err.message);
    }
  }, [cityState.simulation]);

  const handleRunEvolution = useCallback(async () => {
    if (isEvolving) return;
    setIsEvolving(true);
    setToast("Запуск Git-эволюции и проверки сборки под контролем Мэра…");
    try {
      const data = await triggerEvolution();
      const evo = data?.evolution || {};
      setToast(`Главный ИИ-Мэр: ${evo.title || "Эволюция"} (${evo.status || "готово"})`);
      await loadState();
    } catch (err) {
      setToast(err.message || "Ошибка запуска эволюции");
    } finally {
      setIsEvolving(false);
    }
  }, [isEvolving, loadState]);

  const handleRollbackEvolution = useCallback(
    async (evoId) => {
      try {
        const res = await rollbackEvolution(evoId);
        setToast(res.message || "Откат выполнен");
        await loadState();
      } catch (err) {
        setToast(err.message || "Ошибка отката");
      }
    },
    [loadState]
  );

  const handleRunScheduleNow = useCallback(
    async (scheduleId) => {
      try {
        const res = await runScheduleNow(scheduleId);
        setToast(`Запущено: ${res.schedule}`);
        await loadState();
      } catch (err) {
        setToast(err.message || "Ошибка запуска расписания");
      }
    },
    [loadState]
  );

  const activeBuilding =
    viewMode.type === "building"
      ? cityState.buildings?.find((b) => b.id === viewMode.buildingId)
      : null;

  const focusedAgent =
    viewMode.type === "agent"
      ? cityState.agents?.find((a) => a.id === viewMode.agentId)
      : null;

  return (
    <main className="app-root">
      <SceneErrorBoundary>
        <CityScene
          buildings={cityState.buildings}
          agents={cityState.agents}
          simulation={cityState.simulation}
          viewMode={viewMode}
          selectedAgentId={selectedAgentId}
          activeBubbles={displayBubbles}
          showBubbles={showBubbles}
          isMessengerOpen={isMessengerOpen}
          agentPositionsRef={agentPositionsRef}
          bubbleElsRef={bubbleElsRef}
          fpsElRef={fpsElRef}
          onSelectBuilding={handleSelectBuilding}
          onSelectAgent={handleFocusAgent}
        />
      </SceneErrorBoundary>

      <SpeechBubblesOverlay
        activeBubbles={displayBubbles}
        showBubbles={showBubbles}
        bubbleElsRef={bubbleElsRef}
      />

      <TopControlBar
        stats={cityState.stats}
        buildings={cityState.buildings}
        lessons={cityState.lessons}
        evolutions={cityState.evolutions}
        evolutionQuota={cityState.evolution_quota}
        schedules={cityState.schedules}
        models={cityState.models}
        integrations={cityState.integrations}
        simulation={cityState.simulation}
        viewMode={viewMode}
        showBubbles={showBubbles}
        isMessengerOpen={isMessengerOpen}
        isEvolving={isEvolving}
        fpsElRef={fpsElRef}
        error={error}
        onSelectOverview={handleExitToCity}
        onSelectBuilding={handleSelectBuilding}
        onChangeSpeed={handleChangeSpeed}
        onTogglePause={handleTogglePause}
        onToggleBubbles={() => setShowBubbles((prev) => !prev)}
        onToggleMessenger={() => setIsMessengerOpen((prev) => !prev)}
        onRunEvolution={handleRunEvolution}
        onRollbackEvolution={handleRollbackEvolution}
        onRunScheduleNow={handleRunScheduleNow}
      />

      <MessengerPanel
        isOpen={isMessengerOpen}
        messages={cityState.messages}
        agents={cityState.agents}
        onClose={() => setIsMessengerOpen(false)}
        onFocusAgent={handleFocusAgent}
        onCommandSent={() => loadState()}
        onRollbackEvolution={handleRollbackEvolution}
      />

      <BuildingExitBar
        viewMode={viewMode}
        building={activeBuilding}
        agent={focusedAgent}
        onExit={handleExitToCity}
      />

      {toast && <div className="toast-banner">{toast}</div>}
    </main>
  );
}
