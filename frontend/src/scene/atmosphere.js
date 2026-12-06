export const ATMOSPHERE_PRESETS = {
  sunset: {
    id: "sunset",
    label: "Неон-Закат",
    icon: "🌆",
    bg: "#26183f",
    fogColor: "#332052",
    fogNear: 105,
    fogFar: 290,
    hemiSky: "#c4b5fd",
    hemiGround: "#78493c",
    hemiInt: 1.55,
    sunColor: "#fdba74",
    sunInt: 1.85,
    sunPos: [-58, 36, 38],
    fillColor: "#7dd3fc",
    fillInt: 0.95,
    skyLow: "#9d406b",
    skyMid: "#3e2263",
    skyTop: "#140c29",
    exposure: 1.28,
    waterTint: "#c084fc",
    lampsK: 0.95,
    windowsK: 0.95,
    eiffelK: 0.95,
    starsK: 0.45,
  },
  night: {
    id: "night",
    label: "Кибер-Ночь",
    icon: "🌃",
    bg: "#0e172a",
    fogColor: "#16233d",
    fogNear: 100,
    fogFar: 285,
    hemiSky: "#93c5fd",
    hemiGround: "#6b4c38",
    hemiInt: 1.35,
    sunColor: "#bfdbfe",
    sunInt: 1.45,
    sunPos: [-36, 68, 42],
    fillColor: "#fbbf24",
    fillInt: 0.65,
    skyLow: "#1e2f54",
    skyMid: "#121f3b",
    skyTop: "#070d1c",
    exposure: 1.26,
    waterTint: "#a855f7",
    lampsK: 1.0,
    windowsK: 1.0,
    eiffelK: 1.0,
    starsK: 0.95,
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
  return "sunset";
}
