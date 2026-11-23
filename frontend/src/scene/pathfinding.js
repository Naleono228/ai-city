export const ACADEMY_STAND_X = [-5.8, -2.9, 0, 2.9, 5.8];
export const ACADEMY_STAND_Z = -2.6;

export const CAFE_TERRACE_TABLES = [
  [-6.0, -7.2],
  [-3.4, -7.2],
  [3.4, -7.2],
  [6.0, -7.2],
  [-4.7, -9.4],
  [4.7, -9.4],
];

export const CAFE_TERRACE_SEATS = [
  ...CAFE_TERRACE_TABLES.map(([tx, tz]) => ({
    dx: tx - 0.75,
    dz: tz,
    lookDx: tx,
    lookDz: tz,
  })),
  ...CAFE_TERRACE_TABLES.map(([tx, tz]) => ({
    dx: tx + 0.75,
    dz: tz,
    lookDx: tx,
    lookDz: tz,
  })),
];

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
      { dx: 2.9, dz: -3.9, lookDx: 2.9, lookDz: -2.6 },
      { dx: -6.0, dz: 3.0, lookDx: -6.0, lookDz: 2.0 },
      { dx: -4.2, dz: 3.0, lookDx: -4.2, lookDz: 2.0 },
      { dx: -2.5, dz: 3.0, lookDx: -2.5, lookDz: 2.0 },
      { dx: 2.5, dz: 3.0, lookDx: 2.5, lookDz: 2.0 },
      { dx: 4.2, dz: 3.0, lookDx: 4.2, lookDz: 2.0 },
      { dx: 6.0, dz: 3.0, lookDx: 6.0, lookDz: 2.0 },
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
      { dx: -4.8, dz: -2.2, lookDx: -4.8, lookDz: -3.2 },
      { dx: -1.6, dz: -2.2, lookDx: -1.6, lookDz: -3.2 },
      { dx: 1.6, dz: -2.2, lookDx: 1.6, lookDz: -3.2 },
      { dx: 4.8, dz: -2.2, lookDx: 4.8, lookDz: -3.2 },
      { dx: -4.2, dz: 1.6, lookDx: -4.2, lookDz: 0.6 },
      { dx: 0.0, dz: 2.0, lookDx: 0.0, lookDz: 1.0 },
      { dx: 4.2, dz: 1.6, lookDx: 4.2, lookDz: 0.6 },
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
      { dx: -4.8, dz: -2.2, lookDx: -4.8, lookDz: -3.2 },
      { dx: -1.6, dz: -2.2, lookDx: -1.6, lookDz: -3.2 },
      { dx: 1.6, dz: -2.2, lookDx: 1.6, lookDz: -3.2 },
      { dx: 4.8, dz: -2.2, lookDx: 4.8, lookDz: -3.2 },
      { dx: -4.2, dz: 1.6, lookDx: -4.2, lookDz: 0.6 },
      { dx: 0.0, dz: 2.0, lookDx: 0.0, lookDz: 1.0 },
      { dx: 4.2, dz: 1.6, lookDx: 4.2, lookDz: 0.6 },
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
      { dx: -4.8, dz: -2.2, lookDx: -4.8, lookDz: -3.2 },
      { dx: -1.6, dz: -2.2, lookDx: -1.6, lookDz: -3.2 },
      { dx: 1.6, dz: -2.2, lookDx: 1.6, lookDz: -3.2 },
      { dx: 4.8, dz: -2.2, lookDx: 4.8, lookDz: -3.2 },
      { dx: -4.2, dz: 1.6, lookDx: -4.2, lookDz: 0.6 },
      { dx: 0.0, dz: 2.0, lookDx: 0.0, lookDz: 1.0 },
      { dx: 4.2, dz: 1.6, lookDx: 4.2, lookDz: 0.6 },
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
      { dx: 0.0, dz: 4.45, lookDx: 0.0, lookDz: 3.5 },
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
  const idx = stationIndex % meta.stations.length;
  const station = meta.stations[idx];

  if (buildingName === "Кафе") {
    if (idx === 0) {
      return {
        x: meta.x + station.dx,
        z: meta.z + station.dz,
        lookAtX: meta.x + station.lookDx,
        lookAtZ: meta.z + station.lookDz,
        seated: false,
      };
    }
    const side = idx % 2 === 0 ? 0.92 : -0.92;
    return {
      x: meta.x + station.dx + side,
      z: meta.z + station.dz,
      lookAtX: meta.x + station.dx,
      lookAtZ: meta.z + station.dz,
      seated: true,
    };
  }

  const isDesk = buildingName !== "Академия" || idx >= 1;
  if (!isDesk) {
    return {
      x: meta.x + station.dx,
      z: meta.z + station.dz,
      lookAtX: meta.x + station.lookDx,
      lookAtZ: meta.z + station.lookDz,
      seated: false,
    };
  }

  const vx = station.dx - station.lookDx;
  const vz = station.dz - station.lookDz;
  const len = Math.hypot(vx, vz) || 1;
  const seatOffset = (buildingName === "Академия" ? 0.8 : 1.0) * 0.95;

  return {
    x: meta.x + station.dx + (vx / len) * seatOffset,
    z: meta.z + station.dz + (vz / len) * seatOffset,
    lookAtX: meta.x + station.lookDx,
    lookAtZ: meta.z + station.lookDz,
    seated: true,
  };
}

