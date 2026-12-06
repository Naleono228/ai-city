import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowUp,
  AudioLines,
  Bot,
  BrainCircuit,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Cpu,
  Dna,
  Gamepad2,
  Globe,
  HardDrive,
  Loader2,
  Lock,
  MemoryStick,
  MessageCircle,
  MessageSquare,
  Mic,
  Monitor,
  Moon,
  Newspaper,
  Play,
  RefreshCw,
  RotateCcw,
  Scale,
  Sparkles,
  Square,
  Users,
  Volume2,
  X,
  Zap,
} from "lucide-react";
import {
  fetchCityState,
  fetchMobilePcStatus,
  mobileScreenshotUrl,
  rollbackEvolution,
  runMobilePcCommand,
  sendMobileJarvis,
  triggerEvolution,
} from "../api";
import "./mobile.css";

const DISTRICT_COLORS = {
  "Академия": "#22d3ee",
  "Аналитика": "#a855f7",
  "Контент-Завод": "#ec4899",
  "Разработка": "#10b981",
  "Кафе": "#f59e0b",
};

const SILENT_WAV =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

const APP_ICONS = {
  gamepad: Gamepad2,
  message: MessageCircle,
  globe: Globe,
  code: Code2,
  bot: Bot,
};

const QUICK_APPS = [
  { label: "Игровой режим", action: "gaming_mode", target: "", icon: "gamepad" },
  { label: "Steam", action: "launch_app", target: "steam", icon: "gamepad" },
  { label: "Discord", action: "launch_app", target: "discord", icon: "message" },
  { label: "Chrome", action: "launch_app", target: "chrome", icon: "globe" },
  { label: "VS Code", action: "launch_app", target: "vscode", icon: "code" },
  { label: "Antigravity", action: "launch_app", target: "antigravity", icon: "bot" },
];

const HERO_QUICK_COMMANDS = [
  { label: "Статус ПК", icon: Cpu, type: "chat", prompt: "Статус ПК" },
  { label: "Скриншот", icon: Camera, type: "chat", prompt: "Сделай скриншот экрана" },
  {
    label: "Свежие новости ИИ",
    icon: Newspaper,
    type: "chat",
    prompt: "Собери свежие новости ИИ за последние сутки",
  },
  {
    label: "Сон ПК",
    icon: Moon,
    type: "pc",
    action: "sleep",
    confirm: "Перевести ПК в спящий режим?",
  },
];

function pickRecorderMimeType() {
  if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) {
    return "";
  }
  const candidates = [
    "audio/mp4;codecs=mp4a.40.2",
    "audio/mp4",
    "audio/aac",
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
  ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = String(reader.result || "");
      const idx = res.indexOf(",");
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(new Error("Не удалось прочитать аудиозапись"));
    reader.readAsDataURL(blob);
  });
}

