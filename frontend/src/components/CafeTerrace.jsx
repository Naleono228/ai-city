import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { CAFE_TERRACE_TABLES } from "../scene/pathfinding";
import { SHARED_GEOMETRIES, SHARED_MATERIALS, getAwningMaterial } from "../scene/sharedAssets";

/**
 * Instanced Parisian sidewalk terrace for Кафе «Нейро» with 6 tables, 12 chairs, and striped umbrellas.
 */
export default function CafeTerrace() {
  const pedRef = useRef();
  const topRef = useRef();
  const cupRef = useRef();
  const poleRef = useRef();
  const chairRef = useRef();
  const umbARef = useRef();
  const umbBRef = useRef();

  const umbMatA = useMemo(() => getAwningMaterial("#d97706"), []);
  const umbMatB = useMemo(() => getAwningMaterial("#b45309"), []);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    let idxA = 0;
    let idxB = 0;

    CAFE_TERRACE_TABLES.forEach(([tx, tz], i) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);

      dummy.position.set(tx, 0.36, tz);
      dummy.updateMatrix();
      pedRef.current.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, 0.72, tz);
      dummy.updateMatrix();
      topRef.current.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx + 0.18, 0.8, tz + 0.12);
      dummy.updateMatrix();
      cupRef.current.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, 1.55, tz);
      dummy.updateMatrix();
      poleRef.current.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, 2.35, tz);
      dummy.updateMatrix();
      if (i % 2 === 0) {
        umbARef.current.setMatrixAt(idxA++, dummy.matrix);
      } else {
        umbBRef.current.setMatrixAt(idxB++, dummy.matrix);
      }

      dummy.scale.set(0.8, 1, 0.8);
      dummy.position.set(tx - 0.75, 0.42, tz);
      dummy.updateMatrix();
      chairRef.current.setMatrixAt(i * 2, dummy.matrix);

      dummy.position.set(tx + 0.75, 0.42, tz);
      dummy.updateMatrix();
      chairRef.current.setMatrixAt(i * 2 + 1, dummy.matrix);
    });

    [
      pedRef.current,
      topRef.current,
      cupRef.current,
      poleRef.current,
      chairRef.current,
      umbARef.current,
      umbBRef.current,
    ].forEach((m) => {
      if (m) m.instanceMatrix.needsUpdate = true;
    });
  }, []);

  const tableCount = CAFE_TERRACE_TABLES.length;

  return (
    <group>
      <instancedMesh
        ref={pedRef}
        args={[SHARED_GEOMETRIES.cafeTablePedestal, SHARED_MATERIALS.wroughtIron, tableCount]}
      />
      <instancedMesh
        ref={topRef}
        args={[SHARED_GEOMETRIES.cafeTableTop, SHARED_MATERIALS.marbleTable, tableCount]}
        castShadow
      />
      <instancedMesh
        ref={cupRef}
        args={[SHARED_GEOMETRIES.coffeeCup, SHARED_MATERIALS.brassMetal, tableCount]}
      />
      <instancedMesh
        ref={chairRef}
        args={[SHARED_GEOMETRIES.chairSeat, SHARED_MATERIALS.chairSeat, tableCount * 2]}
      />
      <instancedMesh ref={poleRef} args={[null, SHARED_MATERIALS.brassMetal, tableCount]}>
        <cylinderGeometry args={[0.04, 0.04, 1.65, 6]} />
      </instancedMesh>
      <instancedMesh ref={umbARef} args={[null, umbMatA, 3]} castShadow>
        <coneGeometry args={[1.15, 0.45, 8]} />
      </instancedMesh>
      <instancedMesh ref={umbBRef} args={[null, umbMatB, 3]} castShadow>
        <coneGeometry args={[1.15, 0.45, 8]} />
      </instancedMesh>

      {/* Potted Parisian cypresses flanking terrace */}
      {[-7.4, 7.4].map((px, idx) => (
        <group key={idx} position={[px, 0.2, -6.4]}>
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
  );
}
