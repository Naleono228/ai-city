import { useLayoutEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { ATMOSPHERE_PRESETS } from "../scene/atmosphere";
import { ATMOSPHERE_STATE, SHARED_MATERIALS } from "../scene/sharedAssets";
import { SEINE_WATER_MATERIAL, SKY_UNIFORMS } from "./ParisEnvironment";

/**
 * Smoothly interpolates sky, fog, lighting, water tint, and night emissive intensities.
 */
export default function AtmosphereController({
  atmosphere = "sunset",
  hemiRef,
  sunRef,
  fillRef,
}) {
  const { scene, gl } = useThree();

  const curRef = useRef({
    bg: new THREE.Color(ATMOSPHERE_PRESETS.sunset.bg),
    fogColor: new THREE.Color(ATMOSPHERE_PRESETS.sunset.fogColor),
    fogNear: ATMOSPHERE_PRESETS.sunset.fogNear,
    fogFar: ATMOSPHERE_PRESETS.sunset.fogFar,
    hemiSky: new THREE.Color(ATMOSPHERE_PRESETS.sunset.hemiSky),
    hemiGround: new THREE.Color(ATMOSPHERE_PRESETS.sunset.hemiGround),
    hemiInt: ATMOSPHERE_PRESETS.sunset.hemiInt,
    sunColor: new THREE.Color(ATMOSPHERE_PRESETS.sunset.sunColor),
    sunInt: ATMOSPHERE_PRESETS.sunset.sunInt,
    sunPos: new THREE.Vector3(...ATMOSPHERE_PRESETS.sunset.sunPos),
    fillColor: new THREE.Color(ATMOSPHERE_PRESETS.sunset.fillColor),
    fillInt: ATMOSPHERE_PRESETS.sunset.fillInt,
    skyLow: new THREE.Color(ATMOSPHERE_PRESETS.sunset.skyLow),
    skyMid: new THREE.Color(ATMOSPHERE_PRESETS.sunset.skyMid),
    skyTop: new THREE.Color(ATMOSPHERE_PRESETS.sunset.skyTop),
    exposure: ATMOSPHERE_PRESETS.sunset.exposure,
    waterTint: new THREE.Color(ATMOSPHERE_PRESETS.sunset.waterTint),
    lampsK: ATMOSPHERE_PRESETS.sunset.lampsK,
    windowsK: ATMOSPHERE_PRESETS.sunset.windowsK,
    eiffelK: ATMOSPHERE_PRESETS.sunset.eiffelK,
    starsK: ATMOSPHERE_PRESETS.sunset.starsK,
  });

  const targetColorsRef = useRef({
    bg: new THREE.Color(),
    fogColor: new THREE.Color(),
    hemiSky: new THREE.Color(),
    hemiGround: new THREE.Color(),
    sunColor: new THREE.Color(),
    sunPos: new THREE.Vector3(),
    fillColor: new THREE.Color(),
    skyLow: new THREE.Color(),
    skyMid: new THREE.Color(),
    skyTop: new THREE.Color(),
    waterTint: new THREE.Color(),
  });

  useLayoutEffect(() => {
    const preset = ATMOSPHERE_PRESETS[atmosphere] || ATMOSPHERE_PRESETS.sunset;
    const c = curRef.current;
    c.bg.set(preset.bg);
    c.fogColor.set(preset.fogColor);
    c.fogNear = preset.fogNear;
    c.fogFar = preset.fogFar;
    c.hemiSky.set(preset.hemiSky);
    c.hemiGround.set(preset.hemiGround);
    c.hemiInt = preset.hemiInt;
    c.sunColor.set(preset.sunColor);
    c.sunInt = preset.sunInt;
    c.sunPos.set(...preset.sunPos);
    c.fillColor.set(preset.fillColor);
    c.fillInt = preset.fillInt;
    c.skyLow.set(preset.skyLow);
    c.skyMid.set(preset.skyMid);
    c.skyTop.set(preset.skyTop);
    c.exposure = preset.exposure;
    c.waterTint.set(preset.waterTint);
    c.lampsK = preset.lampsK;
    c.windowsK = preset.windowsK;
    c.eiffelK = preset.eiffelK;
    c.starsK = preset.starsK;

    scene.background = c.bg.clone();
    scene.fog = new THREE.Fog(c.fogColor.clone(), c.fogNear, c.fogFar);
    ATMOSPHERE_STATE.lampsK = c.lampsK;
    ATMOSPHERE_STATE.windowsK = c.windowsK;
    ATMOSPHERE_STATE.eiffelK = c.eiffelK;
    ATMOSPHERE_STATE.starsK = c.starsK;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const k = 1 - Math.exp(-dt * 2.5);
    const preset = ATMOSPHERE_PRESETS[atmosphere] || ATMOSPHERE_PRESETS.sunset;
    const cur = curRef.current;
    const tc = targetColorsRef.current;

    tc.bg.set(preset.bg);
    tc.fogColor.set(preset.fogColor);
    tc.hemiSky.set(preset.hemiSky);
    tc.hemiGround.set(preset.hemiGround);
    tc.sunColor.set(preset.sunColor);
    tc.sunPos.set(...preset.sunPos);
    tc.fillColor.set(preset.fillColor);
    tc.skyLow.set(preset.skyLow);
    tc.skyMid.set(preset.skyMid);
    tc.skyTop.set(preset.skyTop);
    tc.waterTint.set(preset.waterTint);

    cur.bg.lerp(tc.bg, k);
    cur.fogColor.lerp(tc.fogColor, k);
    cur.fogNear = THREE.MathUtils.lerp(cur.fogNear, preset.fogNear, k);
    cur.fogFar = THREE.MathUtils.lerp(cur.fogFar, preset.fogFar, k);
    cur.hemiSky.lerp(tc.hemiSky, k);
    cur.hemiGround.lerp(tc.hemiGround, k);
    cur.hemiInt = THREE.MathUtils.lerp(cur.hemiInt, preset.hemiInt, k);
    cur.sunColor.lerp(tc.sunColor, k);
    cur.sunInt = THREE.MathUtils.lerp(cur.sunInt, preset.sunInt, k);
    cur.sunPos.lerp(tc.sunPos, k);
    cur.fillColor.lerp(tc.fillColor, k);
    cur.fillInt = THREE.MathUtils.lerp(cur.fillInt, preset.fillInt, k);
    cur.skyLow.lerp(tc.skyLow, k);
    cur.skyMid.lerp(tc.skyMid, k);
    cur.skyTop.lerp(tc.skyTop, k);
    cur.exposure = THREE.MathUtils.lerp(cur.exposure, preset.exposure, k);
    cur.waterTint.lerp(tc.waterTint, k);
    cur.lampsK = THREE.MathUtils.lerp(cur.lampsK, preset.lampsK, k);
    cur.windowsK = THREE.MathUtils.lerp(cur.windowsK, preset.windowsK, k);
    cur.eiffelK = THREE.MathUtils.lerp(cur.eiffelK, preset.eiffelK, k);
    cur.starsK = THREE.MathUtils.lerp(cur.starsK, preset.starsK, k);

    if (scene.background instanceof THREE.Color) {
      scene.background.copy(cur.bg);
    }
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.copy(cur.fogColor);
      scene.fog.near = cur.fogNear;
      scene.fog.far = cur.fogFar;
    }

    if (hemiRef?.current) {
      hemiRef.current.color.copy(cur.hemiSky);
      hemiRef.current.groundColor.copy(cur.hemiGround);
      hemiRef.current.intensity = cur.hemiInt;
    }
    if (sunRef?.current) {
      sunRef.current.color.copy(cur.sunColor);
      sunRef.current.intensity = cur.sunInt;
      sunRef.current.position.copy(cur.sunPos);
    }
    if (fillRef?.current) {
      fillRef.current.color.copy(cur.fillColor);
      fillRef.current.intensity = cur.fillInt;
    }

    SKY_UNIFORMS.uLow.value.copy(cur.skyLow);
    SKY_UNIFORMS.uMid.value.copy(cur.skyMid);
    SKY_UNIFORMS.uTop.value.copy(cur.skyTop);

    gl.toneMappingExposure = cur.exposure;
    SEINE_WATER_MATERIAL.color.copy(cur.waterTint);

    SHARED_MATERIALS.windowGlass.emissiveIntensity = cur.windowsK * 1.15;
    SHARED_MATERIALS.skylineFacade.emissiveIntensity = cur.windowsK * 1.05;
    SHARED_MATERIALS.skyscraperFacade.emissiveIntensity = cur.windowsK * 1.2;

    ATMOSPHERE_STATE.lampsK = cur.lampsK;
    ATMOSPHERE_STATE.windowsK = cur.windowsK;
    ATMOSPHERE_STATE.eiffelK = cur.eiffelK;
    ATMOSPHERE_STATE.starsK = cur.starsK;
  });

  return null;
}
