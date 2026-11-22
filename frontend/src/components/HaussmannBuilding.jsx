import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { PARIS_BUILDINGS } from "../scene/pathfinding";
import {
  SHARED_GEOMETRIES,
  SHARED_MATERIALS,
  getAwningMaterial,
  getMonitorMaterial,
} from "../scene/sharedAssets";
import ParisSign3D from "./ParisSign3D";

function DeskStation({ position, rotationY = 0, monitorMat }) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Desk top */}
      <mesh
        geometry={SHARED_GEOMETRIES.deskTop}
        material={SHARED_MATERIALS.deskWood}
        position={[0, 0.72, 0]}
        castShadow
        receiveShadow
      />
      {/* Desk legs */}
      <mesh geometry={SHARED_GEOMETRIES.deskLeg} material={SHARED_MATERIALS.metalFrame} position={[-0.78, 0.34, -0.35]} />
      <mesh geometry={SHARED_GEOMETRIES.deskLeg} material={SHARED_MATERIALS.metalFrame} position={[0.78, 0.34, -0.35]} />
      <mesh geometry={SHARED_GEOMETRIES.deskLeg} material={SHARED_MATERIALS.metalFrame} position={[-0.78, 0.34, 0.35]} />
      <mesh geometry={SHARED_GEOMETRIES.deskLeg} material={SHARED_MATERIALS.metalFrame} position={[0.78, 0.34, 0.35]} />

      {/* Glowing monitor */}
      <mesh
        geometry={SHARED_GEOMETRIES.monitorStand}
        material={SHARED_MATERIALS.metalFrame}
        position={[0, 0.85, -0.22]}
      />
      <mesh
        geometry={SHARED_GEOMETRIES.monitorScreen}
        material={monitorMat}
        position={[0, 1.15, -0.22]}
      />

      {/* Chair */}
      <mesh
        geometry={SHARED_GEOMETRIES.chairSeat}
        material={SHARED_MATERIALS.chairSeat}
        position={[0, 0.44, 0.56]}
      />
      <mesh
        geometry={SHARED_GEOMETRIES.chairBack}
        material={SHARED_MATERIALS.chairSeat}
        position={[0, 0.7, 0.78]}
      />
    </group>
  );
}

function CafeBistroTable({ position, umbrellaColor = null }) {
  return (
    <group position={position}>
      <mesh
        geometry={SHARED_GEOMETRIES.cafeTablePedestal}
        material={SHARED_MATERIALS.wroughtIron}
        position={[0, 0.36, 0]}
      />
      <mesh
        geometry={SHARED_GEOMETRIES.cafeTableTop}
        material={SHARED_MATERIALS.marbleTable}
        position={[0, 0.72, 0]}
        castShadow
      />
      <mesh
        geometry={SHARED_GEOMETRIES.coffeeCup}
        material={SHARED_MATERIALS.brassMetal}
        position={[0.18, 0.8, 0.12]}
      />
      <mesh
        geometry={SHARED_GEOMETRIES.chairSeat}
        material={SHARED_MATERIALS.chairSeat}
        position={[-0.75, 0.42, 0]}
        scale={[0.8, 1, 0.8]}
      />
      <mesh
        geometry={SHARED_GEOMETRIES.chairSeat}
        material={SHARED_MATERIALS.chairSeat}
        position={[0.75, 0.42, 0]}
        scale={[0.8, 1, 0.8]}
      />
      {umbrellaColor && (
        <group>
          <mesh position={[0, 1.55, 0]} material={SHARED_MATERIALS.brassMetal}>
            <cylinderGeometry args={[0.04, 0.04, 1.65, 6]} />
          </mesh>
          <mesh position={[0, 2.35, 0]} castShadow>
            <coneGeometry args={[1.15, 0.45, 8]} />
            <meshStandardMaterial color={umbrellaColor} roughness={0.6} />
          </mesh>
        </group>
      )}
    </group>
  );
}