export default function MobileApp() {
  const [activeTab, setActiveTab] = useState("naoki");
  const [toast, setToast] = useState("");

  // Tab 1: Naoki Voice & Chat state (starts empty to show hero orb + chips)
  const [chatLog, setChatLog] = useState([]);
  const [inputText, setInputText] = useState("");
  const [wantAudio, setWantAudio] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [isSending, setIsSending] = useState(false);

  // Tab 2: PC Remote state
  const [pcStatus, setPcStatus] = useState(null);
  const [pcLoading, setPcLoading] = useState(false);
  const [shotNonce, setShotNonce] = useState(null);
  const [shotLoading, setShotLoading] = useState(false);
  const [shotError, setShotError] = useState("");
  const [lightboxUrl, setLightboxUrl] = useState("");

  // Tab 3: City & Mayor Board state
  const [cityState, setCityState] = useState({
    stats: {},
    buildings: [],
    tasks: [],
    pipelines: [],
    evolutions: [],
  });
  const [acceptedIds, setAcceptedIds] = useState(() => new Set());
  const [isEvolving, setIsEvolving] = useState(false);

  const audioRef = useRef(null);
  const feedEndRef = useRef(null);
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const pressStartRef = useRef(0);
  const wasRecordingOnDownRef = useRef(false);
  const pcReqIdRef = useRef(0);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(""), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatLog.length, activeTab, isSending]);

  const loadCity = useCallback(async () => {
    try {
      const data = await fetchCityState();
      setCityState(data);
    } catch {
      // ignore background poll failures
    }
  }, []);

  const loadPcStatus = useCallback(async ({ retries = 2, silent = false } = {}) => {
    const reqId = ++pcReqIdRef.current;
    if (!silent) {
      setPcLoading(true);
    }
    let lastErr = "Мост 127.0.0.1:8765 не отвечает";
    try {
      for (let attempt = 0; attempt <= retries; attempt++) {
        if (reqId !== pcReqIdRef.current) return;
        try {
          const data = await fetchMobilePcStatus();
          if (reqId !== pcReqIdRef.current) return;
          if (data?.online) {
            setPcStatus(data);
            return;
          }
          lastErr = data?.error || lastErr;
        } catch (err) {
          lastErr = err?.message || "Нет связи с ПК";
        }
        if (attempt < retries) {
          await new Promise((resolve) => setTimeout(resolve, 450));
        }
      }
      if (reqId === pcReqIdRef.current) {
        setPcStatus((prev) => ({
          ...(prev?.metrics ? { metrics: prev.metrics, top_processes: prev.top_processes } : {}),
          online: false,
          error: lastErr,
        }));
      }
    } finally {
      if (reqId === pcReqIdRef.current && !silent) {
        setPcLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadCity();
    const timer = setInterval(loadCity, 3500);
    return () => clearInterval(timer);
  }, [loadCity]);

  useEffect(() => {
    loadPcStatus({ retries: 2, silent: true });
    if (activeTab === "city") {
      loadCity();
    }
  }, [activeTab, loadPcStatus, loadCity]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        loadPcStatus({ retries: 2, silent: true });
        loadCity();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    const pcTimer = setInterval(() => {
      loadPcStatus({ retries: 1, silent: true });
    }, 15000);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      clearInterval(pcTimer);
    };
  }, [loadPcStatus, loadCity]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
      }
    };
  }, []);

  const unlockAudio = useCallback(() => {
    const el = audioRef.current;
    if (!el || !wantAudio) return;
    try {
      el.src = SILENT_WAV;
      el.play().catch(() => {});
    } catch {
      // ignore
    }
  }, [wantAudio]);

  const playAudioSrc = useCallback((src) => {
    const el = audioRef.current;
    if (!el || !src) return;
    el.src = src;
    el.play().catch(() => {
      // iOS Safari may require direct user tap on the bubble's play button
    });
  }, []);

  const submitNaokiPayload = useCallback(
    async ({ text = null, audio_base64 = null, mime_type = null, fromVoice = false }) => {
      setIsSending(true);
      const pendingId = `user-${Date.now()}`;
      if (!fromVoice && text) {
        setChatLog((prev) => [
          ...prev,
          { id: pendingId, role: "user", text, isVoice: false },
        ]);
      }

      try {
        const res = await sendMobileJarvis({
          text,
          audio_base64,
          mime_type,
          want_audio: wantAudio,
        });

        const transcript = (res.transcript || text || "").trim();
        if (fromVoice) {
          setChatLog((prev) => [
            ...prev,
            {
              id: pendingId,
              role: "user",
              text: transcript || "Голосовое сообщение",
              isVoice: true,
            },
          ]);
        }

        const audioSrc =
          res.audio_base64 && res.audio_mime
            ? `data:${res.audio_mime};base64,${res.audio_base64}`
            : null;

        let shotUrl = null;
        if (res.screenshot_available) {
          const n = Date.now();
          setShotNonce(n);
          shotUrl = mobileScreenshotUrl(n);
        }

        const replyText = (res.reply || "Готово.").trim();
        setChatLog((prev) => [
          ...prev,
          {
            id: `naoki-${Date.now()}`,
            role: "naoki",
            text: replyText,
            action: res.action,
            audioSrc,
            shotUrl,
          },
        ]);

        if (audioSrc && wantAudio) {
          playAudioSrc(audioSrc);
        }
        if (res.action === "city_task" || res.action === "city_start") {
          loadCity();
        }
      } catch (err) {
        setChatLog((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: "naoki",
            text: err?.message || "Ошибка обращения к Наоки",
            isError: true,
            audioSrc: null,
          },
        ]);
      } finally {
        setIsSending(false);
      }
    },
    [wantAudio, playAudioSrc, loadCity]
  );

  const stopRecordingAndSend = useCallback(() => {
    const rec = recorderRef.current;
    if (!rec || rec.state === "inactive") {
      setIsRecording(false);
      return;
    }
    try {
      rec.stop();
    } catch {
      setIsRecording(false);
    }
  }, []);

  const startRecording = useCallback(async () => {
    if (isSending) return;
    if (!window.isSecureContext) {
      setToast(
        "Микрофон на iPhone работает только по HTTPS. Открой защищённую ссылку /mobile"
      );
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setToast("Разреши доступ к микрофону в Safari (Настройки -> Микрофон)");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const mimeType = pickRecorderMimeType();
      const rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = rec;

      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      rec.onstop = async () => {
        setIsRecording(false);
        stream.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;

        const actualMime =
          rec.mimeType || mimeType || chunksRef.current[0]?.type || "audio/mp4";
        const blob = new Blob(chunksRef.current, { type: actualMime });
        chunksRef.current = [];
        if (blob.size < 400) {
          setToast("Слишком короткая запись");
          return;
        }
        try {
          const b64 = await blobToBase64(blob);
          await submitNaokiPayload({
            audio_base64: b64,
            mime_type: actualMime,
            fromVoice: true,
          });
        } catch (err) {
          setToast(err?.message || "Ошибка обработки аудио");
        }
      };

      try {
        rec.start(250);
      } catch {
        rec.start();
      }
      setIsRecording(true);
    } catch (err) {
      setIsRecording(false);
      setToast(err?.message || "Нет доступа к микрофону");
    }
  }, [isSending, submitNaokiPayload]);

  const handleMicPointerDown = (e) => {
    e.preventDefault();
    if (isSending) return;
    wasRecordingOnDownRef.current = isRecording;
    if (isRecording) {
      stopRecordingAndSend();
      return;
    }
    unlockAudio();
    pressStartRef.current = Date.now();
    startRecording();
  };

  const handleMicPointerUp = (e) => {
    e.preventDefault();
    if (wasRecordingOnDownRef.current) return;
    const heldMs = Date.now() - pressStartRef.current;
    if (isRecording && heldMs >= 380) {
      stopRecordingAndSend();
    }
  };

  const handleSendText = (e) => {
    e.preventDefault();
    const clean = inputText.trim();
    if (!clean || isSending) return;
    unlockAudio();
    setInputText("");
    submitNaokiPayload({ text: clean, fromVoice: false });
  };

  const handleRefreshScreenshot = () => {
    setShotError("");
    setShotLoading(true);
    setShotNonce(Date.now());
  };

  const handlePcCommand = async (action, target = "", confirmText = "") => {
    if (confirmText && !window.confirm(confirmText)) return;
    try {
      const res = await runMobilePcCommand(action, target);
      setToast(res.message || "Выполнено");
      if (action === "gaming_mode") {
        loadPcStatus({ retries: 2, silent: true });
      }
    } catch (err) {
      setToast(err?.message || "Ошибка команды ПК");
    }
  };

  const handleHeroCommand = (item) => {
    if (isSending) return;
    unlockAudio();
    if (item.type === "pc") {
      handlePcCommand(item.action, "", item.confirm);
      return;
    }
    submitNaokiPayload({ text: item.prompt, fromVoice: false });
  };

  const handleRunEvolution = async () => {
    if (isEvolving) return;
    setIsEvolving(true);
    setToast("Мэр запускает эволюцию…");
    try {
      const res = await triggerEvolution();
      setToast(`Эволюция: ${res?.evolution?.title || "готово"}`);
      loadCity();
    } catch (err) {
      setToast(err?.message || "Ошибка запуска эволюции");
    } finally {
      setIsEvolving(false);
    }
  };

  const handleRollback = async (evoId) => {
    try {
      const res = await rollbackEvolution(evoId);
      setToast(res.message || "Откат выполнен");
      loadCity();
    } catch (err) {
      setToast(err?.message || "Ошибка отката");
    }
  };

  const metrics = pcStatus?.metrics || {};
  const disks = metrics.disks || [];
  const primaryDisk =
    disks.find((d) => String(d.letter).toUpperCase() === "C") || disks[0] || null;
  const extraDisks = primaryDisk
    ? disks.filter((d) => d.letter !== primaryDisk.letter)
    : [];
  const topProcesses = (pcStatus?.top_processes || []).slice(0, 5);
  const maxProcMb = Math.max(1, ...topProcesses.map((p) => Number(p.mb) || 0));

  const buildings = cityState.buildings || [];
  const activeTasks = (cityState.tasks || []).filter((t) => t.status !== "done");
  const activeItems = (cityState.pipelines || []).length > 0 ? cityState.pipelines : activeTasks;
  const pendingDecisions = (cityState.evolutions || []).slice(0, 6);
  const doneTasks = (cityState.tasks || []).filter((t) => t.status === "done").slice(0, 8);
  const currentShotSrc = shotNonce ? mobileScreenshotUrl(shotNonce) : "";

  const pcPillState = pcStatus === null ? "pending" : pcStatus.online ? "ok" : "warn";
  const pcPillLabel =
    pcStatus === null ? "Связь…" : pcStatus.online ? "ПК Онлайн" : "ПК Оффлайн";

  return (
    <div className="mob-shell">
      <audio ref={audioRef} playsInline preload="none" />

      <header className="mob-header">
        <div className="mob-brand">
          <span className={`mob-brand-dot ${pcPillState}`} />
          <span className="mob-brand-title">Наоки • Центр</span>
        </div>
        <div className="mob-header-pills">
          <span className={`mob-status-pill ${pcPillState}`}>{pcPillLabel}</span>
          <span className="mob-status-pill mob-city-pill">
            <Users size={12} strokeWidth={1.75} />
            <span>
              {cityState.stats?.active_agents ?? 0}/{cityState.stats?.total_agents ?? 35}
            </span>
          </span>
        </div>
      </header>

      <main className="mob-content">
        {activeTab === "naoki" && (
          <section className="mob-naoki-wrap">
            {chatLog.length === 0 ? (
              <div className="mob-naoki-hero">
                <div className="mob-orb-wrap">
                  <span
                    className={`mob-orb-ring ${isRecording ? "recording" : ""} ${
                      isSending ? "busy" : ""
                    }`}
                  />
                  <button
                    type="button"
                    className={`mob-orb-btn ${isRecording ? "recording" : ""} ${
                      isSending ? "busy" : ""
                    }`}
                    onPointerDown={handleMicPointerDown}
                    onPointerUp={handleMicPointerUp}
                    onPointerCancel={() => isRecording && stopRecordingAndSend()}
                    disabled={isSending}
                    aria-label="Голосовая команда Наоки"
                  >
                    {isSending ? (
                      <Loader2 size={30} strokeWidth={1.75} className="mob-spin" />
                    ) : isRecording ? (
                      <Square size={22} strokeWidth={1.75} />
                    ) : (
                      <Mic size={30} strokeWidth={1.75} />
                    )}
                  </button>
                </div>

                <div className="mob-hero-copy">
                  <div className="mob-hero-title">Наоки AI</div>
                  <div className="mob-hero-sub">
                    {isRecording
                      ? "Слушаю… отпустите или нажмите для отправки"
                      : isSending
                        ? "Наоки думает…"
                        : "Нажмите на сферу или выберите команду"}
                  </div>
                </div>

                <div className="mob-quick-chips">
                  {HERO_QUICK_COMMANDS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        className="mob-chip-btn"
                        disabled={isSending}
                        onClick={() => handleHeroCommand(item)}
                      >
                        <Icon size={15} strokeWidth={1.75} className="mob-chip-icon" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="mob-chat-feed">
                {chatLog.map((m) => (
                  <div key={m.id} className={`mob-msg ${m.role} ${m.isError ? "error" : ""}`}>
                    <div className="mob-msg-meta">
                      <span className="mob-msg-sender">
                        {m.role === "user" ? (
                          m.isVoice ? (
                            <>
                              <Mic size={11} strokeWidth={1.75} />
                              <span>Вы (голос)</span>
                            </>
                          ) : (
                            <span>Вы</span>
                          )
                        ) : (
                          <>
                            <Sparkles size={11} strokeWidth={1.75} />
                            <span>Наоки AI</span>
                          </>
                        )}
                      </span>
                      {m.action && m.action !== "chat" && (
                        <span className="mob-msg-action">{m.action}</span>
                      )}
                    </div>
                    <div className="mob-msg-body">
                      {m.isError && (
                        <AlertCircle size={15} strokeWidth={1.75} className="mob-inline-err" />
                      )}
                      <span>{m.text}</span>
                    </div>
                    {m.shotUrl && (
                      <img
                        src={m.shotUrl}
                        alt="Скриншот ПК"
                        className="mob-msg-shot"
                        onClick={() => setLightboxUrl(m.shotUrl)}
                      />
                    )}
                    {m.audioSrc && (
                      <button
                        type="button"
                        className="mob-play-btn"
                        onClick={() => playAudioSrc(m.audioSrc)}
                      >
                        <Play size={12} strokeWidth={1.75} />
                        <span>Прослушать</span>
                      </button>
                    )}
                  </div>
                ))}
                {isSending && (
                  <div className="mob-msg naoki mob-thinking-msg">
                    <Loader2 size={14} strokeWidth={1.75} className="mob-spin" />
                    <span>Наоки думает…</span>
                  </div>
                )}
                <div ref={feedEndRef} />
              </div>
            )}

            <div className="mob-naoki-dock">
              <div className="mob-dock-bar">
                <div className="mob-dock-status">
                  {isRecording ? (
                    <>
                      <span className="mob-rec-dot" />
                      <span>Идёт запись…</span>
                    </>
                  ) : isSending ? (
                    <>
                      <Loader2 size={13} strokeWidth={1.75} className="mob-spin" />
                      <span>Наоки отвечает…</span>
                    </>
                  ) : (
                    <>
                      <AudioLines size={13} strokeWidth={1.75} />
                      <span>Голосовой и текстовый ввод</span>
                    </>
                  )}
                </div>

                <div className="mob-segmented" role="group" aria-label="Формат ответа">
                  <button
                    type="button"
                    className={`mob-seg-btn ${wantAudio ? "active" : ""}`}
                    onClick={() => setWantAudio(true)}
                  >
                    <Volume2 size={12} strokeWidth={1.75} />
                    <span>Голос</span>
                  </button>
                  <button
                    type="button"
                    className={`mob-seg-btn ${!wantAudio ? "active" : ""}`}
                    onClick={() => setWantAudio(false)}
                  >
                    <MessageSquare size={12} strokeWidth={1.75} />
                    <span>Текст</span>
                  </button>
                </div>
              </div>

              <form className="mob-composer-pill" onSubmit={handleSendText}>
                <button
                  type="button"
                  className={`mob-mic-compact ${isRecording ? "recording" : ""} ${
                    isSending ? "busy" : ""
                  }`}
                  onPointerDown={handleMicPointerDown}
                  onPointerUp={handleMicPointerUp}
                  onPointerCancel={() => isRecording && stopRecordingAndSend()}
                  disabled={isSending}
                  aria-label="Голосовая команда Наоки"
                >
                  {isSending ? (
                    <Loader2 size={16} strokeWidth={1.75} className="mob-spin" />
                  ) : isRecording ? (
                    <Square size={14} strokeWidth={1.75} />
                  ) : (
                    <Mic size={17} strokeWidth={1.75} />
                  )}
                </button>

                <input
                  type="text"
                  className="mob-input"
                  placeholder="Спросить Наоки…"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  disabled={isSending}
                />

                <button
                  type="submit"
                  className="mob-send-circle"
                  disabled={isSending || !inputText.trim()}
                  aria-label="Отправить сообщение"
                >
                  <ArrowUp size={17} strokeWidth={2} />
                </button>
              </form>
            </div>
          </section>
        )}

        {activeTab === "pc" && (
          <section className="mob-scroll">
            <div className="mob-card">
              <div className="mob-card-head">
                <div className="mob-card-head-left">
                  <div className="mob-card-title">
                    <Monitor size={15} strokeWidth={1.75} />
                    <span>{metrics.hostname || "Домашний ПК"}</span>
                  </div>
                  <div className="mob-sublabel">
                    {pcStatus?.online
                      ? `Активен · ${metrics.uptime || "онлайн"}`
                      : pcStatus === null
                        ? "Проверка подключения…"
                        : pcStatus.error || "Мост 127.0.0.1:8765 не отвечает"}
                  </div>
                </div>
                <button
                  type="button"
                  className="mob-mini-btn"
                  onClick={() => loadPcStatus({ retries: 2, silent: false })}
                  disabled={pcLoading}
                >
                  <RefreshCw size={13} strokeWidth={1.75} className={pcLoading ? "mob-spin" : ""} />
                  <span>{pcLoading ? "Связь…" : "Обновить"}</span>
                </button>
              </div>

              <div className="mob-metrics-grid">
                <div className="mob-metric-box">
                  <div className="mob-metric-top">
                    <Cpu size={13} strokeWidth={1.75} />
                    <span className="mob-metric-lbl">CPU</span>
                  </div>
                  <span className="mob-metric-val">{metrics.cpu_percent ?? 0}%</span>
                  <span className="mob-metric-sub">Нагрузка ядра</span>
                  <div className="mob-bar-track">
                    <div
                      className="mob-bar-fill"
                      style={{ width: `${Math.min(100, metrics.cpu_percent ?? 0)}%` }}
                    />
                  </div>
                </div>

                <div className="mob-metric-box">
                  <div className="mob-metric-top">
                    <MemoryStick size={13} strokeWidth={1.75} />
                    <span className="mob-metric-lbl">RAM</span>
                  </div>
                  <span className="mob-metric-val">
                    {metrics.ram_used_gb ?? 0}/{metrics.ram_total_gb ?? 0} ГБ
                  </span>
                  <span className="mob-metric-sub">Занято {metrics.ram_percent ?? 0}%</span>
                  <div className="mob-bar-track">
                    <div
                      className="mob-bar-fill"
                      style={{ width: `${Math.min(100, metrics.ram_percent ?? 0)}%` }}
                    />
                  </div>
                </div>

                <div className="mob-metric-box">
                  <div className="mob-metric-top">
                    <HardDrive size={13} strokeWidth={1.75} />
                    <span className="mob-metric-lbl">Диск {primaryDisk?.letter || "C"}:</span>
                  </div>
                  <span className="mob-metric-val">
                    {primaryDisk ? `${primaryDisk.free_gb} ГБ` : "—"}
                  </span>
                  <span className="mob-metric-sub">
                    {primaryDisk ? `своб. из ${primaryDisk.total_gb} ГБ` : "Нет данных"}
                  </span>
                  <div className="mob-bar-track">
                    <div
                      className="mob-bar-fill"
                      style={{ width: `${Math.min(100, primaryDisk?.percent ?? 0)}%` }}
                    />
                  </div>
                </div>

                <div className="mob-metric-box">
                  <div className="mob-metric-top">
                    <Clock size={13} strokeWidth={1.75} />
                    <span className="mob-metric-lbl">Аптайм / Сеть</span>
                  </div>
                  <span className="mob-metric-val mob-metric-val-compact">
                    {metrics.uptime || "—"}
                  </span>
                  <span className="mob-metric-sub">
                    {pcStatus?.online
                      ? metrics.hostname || "Локальная сеть"
                      : pcStatus === null
                        ? "Связь…"
                        : "Нет связи"}
                  </span>
                  <div className="mob-bar-track">
                    <div
                      className={`mob-bar-fill ${pcStatus?.online ? "ok" : "warn"}`}
                      style={{ width: pcStatus?.online ? "100%" : "25%" }}
                    />
                  </div>
                </div>
              </div>

              {extraDisks.length > 0 && (
                <div className="mob-extra-disks">
                  {extraDisks.map((d) => (
                    <div key={d.letter} className="mob-extra-disk-row">
                      <span className="mob-extra-disk-lbl">
                        <HardDrive size={12} strokeWidth={1.75} />
                        <span>Диск {d.letter}:</span>
                      </span>
                      <span className="mob-extra-disk-val">
                        своб. {d.free_gb} / {d.total_gb} ГБ
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {topProcesses.length > 0 && (
                <div className="mob-procs-section">
                  <div className="mob-procs-head">
                    <Zap size={12} strokeWidth={1.75} />
                    <span>Топ процессов</span>
                  </div>
                  <div className="mob-procs-list">
                    {topProcesses.map((p) => {
                      const mb = Math.round(p.mb);
                      const pct = Math.max(8, Math.round(((Number(p.mb) || 0) / maxProcMb) * 100));
                      return (
                        <div key={p.name} className="mob-proc-item">
                          <span className="mob-proc-name">{p.name}</span>
                          <div className="mob-proc-track">
                            <div className="mob-proc-fill" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="mob-proc-val">{mb} МБ</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="mob-card">
              <div className="mob-card-head">
                <span className="mob-card-title">
                  <Camera size={15} strokeWidth={1.75} />
                  <span>Экран монитора</span>
                </span>
              </div>
              <button
                type="button"
                className="mob-primary-btn"
                onClick={handleRefreshScreenshot}
                disabled={shotLoading}
              >
                {shotLoading ? (
                  <Loader2 size={16} strokeWidth={1.75} className="mob-spin" />
                ) : (
                  <Camera size={16} strokeWidth={1.75} />
                )}
                <span>{shotLoading ? "Снимаю экран…" : "Обновить скриншот"}</span>
              </button>
              <div className="mob-shot-frame">
                {currentShotSrc ? (
                  <img
                    src={currentShotSrc}
                    alt="Скриншот монитора"
                    onLoad={() => setShotLoading(false)}
                    onError={() => {
                      setShotLoading(false);
                      setShotError("Не удалось загрузить скриншот с моста ПК.");
                    }}
                    onClick={() => setLightboxUrl(currentShotSrc)}
                  />
                ) : (
                  <span>Нажмите кнопку выше, чтобы получить снимок экрана</span>
                )}
              </div>
              {shotError && <div className="mob-sublabel">{shotError}</div>}
            </div>

            <div className="mob-card">
              <div className="mob-card-title">
                <Zap size={15} strokeWidth={1.75} />
                <span>Быстрые действия</span>
              </div>
              <div className="mob-actions-grid">
                <button
                  type="button"
                  className="mob-action-btn danger"
                  onClick={() => handlePcCommand("sleep", "", "Перевести ПК в спящий режим?")}
                >
                  <Moon size={15} strokeWidth={1.75} />
                  <span>Сон</span>
                </button>
                <button
                  type="button"
                  className="mob-action-btn"
                  onClick={() => handlePcCommand("lock", "", "Заблокировать экран ПК?")}
                >
                  <Lock size={15} strokeWidth={1.75} />
                  <span>Блокировка</span>
                </button>
                {QUICK_APPS.map((item) => {
                  const Icon = APP_ICONS[item.icon] || Globe;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      className="mob-action-btn"
                      onClick={() => handlePcCommand(item.action, item.target)}
                    >
                      <Icon size={15} strokeWidth={1.75} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {activeTab === "city" && (
          <section className="mob-scroll">
            <a href="/" className="mob-primary-btn">
              <Globe size={16} strokeWidth={1.75} />
              <span>Открыть 3D-город</span>
            </a>

            <div className="mob-card">
              <div className="mob-card-head">
                <span className="mob-card-title">
                  <Building2 size={15} strokeWidth={1.75} />
                  <span>Отделы AI City</span>
                </span>
                <span className="mob-sublabel">
                  Задач: {cityState.stats?.tasks_done ?? 0}
                </span>
              </div>
              <div className="mob-districts-grid">
                {buildings.map((b, idx) => {
                  const col = DISTRICT_COLORS[b.name] || b.color || "#38bdf8";
                  const isWide =
                    b.name === "Кафе" ||
                    (idx === buildings.length - 1 && buildings.length % 2 === 1);
                  return (
                    <div
                      key={b.id}
                      className={`mob-district-card ${isWide ? "mob-district-wide" : ""}`}
                      style={{ borderColor: `${col}44` }}
                    >
                      <div className="mob-district-top">
                        <span className="mob-district-dot" style={{ backgroundColor: col }} />
                        <span>{b.name}</span>
                      </div>
                      <div className="mob-district-stats">
                        <span className="mob-sublabel">
                          Агентов: {b.active_agents ?? 0}/{b.total_agents ?? 7}
                        </span>
                        <span className="mob-sublabel">
                          Решено: {b.tasks_done ?? 0}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mob-card">
              <div className="mob-card-head">
                <span className="mob-card-title">
                  <BrainCircuit size={15} strokeWidth={1.75} />
                  <span>Доска задач Мэра</span>
                </span>
                <button
                  type="button"
                  className="mob-mini-btn"
                  onClick={handleRunEvolution}
                  disabled={isEvolving}
                >
                  {isEvolving ? (
                    <Loader2 size={13} strokeWidth={1.75} className="mob-spin" />
                  ) : (
                    <Dna size={13} strokeWidth={1.75} />
                  )}
                  <span>{isEvolving ? "Эволюция…" : "Эволюция"}</span>
                </button>
              </div>

              <div className="mob-board-section-label">
                <Zap size={12} strokeWidth={1.75} />
                <span>В работе ({activeItems.length})</span>
              </div>
              <div className="mob-board-list">
                {activeItems.length === 0 ? (
                  <div className="mob-empty-note">Нет активных задач</div>
                ) : (
                  activeItems.map((item) => {
                    const dept = item.department || item.building_name || "Город";
                    const pct = Math.round((item.progress ?? 0.35) * 100);
                    return (
                      <div key={item.task_id ?? item.id} className="mob-board-item">
                        <div className="mob-board-meta">
                          <span>{dept}</span>
                          <span className="mob-num">{pct}%</span>
                        </div>
                        <div className="mob-board-title">{item.title}</div>
                        <div className="mob-bar-track">
                          <div className="mob-bar-fill" style={{ width: `${Math.max(8, pct)}%` }} />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="mob-board-section-label">
                <Scale size={12} strokeWidth={1.75} />
                <span>Ждёт решения ({pendingDecisions.length})</span>
              </div>
              <div className="mob-board-list">
                {pendingDecisions.length === 0 ? (
                  <div className="mob-empty-note">Нет ожидающих эволюций</div>
                ) : (
                  pendingDecisions.map((evo) => {
                    const isAccepted = acceptedIds.has(evo.id);
                    return (
                      <div key={evo.id} className="mob-board-item">
                        <div className="mob-board-meta">
                          <span>{isAccepted ? "Принято" : evo.status}</span>
                          <span>{evo.created_at}</span>
                        </div>
                        <div className="mob-board-title">{evo.title}</div>
                        <p className="mob-board-desc">
                          {evo.mayor_verdict || evo.summary || "Ожидает решения владельца."}
                        </p>
                        <div className="mob-decision-btns">
                          <button
                            type="button"
                            className="mob-btn-accept"
                            disabled={isAccepted}
                            onClick={() =>
                              setAcceptedIds((prev) => new Set(prev).add(evo.id))
                            }
                          >
                            <Check size={13} strokeWidth={2} />
                            <span>{isAccepted ? "Принято" : "Принять"}</span>
                          </button>
                          {evo.can_rollback && (
                            <button
                              type="button"
                              className="mob-btn-rollback"
                              onClick={() => handleRollback(evo.id)}
                            >
                              <RotateCcw size={13} strokeWidth={1.75} />
                              <span>Откатить</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="mob-board-section-label">
                <CheckCircle2 size={12} strokeWidth={1.75} />
                <span>Готово ({doneTasks.length})</span>
              </div>
              <div className="mob-board-list">
                {doneTasks.length === 0 ? (
                  <div className="mob-empty-note">Завершённых задач пока нет</div>
                ) : (
                  doneTasks.map((t) => (
                    <div key={t.id} className="mob-board-item">
                      <div className="mob-board-meta">
                        <span>{t.building_name || "Город"}</span>
                        <span>{t.verdict === "ok" ? "OK" : t.verdict || "DONE"}</span>
                      </div>
                      <div className="mob-board-title">{t.title}</div>
                      {t.result && <p className="mob-board-desc">{t.result}</p>}
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        )}
      </main>

      <nav className="mob-tabbar" aria-label="Навигация пульта">
        <button
          type="button"
          className={`mob-tab-btn ${activeTab === "naoki" ? "active" : ""}`}
          onClick={() => setActiveTab("naoki")}
        >
          <AudioLines size={20} strokeWidth={1.75} />
          <span className="mob-tab-lbl">Наоки</span>
        </button>
        <button
          type="button"
          className={`mob-tab-btn ${activeTab === "pc" ? "active" : ""}`}
          onClick={() => setActiveTab("pc")}
        >
          <Monitor size={20} strokeWidth={1.75} />
          <span className="mob-tab-lbl">Пульт ПК</span>
        </button>
        <button
          type="button"
          className={`mob-tab-btn ${activeTab === "city" ? "active" : ""}`}
          onClick={() => setActiveTab("city")}
        >
          <Building2 size={20} strokeWidth={1.75} />
          <span className="mob-tab-lbl">Город</span>
        </button>
      </nav>

      {lightboxUrl && (
        <div className="mob-lightbox" onClick={() => setLightboxUrl("")}>
          <img
            src={lightboxUrl}
            alt="Увеличенный скриншот"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            type="button"
            className="mob-lightbox-close"
            onClick={() => setLightboxUrl("")}
          >
            <X size={16} strokeWidth={1.75} />
            <span>Закрыть</span>
          </button>
        </div>
      )}

      {toast && <div className="mob-toast">{toast}</div>}
    </div>
  );
}
