import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { ACADEMY_STAND_X, ACADEMY_STAND_Z } from "../scene/pathfinding";
import { SHARED_MATERIALS, makeBoardTexture } from "../scene/sharedAssets";

const BOOK_COLORS = ["#2563eb", "#e11d48", "#d97706", "#059669", "#7c3aed", "#0284c7"];

function wrapLines(text, maxChars = 34, maxLines = 3) {
  const words = (text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > maxChars) {
      if (cur) lines.push(cur);
      cur = w;
      if (lines.length >= maxLines) break;
    } else {
      cur = (cur + " " + w).trim();
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}

function StandBoard({ x, y = 2.0, z = ACADEMY_STAND_Z, width = 2.0, height = 1.0, texture, accent = "#2563eb" }) {
  return (
    <group position={[x, y, z]}>
      {/* Support post down to parquet */}
      <mesh position={[0, -y / 2, -0.06]} material={SHARED_MATERIALS.metalFrame}>
        <cylinderGeometry args={[0.04, 0.05, y, 6]} />
      </mesh>
      {/* Slim dark backing frame */}
      <mesh position={[0, 0, -0.04]} material={SHARED_MATERIALS.darkServer}>
        <boxGeometry args={[width + 0.12, height + 0.12, 0.06]} />
      </mesh>
      {/* Dynamic board face */}
      <mesh position={[0, 0, 0.01]}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial map={texture} />
      </mesh>
      {/* Top accent bar */}
      <mesh position={[0, height / 2 + 0.05, -0.02]}>
        <boxGeometry args={[width + 0.12, 0.05, 0.08]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.4} />
      </mesh>
    </group>
  );
}

function BookshelfWithBooks({ x, z }) {
  const booksRef = useRef();
  const count = 24;

  useLayoutEffect(() => {
    const mesh = booksRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const c = new THREE.Color();
    for (let i = 0; i < count; i += 1) {
      const shelf = Math.floor(i / 8);
      const col = i % 8;
      dummy.position.set(-0.92 + col * 0.26, -0.62 + shelf * 0.56, 0.06);
      dummy.scale.set(1, 0.8 + ((i * 7) % 3) * 0.12, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      c.set(BOOK_COLORS[i % BOOK_COLORS.length]);
      mesh.setColorAt(i, c);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, []);

  return (
    <group position={[x, 1.18, z]}>
      <mesh material={SHARED_MATERIALS.bookshelfWood} castShadow>
        <boxGeometry args={[2.4, 2.0, 0.5]} />
      </mesh>
      <instancedMesh ref={booksRef} args={[null, null, count]}>
        <boxGeometry args={[0.16, 0.34, 0.44]} />
        <meshStandardMaterial color="#ffffff" roughness={0.65} />
      </instancedMesh>
    </group>
  );
}

/**
 * 5-stage Academy conveyor stands left-to-right inside «Академия».
 */
export default function AcademyStands({ academy, color = "#2563eb" }) {
  const archMatRef = useRef();
  const archGroupRef = useRef();
  const lastPassRef = useRef(academy?.last_pass_at || null);
  const pulseTimerRef = useRef(0);

  useEffect(() => {
    const nextPass = academy?.last_pass_at || null;
    if (nextPass && nextPass !== lastPassRef.current) {
      lastPassRef.current = nextPass;
      pulseTimerRef.current = 2.5;
    }
  }, [academy?.last_pass_at]);

  useFrame((state, delta) => {
    if (!archMatRef.current || !archGroupRef.current) return;
    if (pulseTimerRef.current > 0) {
      pulseTimerRef.current = Math.max(0, pulseTimerRef.current - Math.min(delta, 0.05));
      const p = pulseTimerRef.current / 2.5;
      archMatRef.current.emissiveIntensity = 0.55 + p * 1.8;
      const s = 1 + 0.08 * Math.sin(state.clock.elapsedTime * 12) * p;
      archGroupRef.current.scale.set(s, s, s);
    } else {
      archMatRef.current.emissiveIntensity = 0.45;
      archGroupRef.current.scale.set(1, 1, 1);
    }
  });

  const activeList = academy?.active || [];
  const recentList = academy?.recent || [];

  const stage2Session = activeList.find((s) => s.stage === 2) || activeList[0] || recentList[0] || null;
  const stage3Session = activeList.find((s) => s.stage === 3) || activeList[0] || recentList[0] || null;
  const stage4Session = activeList.find((s) => s.stage === 4) || recentList[0] || null;

  // Stand 1 texture
  const tex1Key = `s1:${(academy?.etalons || []).length}:${color}`;
  const tex1 = useMemo(
    () =>
      makeBoardTexture({
        title: "1 · ЗНАНИЯ",
        tag: `${(academy?.etalons || []).length} эт.`,
        accent: color,
        lines: [
          { text: "✓ Эталоны ХОРОШО", color: "#4ade80" },
          { text: "✕ Примеры ПЛОХО", color: "#f87171" },
          { text: "• Правила кварталов city.db", color: "#cbd5e1" },
        ],
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tex1Key]
  );

  // Stand 2 texture
  const s2Tag = stage2Session?.case_tag || "Прошлая ошибка";
  const s2Case = stage2Session?.case_text || "Кейс из прошлых задач и правок";
  const tex2Key = `s2:${s2Tag}:${s2Case.slice(0, 80)}`;
  const tex2 = useMemo(() => {
    const tagAccent = s2Tag === "Прошлая ошибка" ? "#dc2626" : "#d97706";
    const wrapped = wrapLines(s2Case, 34, 3);
    return makeBoardTexture({
      title: "2 · ЗАДАЧА",
      tag: s2Tag.slice(0, 16),
      accent: tagAccent,
      lines: [
        { text: stage2Session?.agent_name ? `Стажёр: ${stage2Session.agent_name}` : "Реальный кейс", color: "#fde68a" },
        ...wrapped.map((ln) => ({ text: ln, color: "#e2e8f0" })),
      ],
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tex2Key]);

  // Stand 3 main sign + 3 laptop screens
  const tex3 = useMemo(
    () =>
      makeBoardTexture({
        title: "3 · ЭКЗАМЕН",
        tag: "3/3 с нуля",
        accent: "#0ea5e9",
        lines: [
          { text: stage3Session?.agent_name ? `Экзамен: ${stage3Session.agent_name}` : "3 попытки с нуля", color: "#7dd3fc" },
          { text: "Попытка 1 · Попытка 2 · Попытка 3", color: "#e2e8f0" },
          { text: `Сдано: ${stage3Session?.solved ?? 0}/3`, color: "#4ade80" },
        ],
      }),
    [stage3Session?.agent_name, stage3Session?.solved]
  );

  const attempts = stage3Session?.attempts || [];
  const laptopTextures = useMemo(() => {
    return [1, 2, 3].map((n) => {
      const att = attempts.find((a) => a.n === n);
      const bg = !att ? "#1e293b" : att.ok ? "#14532d" : "#7f1d1d";
      const accent = !att ? "#64748b" : att.ok ? "#22c55e" : "#ef4444";
      const mark = !att ? "… Ожидание" : att.ok ? "✓ ВЕРНО" : "✕ ОШИБКА";
      return makeBoardTexture({
        title: `Попытка ${n}`,
        accent,
        bg,
        lines: [
          { text: mark, color: "#ffffff" },
          { text: att?.note || "Проверка", color: "#cbd5e1" },
        ],
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(attempts)]);

  // Stand 4 texture
  const cl = stage4Session?.checklist || [];
  const tex4Key = `s4:${stage4Session?.id || 0}:${JSON.stringify(cl)}`;
  const tex4 = useMemo(() => {
    const pick = (key, fallbackLabel) => {
      const it = cl.find((c) => c.key === key);
      if (!it) return { text: `• ${fallbackLabel}`, color: "#cbd5e1" };
      return {
        text: `${it.ok ? "✓" : "✕"} ${it.label}`,
        color: it.ok ? "#4ade80" : "#f87171",
      };
    };
    return makeBoardTexture({
      title: "4 · ПРОВЕРКА",
      tag: stage4Session?.reviewer_name || "Афина-01",
      accent: "#7c3aed",
      lines: [
        pick("numbers", "Нет выдуманных цифр"),
        pick("links", "Ссылки реальные"),
        pick("bans", "Запреты соблюдены"),
      ],
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tex4Key]);

  // Stand 5 texture
  const tex5 = useMemo(
    () =>
      makeBoardTexture({
        title: "5 · ✓ ЗАЧЁТ",
        tag: "+25 XP",
        accent: "#22c55e",
        bg: "#052e16",
        lines: [
          { text: "3/3 верных попыток", color: "#86efac" },
          { text: "Правило -> city.db", color: "#ffffff" },
          { text: recentList[0]?.status === "passed" ? `Последний: ${recentList[0].agent_name}` : "Выход в квартал", color: "#bbf7d0" },
        ],
      }),
    [recentList]
  );

  useEffect(() => () => tex1.dispose(), [tex1]);
  useEffect(() => () => tex2.dispose(), [tex2]);
  useEffect(() => () => tex3.dispose(), [tex3]);
  useEffect(() => () => tex4.dispose(), [tex4]);
  useEffect(() => () => tex5.dispose(), [tex5]);
  useEffect(() => () => laptopTextures.forEach((t) => t.dispose()), [laptopTextures]);

  return (
    <group>
      {/* Stand 1: ЗНАНИЯ + Bookshelf */}
      <BookshelfWithBooks x={ACADEMY_STAND_X[0]} z={-4.7} />
      <StandBoard x={ACADEMY_STAND_X[0]} y={1.25} z={ACADEMY_STAND_Z} width={2.0} height={1.1} texture={tex1} accent={color} />

      {/* Stand 2: ЗАДАЧА ИЗ ЖИЗНИ */}
      <StandBoard x={ACADEMY_STAND_X[1]} y={1.95} z={ACADEMY_STAND_Z} width={2.0} height={1.0} texture={tex2} accent="#dc2626" />

      {/* Stand 3: ЭКЗАМЕН + 3 Laptop Desks */}
      <StandBoard x={ACADEMY_STAND_X[2]} y={2.15} z={ACADEMY_STAND_Z} width={2.0} height={1.0} texture={tex3} accent="#0ea5e9" />
      {[-0.75, 0, 0.75].map((lx, idx) => (
        <group key={idx} position={[ACADEMY_STAND_X[2] + lx, 0.18, ACADEMY_STAND_Z + 0.15]}>
          <mesh position={[0, 0.36, 0]} material={SHARED_MATERIALS.deskWood}>
            <boxGeometry args={[0.62, 0.06, 0.45]} />
          </mesh>
          <mesh position={[0, 0.18, 0]} material={SHARED_MATERIALS.metalFrame}>
            <boxGeometry args={[0.08, 0.36, 0.08]} />
          </mesh>
          <mesh position={[0, 0.56, -0.08]} rotation={[-0.2, 0, 0]}>
            <planeGeometry args={[0.52, 0.34]} />
            <meshBasicMaterial map={laptopTextures[idx]} />
          </mesh>
        </group>
      ))}

      {/* Stand 4: ПРОВЕРКА + Reviewer Counter */}
      <mesh position={[ACADEMY_STAND_X[3], 0.62, ACADEMY_STAND_Z - 0.1]} material={SHARED_MATERIALS.deskWood} castShadow>
        <boxGeometry args={[2.0, 1.0, 0.6]} />
      </mesh>
      <StandBoard x={ACADEMY_STAND_X[3]} y={2.0} z={ACADEMY_STAND_Z} width={2.0} height={1.0} texture={tex4} accent="#7c3aed" />

      {/* Stand 5: ИТОГ — ✓ ЗАЧЁТ + Green Exit Arch */}
      <group ref={archGroupRef} position={[ACADEMY_STAND_X[4], 0.18, ACADEMY_STAND_Z]}>
        <mesh position={[-1.08, 0.75, 0]}>
          <cylinderGeometry args={[0.1, 0.12, 1.5, 10]} />
          <meshStandardMaterial color="#16a34a" roughness={0.4} />
        </mesh>
        <mesh position={[1.08, 0.75, 0]}>
          <cylinderGeometry args={[0.1, 0.12, 1.5, 10]} />
          <meshStandardMaterial color="#16a34a" roughness={0.4} />
        </mesh>
        <mesh position={[0, 1.48, 0]}>
          <torusGeometry args={[1.08, 0.12, 8, 24, Math.PI]} />
          <meshStandardMaterial
            ref={archMatRef}
            color="#22c55e"
            emissive="#16a34a"
            emissiveIntensity={0.45}
            roughness={0.35}
          />
        </mesh>
      </group>
      <StandBoard x={ACADEMY_STAND_X[4]} y={2.85} z={ACADEMY_STAND_Z} width={2.0} height={0.95} texture={tex5} accent="#22c55e" />
    </group>
  );
}