export function getAcademyStandPosition(stage = 1, slot = 0) {
  const acad = PARIS_BUILDINGS["Академия"];
  const idx = Math.max(0, Math.min(4, (stage || 1) - 1));
  const sx = ACADEMY_STAND_X[idx];
  return {
    x: acad.x + sx + (slot ? 0.5 : -0.5),
    z: acad.z - 1.2,
    lookAtX: acad.x + sx,
    lookAtZ: acad.z + ACADEMY_STAND_Z,
    buildingName: "Академия",
    outdoor: false,
    seated: false,
  };
}

export function getAgentTarget(agent) {
  const kind = agent.station_kind || "home";
  if (kind === "academy") {
    const stage = agent.academy_stage ?? ((agent.station_index ?? 0) + 1);
    const slot = agent.academy_slot ?? 0;
    const pos = getAcademyStandPosition(stage, slot);
    return {
      ...pos,
      key: `academy:${stage}:${slot}`,
    };
  }
  if (kind === "terrace") {
    const cafe = PARIS_BUILDINGS["Кафе"];
    const idx = (agent.station_index ?? 0) % CAFE_TERRACE_SEATS.length;
    const seat = CAFE_TERRACE_SEATS[idx];
    return {
      x: cafe.x + seat.dx,
      z: cafe.z + seat.dz,
      lookAtX: cafe.x + seat.lookDx,
      lookAtZ: cafe.z + seat.lookDz,
      buildingName: "Кафе",
      outdoor: true,
      seated: true,
      key: `terrace:${idx}`,
    };
  }
  const bName = agent.target_building_name || agent.building_name || "Академия";
  const idx = agent.station_index ?? 0;
  const pos = getStationPosition(bName, idx);
  return {
    ...pos,
    buildingName: bName,
    outdoor: false,
    key: `home:${bName}:${idx}`,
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
 * door -> boulevard -> (optional Seine bridge) -> boulevard -> door/terrace -> destination.
 */
export function buildParisRoute(fromPos, fromBuildingName, toBuildingName, target) {
  const toMeta = PARIS_BUILDINGS[toBuildingName] || PARIS_BUILDINGS["Академия"];
  const dest =
    typeof target === "number"
      ? { ...getStationPosition(toBuildingName, target), outdoor: false }
      : target;

  if (!dest.outdoor && isInsideBuilding(fromPos, toMeta)) {
    return [{ x: dest.x, z: dest.z }];
  }

  const waypoints = [];
  const fromMeta =
    PARIS_BUILDINGS[fromBuildingName] ||
    Object.values(PARIS_BUILDINGS).find((m) => isInsideBuilding(fromPos, m));

  const startedInsideFrom = Boolean(fromMeta && isInsideBuilding(fromPos, fromMeta));

  if (dest.outdoor && startedInsideFrom && fromMeta === toMeta) {
    waypoints.push({ x: fromMeta.doorX, z: fromMeta.doorZ });
    waypoints.push({ x: dest.x, z: dest.z });
  } else {
    if (startedInsideFrom) {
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
      const bridgeX =
        Math.abs(BRIDGE_X[0] - avgX) <= Math.abs(BRIDGE_X[1] - avgX)
          ? BRIDGE_X[0]
          : BRIDGE_X[1];

      waypoints.push({ x: bridgeX, z: startBvdZ });
      waypoints.push({ x: bridgeX, z: 0 });
      waypoints.push({ x: bridgeX, z: toMeta.boulevardZ });
    }

    waypoints.push({ x: toMeta.doorX, z: toMeta.boulevardZ });
    if (dest.outdoor) {
      waypoints.push({ x: toMeta.doorX, z: dest.z });
    } else {
      waypoints.push({ x: toMeta.doorX, z: toMeta.doorZ });
    }
    waypoints.push({ x: dest.x, z: dest.z });
  }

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
  return filtered.length > 0 ? filtered : [{ x: dest.x, z: dest.z }];
}
