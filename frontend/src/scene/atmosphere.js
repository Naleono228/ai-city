export const ATMOSPHERE_PRESETS = {
  morning: {
    id: "morning",
    label: "Утро",
    icon: "☀️",
    bg: "#c3e3fb",
    fogColor: "#dceefb",
    fogNear: 98,
    fogFar: 230,
    hemiSky: "#eef7ff",
    hemiGround: "#cbb898",
    hemiInt: 1.0,
    sunColor: "#fff9eb",
    sunInt: 1.72,
    sunPos: [36, 54, 34],
    fillColor: "#cde7ff",
    fillInt: 0.42,
    skyLow: "#f9efdc",
    skyMid: "#bce2fb",
    skyTop: "#4f9ee8",
    cloudColor: "#ffffff",
    cloudOpacity: 0.8,
    exposure: 1.05,
    waterTint: "#ffffff",
    lampsK: 0,
    windowsK: 0,
    eiffelK: 0,
    starsK: 0,
  },
  sunset: {
    id: "sunset",
    label: "Закат",
    icon: "🌅",
    bg: "#f4b183",
    fogColor: "#f1c6a0",
    fogNear: 80,
    fogFar: 210,
    hemiSky: "#ffd1a6",
    hemiGround: "#7a5a4a",
    hemiInt: 0.75,
    sunColor: "#ff9a52",
    sunInt: 1.35,
    sunPos: [-60, 18, 20],
    fillColor: "#8fa8ff",
    fillInt: 0.3,
    skyLow: "#ffcf8f",
    skyMid: "#f59ab0",
    skyTop: "#5b5fb8",
    cloudColor: "#ffd0b5",
    cloudOpacity: 0.85,
    exposure: 1.0,
    waterTint: "#ffc49a",
    lampsK: 0.6,
    windowsK: 0.45,
    eiffelK: 0.35,
    starsK: 0,
  },
  night: {
    id: "night",
    label: "Ночь",
    icon: "🌙",
    bg: "#0b1430",
    fogColor: "#101a38",
    fogNear: 70,
    fogFar: 200,
    hemiSky: "#2a3a6b",
    hemiGround: "#1a1410",
    hemiInt: 0.35,
    sunColor: "#9fb4ff",
    sunInt: 0.32,
    sunPos: [-30, 60, -40],
    fillColor: "#3b4a7a",
    fillInt: 0.15,
    skyLow: "#1d2650",
    skyMid: "#121a3d",
    skyTop: "#050916",
    cloudColor: "#5a6a90",
    cloudOpacity: 0.35,
    exposure: 1.15,
    waterTint: "#3a4f80",
    lampsK: 1,
    windowsK: 1,
    eiffelK: 1,
    starsK: 1,
  },
};

export function defaultAtmosphere() {
  try {
    const saved = localStorage.getItem("aicity.atmosphere");
    if (saved && ATMOSPHERE_PRESETS[saved]) {
      return saved;
    }
  } catch {
    // ignore storage failures
  }
  const h = new Date().getHours();
  if (h >= 6 && h < 17) return "morning";
  if (h >= 17 && h < 20) return "sunset";
  return "night";
}
