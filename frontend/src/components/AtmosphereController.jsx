import { useLayoutEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { ATMOSPHERE_PRESETS } from "../scene/atmosphere";
import { ATMOSPHERE_STATE, SHARED_MATERIALS, cloudMaterial } from "../scene/sharedAssets";
import { SEINE_WATER_MATERIAL, SKY_UNIFORMS } from "./ParisEnvironment";

/**
 * Smoothly interpolates sky, fog, lighting, water tint, clouds, and night emissive intensities.
 */
export default function AtmosphereController({
  atmosphere = "morning",
  hemiRef,
  sunRef,
  fillRef,
}) {
  const { scene, gl } = useThree();

  const curRef = useRef({
    bg: new THREE.Color(ATMOSPHERE_PRESETS.morning.bg),
    fogColor: new THREE.Color(ATMOSPHERE_PRESETS.morning.fogColor),
    fogNear: ATMOSPHERE_PRESETS.morning.fogNear,
    fogFar: ATMOSPHERE_PRESETS.morning.fogFar,
    hemiSky: new THREE.Color(ATMOSPHERE_PRESETS.morning.hemiSky),
    hemiGround: new THREE.Color(ATMOSPHERE_PRESETS.morning.hemiGround),
    hemiInt: ATMOSPHERE_PRESETS.morning.hemiInt,
    sunColor: new THREE.Color(ATMOSPHERE_PRESETS.morning.sunColor),
    sunInt: ATMOSPHERE_PRESETS.morning.sunInt,
    sunPos: new THREE.Vector3(...ATMOSPHERE_PRESETS.morning.sunPos),
    fillColor: new THREE.Color(ATMOSPHERE_PRESETS.morning.fillColor),
    fillInt: ATMOSPHERE_PRESETS.morning.fillInt,
    skyLow: new THREE.Color(ATMOSPHERE_PRESETS.morning.skyLow),
    skyMid: new THREE.Color(ATMOSPHERE_PRESETS.morning.skyMid),
    skyTop: new THREE.Color(ATMOSPHERE_PRESETS.morning.skyTop),
    cloudColor: new THREE.Color(ATMOSPHERE_PRESETS.morning.cloudColor),
    cloudOpacity: ATMOSPHERE_PRESETS.morning.cloudOpacity,
    exposure: ATMOSPHERE_PRESETS.morning.exposure,
    waterTint: new THREE.Color(ATMOSPHERE_PRESETS.morning.waterTint),
    lampsK: 0,
    windowsK: 0,
    eiffelK: 0,
    starsK: 0,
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
    cloudColor: new THREE.Color(),
    waterTint: new THREE.Color(),
  });

  useLayoutEffect(() => {
    const preset = ATMOSPHERE_PRESETS[atmosphere] || ATMOSPHERE_PRESETS.morning;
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
    c.cloudColor.set(preset.cloudColor);
    c.cloudOpacity = preset.cloudOpacity;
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
    const preset = ATMOSPHERE_PRESETS[atmosphere] || ATMOSPHERE_PRESETS.morning;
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
    tc.cloudColor.set(preset.cloudColor);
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
    cur.cloudColor.lerp(tc.cloudColor, k);
    cur.cloudOpacity = THREE.MathUtils.lerp(cur.cloudOpacity, preset.cloudOpacity, k);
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

    cloudMaterial.color.copy(cur.cloudColor);
    cloudMaterial.opacity = cur.cloudOpacity;

    gl.toneMappingExposure = cur.exposure;
    SEINE_WATER_MATERIAL.color.copy(cur.waterTint);

    SHARED_MATERIALS.windowGlass.emissiveIntensity = cur.windowsK * 0.85;
    SHARED_MATERIALS.skylineFacade.emissiveIntensity = cur.windowsK * 0.8;

    ATMOSPHERE_STATE.lampsK = cur.lampsK;
    ATMOSPHERE_STATE.windowsK = cur.windowsK;
    ATMOSPHERE_STATE.eiffelK = cur.eiffelK;
    ATMOSPHERE_STATE.starsK = cur.starsK;
  });

  return null;
}
