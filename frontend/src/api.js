const API_BASE = "";

export async function fetchCityState(signal) {
  const response = await fetch(`${API_BASE}/api/state`, {
    method: "GET",
    signal,
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`Ошибка сервера (${response.status})`);
  }
  return response.json();
}

export async function fetchAgentDossier(agentId, signal) {
  const response = await fetch(`${API_BASE}/api/agents/${agentId}`, {
    method: "GET",
    signal,
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`Не удалось загрузить досье (${response.status})`);
  }
  return response.json();
}

export async function runAcademyExam(agentId = null) {
  const response = await fetch(`${API_BASE}/api/academy/run`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ agent_id: agentId || null }),
  });
  if (!response.ok) {
    throw new Error(`Ошибка запуска экзамена (${response.status})`);
  }
  return response.json();
}

export async function createTask({ title, building_id = null, assigned_agent_id = null }) {
  const response = await fetch(`${API_BASE}/api/task`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      title,
      building_id: building_id || null,
      assigned_agent_id: assigned_agent_id || null,
    }),
  });
  if (!response.ok) {
    throw new Error(`Ошибка создания задачи (${response.status})`);
  }
  return response.json();
}

export async function updateSimulationControl({ speed, paused }) {
  const response = await fetch(`${API_BASE}/api/control`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ speed, paused }),
  });
  if (!response.ok) {
    throw new Error(`Ошибка управления симуляцией (${response.status})`);
  }
  return response.json();
}

export async function sendChatMessage({ channel = "#все", text }) {
  const response = await fetch(`${API_BASE}/api/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ channel, text }),
  });
  if (!response.ok) {
    let detail = `Ошибка отправки сообщения (${response.status})`;
    try {
      const errData = await response.json();
      if (errData?.detail) detail = errData.detail;
    } catch {
      // ignore json parse error
    }
    throw new Error(detail);
  }
  return response.json();
}

export async function triggerEvolution() {
  const response = await fetch(`${API_BASE}/api/evolution/run`, {
    method: "POST",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`Ошибка запуска эволюции (${response.status})`);
  }
  return response.json();
}

export async function rollbackEvolution(evoId) {
  const response = await fetch(`${API_BASE}/api/evolution/${evoId}/rollback`, {
    method: "POST",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    let detail = `Ошибка отката (${response.status})`;
    try {
      const errData = await response.json();
      if (errData?.detail) detail = errData.detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  return response.json();
}

export async function runScheduleNow(scheduleId) {
  const response = await fetch(`${API_BASE}/api/schedules/${scheduleId}/run`, {
    method: "POST",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`Ошибка запуска расписания (${response.status})`);
  }
  return response.json();
}

export async function fetchMobilePcStatus(signal) {
  const response = await fetch(`${API_BASE}/api/mobile/pc/status`, {
    method: "GET",
    signal,
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`Ошибка статуса ПК (${response.status})`);
  }
  return response.json();
}

export function mobileScreenshotUrl(nonce = Date.now()) {
  return `${API_BASE}/api/mobile/pc/screenshot?t=${encodeURIComponent(nonce)}`;
}

export async function runMobilePcCommand(action, target = "") {
  const response = await fetch(`${API_BASE}/api/mobile/pc/command`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ action, target }),
  });
  if (!response.ok) {
    let detail = `Ошибка команды ПК (${response.status})`;
    try {
      const errData = await response.json();
      if (errData?.detail) detail = errData.detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  return response.json();
}

export async function sendMobileJarvis({
  text = null,
  audio_base64 = null,
  mime_type = null,
  want_audio = true,
}) {
  const response = await fetch(`${API_BASE}/api/mobile/jarvis`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ text, audio_base64, mime_type, want_audio }),
  });
  if (!response.ok) {
    let detail = `Ошибка Наоки (${response.status})`;
    try {
      const errData = await response.json();
      if (errData?.detail) detail = errData.detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  return response.json();
}
