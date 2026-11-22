export const PARIS_BUILDINGS = {
  "Академия": {
    x: 0,
    z: -28,
    doorX: 0,
    doorZ: -22.0,
    boulevardZ: -14,
    bank: "north",
    width: 15,
    depth: 11,
    color: "#2563eb",
    stations: [
      { dx: -4.2, dz: -2.2, lookDx: 0, lookDz: 0 },
      { dx: 0.0, dz: -3.2, lookDx: 0, lookDz: 0 },
      { dx: 4.2, dz: -2.2, lookDx: 0, lookDz: 0 },
      { dx: -4.2, dz: 1.8, lookDx: 0, lookDz: 0 },
      { dx: 4.2, dz: 1.8, lookDx: 0, lookDz: 0 },
      { dx: 0.0, dz: 2.5, lookDx: 0, lookDz: 0 },
    ],
  },
  "Аналитика": {
    x: -30,
    z: -28,
    doorX: -30,
    doorZ: -22.5,
    boulevardZ: -14,
    bank: "north",
    width: 14,
    depth: 10,
    color: "#7c3aed",
    stations: [
      { dx: -4.2, dz: -2.2, lookDx: -4.2, lookDz: -3.2 },
      { dx: 0.0, dz: -2.4, lookDx: 0.0, lookDz: -3.4 },
      { dx: 4.2, dz: -2.2, lookDx: 4.2, lookDz: -3.2 },
      { dx: -4.2, dz: 1.4, lookDx: -4.2, lookDz: 0.4 },
      { dx: 0.0, dz: 1.8, lookDx: 0.0, lookDz: 0.8 },
      { dx: 4.2, dz: 1.4, lookDx: 4.2, lookDz: 0.4 },
    ],
  },
  "Контент-Завод": {
    x: 30,
    z: -28,
    doorX: 30,
    doorZ: -22.5,
    boulevardZ: -14,
    bank: "north",
    width: 14,
    depth: 10,
    color: "#e11d48",
    stations: [
      { dx: -4.2, dz: -2.2, lookDx: -4.2, lookDz: -3.2 },
      { dx: 0.0, dz: -2.4, lookDx: 0.0, lookDz: -3.4 },
      { dx: 4.2, dz: -2.2, lookDx: 4.2, lookDz: -3.2 },
      { dx: -4.2, dz: 1.4, lookDx: -4.2, lookDz: 0.4 },
      { dx: 0.0, dz: 1.8, lookDx: 0.0, lookDz: 0.8 },
      { dx: 4.2, dz: 1.4, lookDx: 4.2, lookDz: 0.4 },
    ],
  },
  "Разработка": {
    x: -24,
    z: 28,
    doorX: -24,
    doorZ: 22.5,
    boulevardZ: 14,
    bank: "south",
    width: 14,
    depth: 10,
    color: "#059669",
    stations: [
      { dx: -4.2, dz: -2.2, lookDx: -4.2, lookDz: -3.2 },
      { dx: 0.0, dz: -2.4, lookDx: 0.0, lookDz: -3.4 },
      { dx: 4.2, dz: -2.2, lookDx: 4.2, lookDz: -3.2 },
      { dx: -4.2, dz: 1.4, lookDx: -4.2, lookDz: 0.4 },
      { dx: 0.0, dz: 1.8, lookDx: 0.0, lookDz: 0.8 },
      { dx: 4.2, dz: 1.4, lookDx: 4.2, lookDz: 0.4 },
    ],
  },
  "Кафе": {
    x: 24,
    z: 28,
    doorX: 24,
    doorZ: 22.5,
    boulevardZ: 14,
    bank: "south",
    width: 14,
    depth: 10,
    color: "#d97706",
    stations: [
      { dx: -4.2, dz: -2.2, lookDx: -4.2, lookDz: -1.4 },
      { dx: 0.0, dz: -2.4, lookDx: 0.0, lookDz: -1.5 },
      { dx: 4.2, dz: -2.2, lookDx: 4.2, lookDz: -1.4 },
      { dx: -4.2, dz: 1.4, lookDx: -4.2, lookDz: 2.2 },
      { dx: 0.0, dz: 1.8, lookDx: 0.0, lookDz: 2.6 },
      { dx: 4.2, dz: 1.4, lookDx: 4.2, lookDz: 2.2 },
    ],
  },
};

export const BRIDGE_X = [-26, 26];

export function getStationPosition(buildingName, stationIndex = 0) {
  const meta = PARIS_BUILDINGS[buildingName] || PARIS_BUILDINGS["Академия"];
  const station = meta.stations[stationIndex % meta.stations.length];
  return {
    x: meta.x + station.dx,
    z: meta.z + station.dz,
    lookAtX: meta.x + station.lookDx,
    lookAtZ: meta.z + station.lookDz,
  };
}

function isInsideBuilding(pos, meta) {
  return (
    Math.abs(pos.x - meta.x) <= meta.width / 2 + 0.5 &&
    Math.abs(pos.z - meta.z) <= meta.depth / 2 + 0.5
  );
}

/**
 * Build realistic Parisian street route:
 * door -> boulevard -> (optional Seine bridge) -> boulevard -> door -> interior station.
 */
export function buildParisRoute(fromPos, fromBuildingName, toBuildingName, stationIndex = 0) {
  const toMeta = PARIS_BUILDINGS[toBuildingName] || PARIS_BUILDINGS["Академия"];
  const station = getStationPosition(toBuildingName, stationIndex);

  if (isInsideBuilding(fromPos, toMeta)) {
    return [station];
  }

  const waypoints = [];
  const fromMeta =
    PARIS_BUILDINGS[fromBuildingName] ||
    Object.values(PARIS_BUILDINGS).find((m) => isInsideBuilding(fromPos, m));

  if (fromMeta && isInsideBuilding(fromPos, fromMeta)) {
    waypoints.push({ x: fromMeta.doorX, z: fromMeta.doorZ });
    waypoints.push({ x: fromMeta.doorX, z: fromMeta.boulevardZ });
  } else {
    const startBank = fromPos.z < 0 ? "north" : "south";
    const startBvdZ = startBank === "north" ? -14 : 14;
    if (Math.abs(fromPos.z - startBvdZ) > 1.0) {
      waypoints.push({ x: fromPos.x, z: startBvdZ });
    }
  }

  const startBank = fromPos.z < 0 ? "north" : "south";
  const startBvdZ = startBank === "north" ? -14 : 14;

  if (startBank !== toMeta.bank) {
    const avgX = (fromPos.x + toMeta.doorX) * 0.5;
    const bridgeX = Math.abs(BRIDGE_X[0] - avgX) <= Math.abs(BRIDGE_X[1] - avgX)
      ? BRIDGE_X[0]
      : BRIDGE_X[1];

    waypoints.push({ x: bridgeX, z: startBvdZ });
    waypoints.push({ x: bridgeX, z: 0 });
    waypoints.push({ x: bridgeX, z: toMeta.boulevardZ });
  }

  waypoints.push({ x: toMeta.doorX, z: toMeta.boulevardZ });
  waypoints.push({ x: toMeta.doorX, z: toMeta.doorZ });
  waypoints.push(station);

  // Deduplicate waypoints closer than 0.4 units
  const filtered = [];
  let prev = fromPos;
  for (const pt of waypoints) {
    const d = Math.hypot(pt.x - prev.x, pt.z - prev.z);
    if (d > 0.4) {
      filtered.push(pt);
      prev = pt;
    }
  }
  return filtered.length > 0 ? filtered : [station];
}