function AcademyHologram({ color }) {
  const coreRef = useRef();
  const ringARef = useRef();
  const ringBRef = useRef();

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (coreRef.current) {
      coreRef.current.rotation.y += dt * 1.1;
      coreRef.current.rotation.x += dt * 0.45;
    }
    if (ringARef.current) ringARef.current.rotation.z += dt * 0.9;
    if (ringBRef.current) ringBRef.current.rotation.x -= dt * 0.8;
  });

  return (
    <group position={[0, 0.15, 0]}>
      {/* Base projector pad */}
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[1.25, 1.45, 0.24, 20]} />
        <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.28} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.26, 0]}>
        <ringGeometry args={[0.95, 1.15, 24]} />
        <meshBasicMaterial color="#38bdf8" />
      </mesh>
      {/* Floating hologram core */}
      <mesh ref={coreRef} position={[0, 1.55, 0]}>
        <icosahedronGeometry args={[0.62, 0]} />
        <meshStandardMaterial
          color="#bae6fd"
          emissive={color}
          emissiveIntensity={1.4}
          transparent
          opacity={0.86}
        />
      </mesh>
      <mesh ref={ringARef} position={[0, 1.55, 0]} rotation={[Math.PI / 2.2, 0, 0]}>
        <torusGeometry args={[1.08, 0.045, 8, 32]} />
        <meshBasicMaterial color="#38bdf8" />
      </mesh>
      <mesh ref={ringBRef} position={[0, 1.55, 0]} rotation={[0.4, 0.5, 0]}>
        <torusGeometry args={[0.88, 0.035, 8, 32]} />
        <meshBasicMaterial color="#93c5fd" />
      </mesh>
    </group>
  );
}

function DepartmentInterior({ name, color, doorSign }) {
  const monitorMat = useMemo(() => getMonitorMaterial(color), [color]);
  const meta = PARIS_BUILDINGS[name] || PARIS_BUILDINGS["Академия"];
  const backZ = -doorSign * (meta.depth / 2 - 0.72);

  if (name === "Кафе") {
    return (
      <group>
        {/* Espresso counter along back wall */}
        <mesh position={[0, 0.58, backZ + doorSign * 0.45]} castShadow>
          <boxGeometry args={[6.4, 1.05, 0.95]} />
          <meshStandardMaterial color="#784b2a" roughness={0.65} />
        </mesh>
        <mesh position={[-1.4, 1.32, backZ + doorSign * 0.45]} material={SHARED_MATERIALS.brassMetal}>
          <boxGeometry args={[1.1, 0.46, 0.55]} />
        </mesh>
        <mesh position={[1.4, 1.28, backZ + doorSign * 0.45]}>
          <boxGeometry args={[1.5, 0.38, 0.6]} />
          <meshStandardMaterial color="#e0f2fe" transparent opacity={0.6} />
        </mesh>

        {meta.stations.map((s, idx) => (
          <CafeBistroTable key={idx} position={[s.dx, 0.1, s.dz]} />
        ))}
      </group>
    );
  }

  return (
    <group>
      {name === "Академия" && <AcademyHologram color={color} />}

      {/* Back wall departmental focal element */}
      {name === "Академия" && (
        <mesh position={[0, 0.72, backZ]} material={SHARED_MATERIALS.bookshelfWood}>
          <boxGeometry args={[7.2, 1.15, 0.55]} />
        </mesh>
      )}
      {name === "Аналитика" && (
        <mesh position={[0, 0.92, backZ]} material={monitorMat}>
          <boxGeometry args={[6.4, 1.05, 0.18]} />
        </mesh>
      )}
      {name === "Контент-Завод" && (
        <mesh position={[0, 0.92, backZ]} material={monitorMat}>
          <boxGeometry args={[6.0, 1.05, 0.18]} />
        </mesh>
      )}
      {name === "Разработка" && (
        <group position={[0, 0.65, backZ]}>
          {[-2.4, 0, 2.4].map((rx, idx) => (
            <group key={idx} position={[rx, 0, 0]}>
              <mesh material={SHARED_MATERIALS.darkServer}>
                <boxGeometry args={[1.2, 1.15, 0.6]} />
              </mesh>
              <mesh position={[0, 0.15, doorSign * 0.32]} material={monitorMat}>
                <boxGeometry args={[0.9, 0.12, 0.04]} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {/* Desks & glowing monitors */}
      {meta.stations.map((s, idx) => {
        const rotY = name === "Академия"
          ? Math.atan2(-s.dx, -s.dz)
          : doorSign === 1 ? 0 : Math.PI;
        return (
          <DeskStation
            key={idx}
            position={[s.dx, 0.1, s.dz]}
            rotationY={rotY}
            monitorMat={monitorMat}
          />
        );
      })}
    </group>
  );
}

/**
 * Parisian Haussmannian building with permanent cutaway lower room & animated removable upper floors + mansard roof.
 */
export default function HaussmannBuilding({
  building,
  isCutaway = false,
  onSelectBuilding,
}) {
  const meta = PARIS_BUILDINGS[building.name] || PARIS_BUILDINGS["Академия"];
  const width = meta.width;
  const depth = meta.depth;
  const doorSign = meta.bank === "north" ? 1 : -1;
  const wallWingWidth = (width - 3.6) / 2;

  const upperRef = useRef();

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const grp = upperRef.current;
    if (!grp) return;

    const targetY = isCutaway ? 11.5 : 0;
    const targetScale = isCutaway ? 0.05 : 1;
    if (!isCutaway && !grp.visible) {
      grp.visible = true;
    }

    grp.position.y = THREE.MathUtils.lerp(grp.position.y, targetY, dt * 7);
    const s = THREE.MathUtils.lerp(grp.scale.y, targetScale, dt * 8);
    grp.scale.set(1, Math.max(0.01, s), 1);

    if (isCutaway && grp.position.y > 9.2) {
      grp.visible = false;
    }
  });

  const windowCols = useMemo(() => {
    const cols = [];
    for (let wx = -width / 2 + 2.0; wx <= width / 2 - 2.0; wx += 2.6) {
      cols.push(wx);
    }
    return cols;
  }, [width]);

  return (
    <group
      position={[building.x, 0, building.z]}
      onClick={(e) => {
        if (e.delta > 5) return;
        e.stopPropagation();
        onSelectBuilding?.(building.id);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        document.body.style.cursor = "auto";
      }}
    >
      {/* Stone terrace plinth */}
      <mesh position={[0, 0.08, 0]} receiveShadow>
        <boxGeometry args={[width + 1.4, 0.16, depth + 1.4]} />
        <meshStandardMaterial color="#dfd4bf" roughness={0.86} />
      </mesh>

      {/* French Oak Parquet Floor */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.18, 0]}
        material={SHARED_MATERIALS.parquetFloor}
        receiveShadow
      >
        <planeGeometry args={[width - 0.35, depth - 0.35]} />
      </mesh>

      {/* Permanent Lower Cutaway Perimeter Walls (height 1.25) */}
      {/* Back wall */}
      <mesh
        position={[0, 0.72, -doorSign * (depth / 2 - 0.18)]}
        material={SHARED_MATERIALS.limestoneLower}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[width, 1.25, 0.35]} />
      </mesh>
      {/* Left & Right walls */}
      <mesh
        position={[-(width / 2 - 0.18), 0.72, 0]}
        material={SHARED_MATERIALS.limestoneLower}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[0.35, 1.25, depth]} />
      </mesh>
      <mesh
        position={[width / 2 - 0.18, 0.72, 0]}
        material={SHARED_MATERIALS.limestoneLower}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[0.35, 1.25, depth]} />
      </mesh>
      {/* Front wings leaving wide central doorway open */}
      <mesh
        position={[-(width / 2 - wallWingWidth / 2), 0.72, doorSign * (depth / 2 - 0.18)]}
        material={SHARED_MATERIALS.limestoneLower}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[wallWingWidth, 1.25, 0.35]} />
      </mesh>
      <mesh
        position={[width / 2 - wallWingWidth / 2, 0.72, doorSign * (depth / 2 - 0.18)]}
        material={SHARED_MATERIALS.limestoneLower}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[wallWingWidth, 1.25, 0.35]} />
      </mesh>

      {/* Interior stations & department equipment */}
      <DepartmentInterior name={building.name} color={building.color} doorSign={doorSign} />

      {/* Cafe outdoor sidewalk bistro tables + potted cypress shrubs */}
      {building.name === "Кафе" && (
        <group position={[0, 0, doorSign * (depth / 2 + 2.1)]}>
          <CafeBistroTable position={[-3.4, 0, 0]} umbrellaColor="#d97706" />
          <CafeBistroTable position={[3.4, 0, 0]} umbrellaColor="#b45309" />
          {[-5.5, 5.5].map((px, idx) => (
            <group key={idx} position={[px, 0.2, -0.5]}>
              <mesh position={[0, 0.25, 0]} material={SHARED_MATERIALS.deskWood}>
                <cylinderGeometry args={[0.32, 0.24, 0.45, 10]} />
              </mesh>
              <mesh position={[0, 0.85, 0]} castShadow>
                <coneGeometry args={[0.38, 1.05, 8]} />
                <meshStandardMaterial color="#3c7d36" roughness={0.85} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {/* Removable Upper Haussmannian Facade + Slate Mansard Roof */}
      <group ref={upperRef}>
        {/* Main cream limestone upper stories */}
        <mesh
          position={[0, 4.1, 0]}
          material={SHARED_MATERIALS.limestoneWall}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[width, 5.5, depth]} />
        </mesh>

        {/* Stone cornice bands */}
        <mesh position={[0, 1.45, 0]} material={SHARED_MATERIALS.limestoneTrim}>
          <boxGeometry args={[width + 0.34, 0.24, depth + 0.34]} />
        </mesh>
        <mesh position={[0, 3.88, 0]} material={SHARED_MATERIALS.limestoneTrim}>
          <boxGeometry args={[width + 0.2, 0.14, depth + 0.2]} />
        </mesh>
        <mesh position={[0, 6.82, 0]} material={SHARED_MATERIALS.limestoneTrim}>
          <boxGeometry args={[width + 0.52, 0.34, depth + 0.52]} />
        </mesh>

        {/* Framed entrance stone portal */}
        <group position={[0, 1.25, doorSign * (depth / 2 + 0.08)]}>
          <mesh position={[-1.85, 0, 0]} material={SHARED_MATERIALS.limestoneTrim}>
            <boxGeometry args={[0.36, 2.2, 0.26]} />
          </mesh>
          <mesh position={[1.85, 0, 0]} material={SHARED_MATERIALS.limestoneTrim}>
            <boxGeometry args={[0.36, 2.2, 0.26]} />
          </mesh>
          <mesh position={[0, 1.15, 0]} material={SHARED_MATERIALS.limestoneTrim}>
            <boxGeometry args={[4.1, 0.32, 0.32]} />
          </mesh>
        </group>

        {/* Front & Back Haussmannian Windows with Stone Surrounds + Wrought Iron Juliet Balconies */}
        {windowCols.map((wx, idx) => (
          <group key={idx}>
            {[2.85, 5.05].map((wy, rowIdx) => (
              <group key={rowIdx}>
                {/* Front facade window surround & glass */}
                <mesh
                  position={[wx, wy, doorSign * (depth / 2 + 0.02)]}
                  material={SHARED_MATERIALS.limestoneTrim}
                >
                  <boxGeometry args={[1.4, 1.68, 0.06]} />
                </mesh>
                <mesh
                  position={[wx, wy, doorSign * (depth / 2 + 0.05)]}
                  material={SHARED_MATERIALS.windowGlass}
                >
                  <boxGeometry args={[1.15, 1.44, 0.06]} />
                </mesh>
                <mesh
                  position={[wx, wy - 0.52, doorSign * (depth / 2 + 0.15)]}
                  material={SHARED_MATERIALS.wroughtIron}
                >
                  <boxGeometry args={[1.38, 0.32, 0.14]} />
                </mesh>

                {/* Back facade window */}
                <mesh
                  position={[wx, wy, -doorSign * (depth / 2 + 0.02)]}
                  material={SHARED_MATERIALS.limestoneTrim}
                >
                  <boxGeometry args={[1.4, 1.68, 0.06]} />
                </mesh>
                <mesh
                  position={[wx, wy, -doorSign * (depth / 2 + 0.05)]}
                  material={SHARED_MATERIALS.windowGlass}
                >
                  <boxGeometry args={[1.15, 1.44, 0.06]} />
                </mesh>
              </group>
            ))}
          </group>
        ))}

        {/* Striped Parisian fabric storefront awning */}
        <mesh
          position={[0, 2.38, doorSign * (depth / 2 + 0.72)]}
          rotation={[doorSign * 0.36, 0, 0]}
          material={getAwningMaterial(building.color)}
          castShadow
        >
          <boxGeometry args={[4.5, 0.16, 1.6]} />
        </mesh>

        {/* Dark-grey standing-seam slate Mansard roof aligned flush with rectangular facade */}
        <mesh
          position={[0, 8.2, 0]}
          rotation={[0, Math.PI / 4, 0]}
          scale={[1, 1, depth / width]}
          material={SHARED_MATERIALS.mansardRoof}
          castShadow
        >
          <cylinderGeometry args={[width * 0.54, width * 0.71, 2.5, 4]} />
        </mesh>

        {/* Parisian dormer windows (lucarnes) along front mansard slope */}
        {[-3.4, 0, 3.4].map((dx, idx) => (
          <group key={idx} position={[dx, 7.95, doorSign * (depth * 0.44)]}>
            <mesh material={SHARED_MATERIALS.limestoneTrim}>
              <boxGeometry args={[1.1, 1.15, 0.7]} />
            </mesh>
            <mesh position={[0, 0, doorSign * 0.37]} material={SHARED_MATERIALS.windowGlass}>
              <boxGeometry args={[0.74, 0.85, 0.06]} />
            </mesh>
            <mesh position={[0, 0.72, 0]} material={SHARED_MATERIALS.mansardRoof}>
              <coneGeometry args={[0.78, 0.45, 4]} />
            </mesh>
          </group>
        ))}

        {/* Zinc roof ridge cap & terracotta chimney pots */}
        <mesh position={[0, 9.52, 0]} material={SHARED_MATERIALS.wroughtIron}>
          <boxGeometry args={[width * 0.74, 0.16, depth * 0.74]} />
        </mesh>
        {[-width * 0.25, width * 0.25].map((cx, idx) => (
          <group key={idx} position={[cx, 9.95, 0]}>
            <mesh material={SHARED_MATERIALS.limestoneTrim}>
              <boxGeometry args={[0.65, 0.75, 0.65]} />
            </mesh>
            <mesh position={[0, 0.52, 0]} material={SHARED_MATERIALS.deskWood}>
              <cylinderGeometry args={[0.14, 0.16, 0.38, 8]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Rooftop Parisian enamel plaque (auto-hidden when inside cutaway) */}
      <ParisSign3D
        position={[0, 11.4, 0]}
        title={building.name.toUpperCase()}
        subtitle={`Агентов: ${building.total_agents ?? 4} (${building.active_agents ?? 0} акт.)`}
        color={building.color}
        hidden={isCutaway}
      />
    </group>
  );
}
