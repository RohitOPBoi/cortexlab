"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

import styles from "./BrainStage.module.css";
import {
  clearBrainMeshCache,
  fetchBrainMesh,
  LH_VERTEX_COUNT,
} from "./brainMesh";
import {
  DEFAULT_ORBIT_PRESET,
  ORBIT_PRESET_ORDER,
  ORBIT_PRESETS,
  resolvePresetForHemisphere,
} from "./cameraPresets";
import {
  buildDivergingCssGradient,
  buildSequentialCssGradient,
  fillHemisphereColorBuffer,
  resolveVertexValues,
} from "./colorMap";
import {
  buildRegionLookupTables,
  computeFocusCameraForRegion,
  formatMetricValue,
  getTopRegionsFromComparison,
  inspectRegion,
  listRankedRegions,
} from "./regionLookup";
import type {
  BrainStageProps,
  HemisphereFilter,
  OrbitPresetId,
  ParsedBrainMesh,
  ViewMode,
} from "./types";

interface ThreeSceneHandle {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  lhMesh: THREE.Mesh;
  rhMesh: THREE.Mesh;
  lhColorAttr: THREE.BufferAttribute;
  rhColorAttr: THREE.BufferAttribute;
  scheduleRender: () => void;
  tweenTo: (
    pos: readonly [number, number, number],
    target: readonly [number, number, number],
  ) => void;
  nudgeOrbit: (dAzimuth: number, dPolar: number) => void;
}

const SEQUENTIAL_GRADIENT = buildSequentialCssGradient();
const DIVERGING_GRADIENT = buildDivergingCssGradient();

function getProvenanceLabel(
  provenance: BrainStageProps["comparison"]["provenance"],
): string {
  if (provenance === "synthetic_demo") return "Synthetic Demo";
  if (provenance === "precomputed_model") return "Precomputed Model";
  return "Live Model";
}

function verticalFieldOfView(aspect: number): number {
  // Hold the shorter field of view constant on portrait canvases.
  const halfAngle = THREE.MathUtils.degToRad(49 / 2);
  return THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(halfAngle) / Math.min(1, aspect)));
}

function prefersReducedMotion(host: HTMLElement): boolean {
  const override = host.closest<HTMLElement>("[data-reduced-motion]");
  if (override) return override.dataset.reducedMotion === "true";
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export default function BrainStage({
  comparison,
  className,
  style,
  initialMode = "diff",
  onRegionSelect,
}: BrainStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const threeRef = useRef<ThreeSceneHandle | null>(null);

  const [mesh, setMesh] = useState<ParsedBrainMesh | null>(null);
  const [meshError, setMeshError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const [webglError, setWebglError] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const [showAnatomy, setShowAnatomy] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>(initialMode);
  const [hemisphereFilter, setHemisphereFilter] =
    useState<HemisphereFilter>("both");
  const [activePreset, setActivePreset] =
    useState<OrbitPresetId | null>(DEFAULT_ORBIT_PRESET);

  const [hoveredRegionId, setHoveredRegionId] = useState<string | null>(null);
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [regionQuery, setRegionQuery] = useState("");
  const [regionSort, setRegionSort] = useState<"magnitude" | "name">(
    "magnitude",
  );

  // Refs synced in effects for stable access inside Three.js / pointer handlers
  const meshRef = useRef<ParsedBrainMesh | null>(mesh);
  const hoveredRef = useRef<string | null>(hoveredRegionId);
  const selectedRef = useRef<string | null>(selectedRegionId);
  const onRegionSelectRef = useRef(onRegionSelect);

  useEffect(() => {
    meshRef.current = mesh;
  }, [mesh]);

  useEffect(() => {
    hoveredRef.current = hoveredRegionId;
  }, [hoveredRegionId]);

  useEffect(() => {
    selectedRef.current = selectedRegionId;
  }, [selectedRegionId]);

  useEffect(() => {
    onRegionSelectRef.current = onRegionSelect;
  }, [onRegionSelect]);

  const selectRegion = useCallback((nextId: string | null) => {
    setSelectedRegionId(nextId);
    onRegionSelectRef.current?.(nextId);
  }, []);

  // Load /brain/mesh.json
  useEffect(() => {
    const controller = new AbortController();

    fetchBrainMesh("/brain/mesh.json", controller.signal)
      .then((parsed) => {
        if (!controller.signal.aborted) {
          setMeshError(null);
          setMesh(parsed);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const msg =
          err instanceof Error ? err.message : "Failed to load brain mesh.";
        setMeshError(msg);
      });

    return () => {
      controller.abort();
    };
  }, [retryToken]);

  // Derived comparison values & region summaries
  const vertexValues = useMemo(
    () =>
      resolveVertexValues(
        comparison,
        viewMode,
        mesh ? mesh.vertexCount : LH_VERTEX_COUNT * 2,
      ),
    [comparison, viewMode, mesh],
  );

  const regionTables = useMemo(
    () => buildRegionLookupTables(comparison),
    [comparison],
  );

  const activeInspection = useMemo(() => {
    const targetId = hoveredRegionId ?? selectedRegionId;
    if (!targetId || !mesh) return null;
    return inspectRegion(targetId, mesh, regionTables, viewMode);
  }, [hoveredRegionId, selectedRegionId, mesh, regionTables, viewMode]);

  const rankedRegions = useMemo(() => {
    if (!mesh) return [];
    return listRankedRegions(
      mesh,
      regionTables,
      hemisphereFilter,
      regionSort,
      regionQuery,
    );
  }, [mesh, regionTables, hemisphereFilter, regionSort, regionQuery]);

  // Initialize WebGL stage once mesh is ready
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!mesh || !host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch (err: unknown) {
      const reportError = requestAnimationFrame(() => setWebglError(
        err instanceof Error
          ? err.message
          : "WebGL context could not be initialized.",
      ));
      return () => cancelAnimationFrame(reportError);
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);

    const initWidth = Math.max(1, host.clientWidth);
    const initHeight = Math.max(1, host.clientHeight);
    renderer.setSize(initWidth, initHeight, false);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      verticalFieldOfView(initWidth / initHeight),
      initWidth / initHeight,
      0.05,
      40,
    );

    const initialPose = ORBIT_PRESETS[DEFAULT_ORBIT_PRESET];
    camera.position.set(...initialPose.position);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = true;
    controls.panSpeed = 0.65;
    controls.rotateSpeed = 0.72;
    controls.zoomSpeed = 0.85;
    controls.minDistance = 2.1;
    controls.maxDistance = 9.5;
    controls.target.set(...initialPose.target);
    controls.update();

    // Camera-relative raking light keeps folds legible from either hemisphere.
    const key = new THREE.DirectionalLight(0xffffff, 2.0);
    key.position.set(-4, 5, 6);
    const rim = new THREE.DirectionalLight(0xffffff, 0.65);
    rim.position.set(4, 2, -3);
    const lightTarget = new THREE.Object3D();
    key.target = rim.target = lightTarget;
    camera.add(key, rim, lightTarget);
    scene.add(camera, new THREE.HemisphereLight(0xffffff, 0x909090, 0.75));

    const sharedMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.78,
      metalness: 0,
    });

    const lhGeo = new THREE.BufferGeometry();
    lhGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(mesh.lhPositions, 3),
    );
    lhGeo.setAttribute("normal", new THREE.BufferAttribute(mesh.lhNormals, 3));
    const lhColorBuffer = new Float32Array(mesh.lhVertexCount * 3);
    const lhColorAttr = new THREE.BufferAttribute(lhColorBuffer, 3);
    lhGeo.setAttribute("color", lhColorAttr);
    lhGeo.setIndex(new THREE.BufferAttribute(mesh.lhIndices, 1));
    lhGeo.computeBoundingSphere();

    const rhGeo = new THREE.BufferGeometry();
    rhGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(mesh.rhPositions, 3),
    );
    rhGeo.setAttribute("normal", new THREE.BufferAttribute(mesh.rhNormals, 3));
    const rhColorBuffer = new Float32Array(mesh.rhVertexCount * 3);
    const rhColorAttr = new THREE.BufferAttribute(rhColorBuffer, 3);
    rhGeo.setAttribute("color", rhColorAttr);
    rhGeo.setIndex(new THREE.BufferAttribute(mesh.rhIndices, 1));
    rhGeo.computeBoundingSphere();

    const lhMesh = new THREE.Mesh(lhGeo, sharedMaterial);
    lhMesh.name = "LH_Pial";
    const rhMesh = new THREE.Mesh(rhGeo, sharedMaterial);
    rhMesh.name = "RH_Pial";

    const brainGroup = new THREE.Group();
    brainGroup.add(lhMesh, rhMesh);
    scene.add(brainGroup);

    // Demand-based render loop & camera tweening
    let rafId: number | null = null;
    let disposed = false;

    interface CameraTween {
      startOrbit: THREE.Spherical;
      endOrbit: THREE.Spherical;
      startTarget: THREE.Vector3;
      endTarget: THREE.Vector3;
      startTime: number;
      durationMs: number;
    }
    let activeTween: CameraTween | null = null;
    const orbit = new THREE.Spherical();

    const prevCamPos = new THREE.Vector3().copy(camera.position);
    const prevTarget = new THREE.Vector3().copy(controls.target);

    const renderTick = (now: number) => {
      rafId = null;
      if (disposed) return;

      let keepAnimating = false;

      if (activeTween) {
        const elapsed = now - activeTween.startTime;
        const rawT = Math.min(1, elapsed / activeTween.durationMs);
        // Smooth cubic ease-out
        const eased = 1 - Math.pow(1 - rawT, 3);
        const { startOrbit, endOrbit } = activeTween;
        orbit.set(
          THREE.MathUtils.lerp(startOrbit.radius, endOrbit.radius, eased),
          THREE.MathUtils.lerp(startOrbit.phi, endOrbit.phi, eased),
          THREE.MathUtils.lerp(startOrbit.theta, endOrbit.theta, eased),
        );
        controls.target.lerpVectors(activeTween.startTarget, activeTween.endTarget, eased);
        camera.position.setFromSpherical(orbit).add(controls.target);
        if (rawT >= 1) {
          activeTween = null;
        } else {
          keepAnimating = true;
        }
      }

      prevCamPos.copy(camera.position);
      prevTarget.copy(controls.target);
      controls.update();

      const camDeltaSq =
        camera.position.distanceToSquared(prevCamPos) +
        controls.target.distanceToSquared(prevTarget);
      if (camDeltaSq > 1e-7) {
        keepAnimating = true;
      }

      renderer.render(scene, camera);

      if (keepAnimating && !disposed) {
        scheduleRender();
      }
    };

    const scheduleRender = () => {
      if (disposed || rafId !== null) return;
      rafId = window.requestAnimationFrame(renderTick);
    };

    const tweenTo = (
      pos: readonly [number, number, number],
      target: readonly [number, number, number],
    ) => {
      const endPos = new THREE.Vector3(pos[0], pos[1], pos[2]);
      const endTarget = new THREE.Vector3(target[0], target[1], target[2]);
      if (prefersReducedMotion(host)) {
        activeTween = null;
        camera.position.copy(endPos);
        controls.target.copy(endTarget);
        controls.update();
        scheduleRender();
        return;
      }
      const startOrbit = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
      const endOrbit = new THREE.Spherical().setFromVector3(endPos.sub(endTarget));
      const angle = endOrbit.theta - startOrbit.theta;
      endOrbit.theta = startOrbit.theta + Math.atan2(Math.sin(angle), Math.cos(angle));
      activeTween = {
        startOrbit,
        endOrbit,
        startTarget: controls.target.clone(),
        endTarget,
        startTime: performance.now(),
        durationMs: 360,
      };
      scheduleRender();
    };

    const spherical = new THREE.Spherical();
    const offset = new THREE.Vector3();
    const nudgeOrbit = (dAzimuth: number, dPolar: number) => {
      activeTween = null;
      offset.copy(camera.position).sub(controls.target);
      spherical.setFromVector3(offset);
      spherical.theta += dAzimuth;
      spherical.phi = Math.max(
        0.12,
        Math.min(Math.PI - 0.12, spherical.phi + dPolar),
      );
      offset.setFromSpherical(spherical);
      camera.position.copy(controls.target).add(offset);
      controls.update();
      scheduleRender();
    };

    const handleControlStart = () => {
      activeTween = null;
      setActivePreset(null);
      scheduleRender();
    };

    const handleControlChange = () => {
      scheduleRender();
    };

    controls.addEventListener("start", handleControlStart);
    controls.addEventListener("change", handleControlChange);

    // Raycasting for hover & click region picking
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos: { x: number; y: number } | null = null;

    const pickRegionAtEvent = (event: PointerEvent): string | null => {
      const currentMesh = meshRef.current;
      if (!currentMesh) return null;

      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;

      pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);

      const pickables: THREE.Object3D[] = [];
      if (lhMesh.visible) pickables.push(lhMesh);
      if (rhMesh.visible) pickables.push(rhMesh);
      if (pickables.length === 0) return null;

      const hits = raycaster.intersectObjects(pickables, false);
      if (hits.length === 0) return null;

      const hit = hits[0];
      if (!hit.face) return null;

      const isRh = hit.object === rhMesh;
      const offsetIdx = isRh ? currentMesh.lhVertexCount : 0;
      const candidateVerts = [
        hit.face.a + offsetIdx,
        hit.face.b + offsetIdx,
        hit.face.c + offsetIdx,
      ];

      // Pick the face vertex closest to hit.point, falling back to mapped neighbors
      const posAttr = (hit.object as THREE.Mesh).geometry.getAttribute(
        "position",
      );
      const localPoint = hit.object.worldToLocal(hit.point.clone());
      const localVerts = [hit.face.a, hit.face.b, hit.face.c];
      const bestOrder = [0, 1, 2];
      bestOrder.sort((ia, ib) => {
        const va = localVerts[ia];
        const vb = localVerts[ib];
        const da =
          (posAttr.getX(va) - localPoint.x) ** 2 +
          (posAttr.getY(va) - localPoint.y) ** 2 +
          (posAttr.getZ(va) - localPoint.z) ** 2;
        const db =
          (posAttr.getX(vb) - localPoint.x) ** 2 +
          (posAttr.getY(vb) - localPoint.y) ** 2 +
          (posAttr.getZ(vb) - localPoint.z) ** 2;
        return da - db;
      });

      for (const idx of bestOrder) {
        const rid = currentMesh.vertexToRegion[candidateVerts[idx]];
        if (rid) return rid;
      }
      return null;
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      pointerDownPos = { x: event.clientX, y: event.clientY };
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (event.buttons !== 0) return;
      const nextHovered = pickRegionAtEvent(event);
      if (nextHovered !== hoveredRef.current) {
        setHoveredRegionId(nextHovered);
      }
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (event.button !== 0 || !pointerDownPos) return;
      const dx = event.clientX - pointerDownPos.x;
      const dy = event.clientY - pointerDownPos.y;
      pointerDownPos = null;
      if (dx * dx + dy * dy > 25) return; // Dragged to orbit, not a click

      const clickedId = pickRegionAtEvent(event);
      if (clickedId) {
        selectRegion(clickedId === selectedRef.current ? null : clickedId);
      } else if (selectedRef.current !== null) {
        selectRegion(null);
      }
    };

    const handlePointerLeave = () => {
      pointerDownPos = null;
      if (hoveredRef.current !== null) {
        setHoveredRegionId(null);
      }
    };

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      setContextLost(true);
    };

    const handleContextRestored = () => {
      setContextLost(false);
      scheduleRender();
    };

    const dom = renderer.domElement;
    dom.addEventListener("pointerdown", handlePointerDown);
    dom.addEventListener("pointermove", handlePointerMove);
    dom.addEventListener("pointerup", handlePointerUp);
    dom.addEventListener("pointerleave", handlePointerLeave);
    dom.addEventListener("webglcontextlost", handleContextLost);
    dom.addEventListener("webglcontextrestored", handleContextRestored);

    // Responsive sizing via ResizeObserver
    const resizeObserver = new ResizeObserver((entries) => {
      if (disposed) return;
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(1, Math.floor(entry.contentRect.width));
      const h = Math.max(1, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.fov = verticalFieldOfView(camera.aspect);
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      scheduleRender();
    });
    resizeObserver.observe(host);

    threeRef.current = {
      renderer,
      scene,
      camera,
      controls,
      lhMesh,
      rhMesh,
      lhColorAttr,
      rhColorAttr,
      scheduleRender,
      tweenTo,
      nudgeOrbit,
    };

    scheduleRender();

    return () => {
      disposed = true;
      threeRef.current = null;

      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }

      resizeObserver.disconnect();
      controls.removeEventListener("start", handleControlStart);
      controls.removeEventListener("change", handleControlChange);
      controls.dispose();

      dom.removeEventListener("pointerdown", handlePointerDown);
      dom.removeEventListener("pointermove", handlePointerMove);
      dom.removeEventListener("pointerup", handlePointerUp);
      dom.removeEventListener("pointerleave", handlePointerLeave);
      dom.removeEventListener("webglcontextlost", handleContextLost);
      dom.removeEventListener("webglcontextrestored", handleContextRestored);

      lhGeo.dispose();
      rhGeo.dispose();
      sharedMaterial.dispose();
      renderer.dispose();
      dom.remove();
    };
  }, [mesh, selectRegion]);

  // Update per-vertex colors whenever data, mode, or highlight changes
  useEffect(() => {
    const handle = threeRef.current;
    if (!handle || !mesh) return;

    fillHemisphereColorBuffer({
      target: handle.lhColorAttr.array as Float32Array,
      values: vertexValues,
      sulcalShade: mesh.lhSulcalShade,
      vertexOffset: 0,
      vertexCount: mesh.lhVertexCount,
      mode: showAnatomy ? "anatomy" : viewMode,
      vertexToRegion: mesh.vertexToRegion,
      hoveredRegionId,
      selectedRegionId,
    });
    handle.lhColorAttr.needsUpdate = true;

    fillHemisphereColorBuffer({
      target: handle.rhColorAttr.array as Float32Array,
      values: vertexValues,
      sulcalShade: mesh.rhSulcalShade,
      vertexOffset: mesh.lhVertexCount,
      vertexCount: mesh.rhVertexCount,
      mode: showAnatomy ? "anatomy" : viewMode,
      vertexToRegion: mesh.vertexToRegion,
      hoveredRegionId,
      selectedRegionId,
    });
    handle.rhColorAttr.needsUpdate = true;

    handle.scheduleRender();
  }, [mesh, vertexValues, viewMode, showAnatomy, hoveredRegionId, selectedRegionId]);

  // Update hemisphere visibility
  useEffect(() => {
    const handle = threeRef.current;
    if (!handle) return;
    handle.lhMesh.visible = hemisphereFilter !== "R";
    handle.rhMesh.visible = hemisphereFilter !== "L";
    handle.scheduleRender();
  }, [hemisphereFilter]);

  const applyPreset = useCallback(
    (presetId: OrbitPresetId, hemi: HemisphereFilter = hemisphereFilter) => {
      setActivePreset(presetId);
      const pose = resolvePresetForHemisphere(presetId, hemi);
      threeRef.current?.tweenTo(pose.position, pose.target);
    },
    [hemisphereFilter],
  );

  const handleHemisphereChange = useCallback(
    (nextHemi: HemisphereFilter) => {
      setHemisphereFilter(nextHemi);
      if (
        selectedRegionId &&
        nextHemi !== "both" &&
        !selectedRegionId.startsWith(`${nextHemi}:`)
      ) {
        selectRegion(null);
      }
      const presetToUse = activePreset ?? DEFAULT_ORBIT_PRESET;
      const pose = resolvePresetForHemisphere(presetToUse, nextHemi);
      threeRef.current?.tweenTo(pose.position, pose.target);
    },
    [activePreset, selectedRegionId, selectRegion],
  );

  const handleResetView = useCallback(() => {
    setHemisphereFilter("both");
    setActivePreset(DEFAULT_ORBIT_PRESET);
    const pose = ORBIT_PRESETS[DEFAULT_ORBIT_PRESET];
    threeRef.current?.tweenTo(pose.position, pose.target);
  }, []);

  const handleFocusSelectedRegion = useCallback(() => {
    if (!selectedRegionId || !mesh) return;
    const meta = mesh.regionMeta.get(selectedRegionId);
    if (!meta) return;
    setActivePreset(null);
    const pose = computeFocusCameraForRegion(meta);
    threeRef.current?.tweenTo(pose.position, pose.target);
  }, [selectedRegionId, mesh]);

  const handleStageKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        if (event.key === "Escape") {
          setDrawerOpen(false);
          stageRef.current?.focus();
        }
        return;
      }

      const listbox = target?.closest('[role="listbox"]');
      if (listbox && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
        event.preventDefault();
        const options = Array.from(
          listbox.querySelectorAll<HTMLButtonElement>('[role="option"]'),
        );
        const currentIdx = options.indexOf(target as HTMLButtonElement);
        if (options.length > 0) {
          const nextIdx =
            event.key === "ArrowDown"
              ? Math.min(options.length - 1, currentIdx + 1)
              : Math.max(0, currentIdx - 1);
          options[nextIdx]?.focus();
        }
        return;
      }

      if (event.key === "1") {
        event.preventDefault();
        setShowAnatomy(false);
        setViewMode("A");
      } else if (event.key === "2") {
        event.preventDefault();
        setShowAnatomy(false);
        setViewMode("B");
      } else if (event.key === "3") {
        event.preventDefault();
        setShowAnatomy(false);
        setViewMode("diff");
      } else if (
        event.key === "0" ||
        event.key === "Home" ||
        event.key === "r" ||
        event.key === "R"
      ) {
        event.preventDefault();
        handleResetView();
      } else if (event.key === "Escape") {
        if (drawerOpen) {
          setDrawerOpen(false);
        } else if (selectedRegionId) {
          selectRegion(null);
        }
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        setActivePreset(null);
        threeRef.current?.nudgeOrbit(-0.18, 0);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        setActivePreset(null);
        threeRef.current?.nudgeOrbit(0.18, 0);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setActivePreset(null);
        threeRef.current?.nudgeOrbit(0, -0.14);
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        setActivePreset(null);
        threeRef.current?.nudgeOrbit(0, 0.14);
      }
    },
    [drawerOpen, selectedRegionId, selectRegion, handleResetView],
  );

  const handleRetryMesh = useCallback(() => {
    clearBrainMeshCache();
    setMeshError(null);
    setRetryToken((n) => n + 1);
  }, []);

  const isSynthetic = comparison.provenance === "synthetic_demo";
  const normMin = comparison.normalization.parameters.min;
  const normMax = comparison.normalization.parameters.max;
  const fallbackTopRegions = useMemo(
    () => getTopRegionsFromComparison(comparison, 5),
    [comparison],
  );

  const liveAnnouncement = activeInspection
    ? `${activeInspection.meta.displayName}. ${
        viewMode === "diff"
          ? `Signed difference A minus B: ${formatMetricValue(activeInspection.signedDelta, true)}`
          : `Design ${viewMode} normalized activation: ${formatMetricValue(activeInspection.activeValue)}`
      }.`
    : "";

  return (
    <div
      ref={stageRef}
      className={className ? `${styles.stage} ${className}` : styles.stage}
      style={style}
      tabIndex={0}
      role="region"
      aria-label="Interactive 3D fsaverage5 pial cortical comparison stage"
      onKeyDown={handleStageKeyDown}
    >
      <div
        ref={canvasHostRef}
        className={
          hoveredRegionId
            ? `${styles.canvasHost} ${styles.canvasHostInteractive}`
            : styles.canvasHost
        }
      />

      {/* Screen-reader live region updates */}
      <div className={styles.srOnly} aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Top HUD */}
      <div className={styles.topBar}>
        <div className={styles.topLeft}>
          <div
            className={
              isSynthetic
                ? `${styles.provenancePill} ${styles.provenancePillSynthetic}`
                : styles.provenancePill
            }
          >
            <span
              className={
                isSynthetic
                  ? `${styles.provenanceDot} ${styles.provenanceDotSynthetic}`
                  : styles.provenanceDot
              }
              aria-hidden="true"
            />
            <span>{getProvenanceLabel(comparison.provenance)}</span>
            <span className={styles.provenanceMeta}>
              {comparison.model_info.mesh} · {comparison.model_info.name}
            </span>
          </div>

          {activeInspection && (
            <div
              className={
                selectedRegionId === activeInspection.meta.id
                  ? `${styles.inspectorCard} ${styles.inspectorCardPinned}`
                  : styles.inspectorCard
              }
            >
              <div className={styles.inspectorHeader}>
                <div>
                  <div className={styles.inspectorTitleRow}>
                    <span className={styles.hemiBadge}>
                      {activeInspection.meta.hemisphere}
                    </span>
                    <h3 className={styles.inspectorTitle}>
                      {activeInspection.meta.displayName}
                    </h3>
                  </div>
                  <div className={styles.inspectorSub}>
                    {activeInspection.meta.id} ·{" "}
                    {activeInspection.meta.vertexCount} vertices
                  </div>
                </div>
              </div>

              <div className={styles.inspectorMetrics}>
                <div className={styles.metricCell}>
                  <span className={styles.metricLabel}>Design A</span>
                  <span className={styles.metricValue}>
                    {formatMetricValue(activeInspection.meanA)}
                  </span>
                </div>
                <div className={styles.metricCell}>
                  <span className={styles.metricLabel}>Design B</span>
                  <span className={styles.metricValue}>
                    {formatMetricValue(activeInspection.meanB)}
                  </span>
                </div>
                <div className={styles.metricCell}>
                  <span className={styles.metricLabel}>Diff (A−B)</span>
                  <span
                    className={`${styles.metricValue} ${
                      (activeInspection.signedDelta ?? 0) > 0.005
                        ? styles.metricPos
                        : (activeInspection.signedDelta ?? 0) < -0.005
                          ? styles.metricNeg
                          : ""
                    }`}
                  >
                    {formatMetricValue(activeInspection.signedDelta, true)}
                  </span>
                </div>
              </div>

              {selectedRegionId === activeInspection.meta.id && (
                <div className={styles.inspectorActions}>
                  <button
                    type="button"
                    className={styles.miniBtn}
                    onClick={handleFocusSelectedRegion}
                  >
                    Focus Region
                  </button>
                  <button
                    type="button"
                    className={styles.miniBtn}
                    onClick={() => selectRegion(null)}
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className={styles.controlsCluster}>
          {/* A / B / Diff View Mode */}
          <div
            className={styles.segmentedGroup}
            role="group"
            aria-label="Cortical display mode"
          >
            <button
              type="button"
              aria-pressed={showAnatomy}
              className={showAnatomy ? `${styles.segmentBtn} ${styles.segmentBtnActive}` : styles.segmentBtn}
              onClick={() => setShowAnatomy(true)}
            >
              Anatomy
            </button>
            {(
              [
                ["A", "Design A"],
                ["B", "Design B"],
                ["diff", "Diff A−B"],
              ] as const
            ).map(([id, label]) => {
              const active = !showAnatomy && viewMode === id;
              const btnClass = active
                ? id === "diff"
                  ? `${styles.segmentBtn} ${styles.segmentBtnDiffActive}`
                  : `${styles.segmentBtn} ${styles.segmentBtnActive}`
                : styles.segmentBtn;
              return (
                <button
                  key={id}
                  type="button"
                  className={btnClass}
                  aria-pressed={active}
                  onClick={() => {
                    setShowAnatomy(false);
                    setViewMode(id);
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Hemisphere Filter */}
          <div
            className={styles.segmentedGroup}
            role="group"
            aria-label="Hemisphere visibility filter"
          >
            {(
              [
                ["both", "Both"],
                ["L", "L"],
                ["R", "R"],
              ] as const
            ).map(([hemi, label]) => {
              const active = hemisphereFilter === hemi;
              return (
                <button
                  key={hemi}
                  type="button"
                  className={
                    active
                      ? `${styles.segmentBtn} ${styles.segmentBtnActive}`
                      : styles.segmentBtn
                  }
                  aria-pressed={active}
                  onClick={() => handleHemisphereChange(hemi)}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Accessible Region Browser Toggle */}
          <div className={styles.segmentedGroup}>
            <button
              type="button"
              className={
                drawerOpen
                  ? `${styles.segmentBtn} ${styles.segmentBtnActive}`
                  : styles.segmentBtn
              }
              aria-expanded={drawerOpen}
              aria-controls="brain-region-drawer"
              onClick={() => setDrawerOpen((prev) => !prev)}
            >
              Regions{mesh ? ` (${rankedRegions.length})` : ""}
            </button>
          </div>
        </div>
      </div>

      {/* Accessible Region Drawer */}
      {drawerOpen && mesh && (
        <aside
          id="brain-region-drawer"
          className={styles.regionDrawer}
          aria-label="Cortical regions browser"
        >
          <div className={styles.drawerHeader}>
            <h3 className={styles.drawerTitle}>Destrieux Cortical Regions</h3>
            <button
              type="button"
              className={styles.miniBtn}
              onClick={() => setDrawerOpen(false)}
              aria-label="Close region browser"
            >
              Close
            </button>
          </div>

          <div className={styles.drawerControls}>
            <input
              type="search"
              className={styles.searchInput}
              placeholder="Filter region or ID…"
              aria-label="Filter cortical regions"
              value={regionQuery}
              onChange={(e) => setRegionQuery(e.target.value)}
            />
            <button
              type="button"
              className={styles.miniBtn}
              onClick={() =>
                setRegionSort((s) => (s === "magnitude" ? "name" : "magnitude"))
              }
              title="Toggle sort order"
            >
              {regionSort === "magnitude" ? "|Diff|" : "A–Z"}
            </button>
          </div>

          <div
            className={styles.regionList}
            role="listbox"
            aria-label="Select cortical region"
          >
            {rankedRegions.length === 0 ? (
              <div className={styles.statusBody} style={{ padding: "12px" }}>
                No regions match &ldquo;{regionQuery}&rdquo;.
              </div>
            ) : (
              rankedRegions.map((item) => {
                const isSelected = selectedRegionId === item.meta.id;
                const val =
                  viewMode === "diff"
                    ? item.signedDelta
                    : viewMode === "A"
                      ? item.meanA
                      : item.meanB;
                return (
                  <button
                    key={item.meta.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={
                      isSelected
                        ? `${styles.regionOption} ${styles.regionOptionSelected}`
                        : styles.regionOption
                    }
                    onMouseEnter={() => setHoveredRegionId(item.meta.id)}
                    onMouseLeave={() =>
                      setHoveredRegionId((curr) =>
                        curr === item.meta.id ? null : curr,
                      )
                    }
                    onFocus={() => setHoveredRegionId(item.meta.id)}
                    onBlur={() =>
                      setHoveredRegionId((curr) =>
                        curr === item.meta.id ? null : curr,
                      )
                    }
                    onClick={() => {
                      const next = isSelected ? null : item.meta.id;
                      selectRegion(next);
                      if (next) {
                        setActivePreset(null);
                        const pose = computeFocusCameraForRegion(item.meta);
                        threeRef.current?.tweenTo(pose.position, pose.target);
                      }
                    }}
                  >
                    <span className={styles.regionOptionName}>
                      {item.meta.displayName}
                    </span>
                    <span
                      className={`${styles.regionOptionDelta} ${
                        viewMode === "diff" && (val ?? 0) > 0.005
                          ? styles.metricPos
                          : viewMode === "diff" && (val ?? 0) < -0.005
                            ? styles.metricNeg
                            : ""
                      }`}
                    >
                      {formatMetricValue(val, viewMode === "diff")}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </aside>
      )}

      {/* Bottom HUD: Fixed Legend + Orbit Presets */}
      <div className={styles.bottomBar}>
        <div
          className={styles.legendCard}
          role="group"
          aria-label="Color scale legend"
        >
          {showAnatomy ? (
            <span className={styles.legendTitle}>Pial surface relief</span>
          ) : (
            <>
              <div className={styles.legendHeader}>
                <span className={styles.legendTitle}>
                  {viewMode === "diff"
                    ? "Normalized Difference (A − B)"
                    : `Design ${viewMode} Normalized`}
                </span>
                <span className={styles.legendSub}>
                  {viewMode === "diff"
                    ? "Fixed scale"
                    : `Joint [${normMin.toFixed(2)}, ${normMax.toFixed(2)}]`}
                </span>
              </div>
              <div
                className={styles.legendBar}
                style={{
                  background:
                    viewMode === "diff" ? DIVERGING_GRADIENT : SEQUENTIAL_GRADIENT,
                }}
              />
              {viewMode === "diff" ? (
                <div className={styles.legendTicks}>
                  <span>−1.0 (B)</span>
                  <span>0.0</span>
                  <span>+1.0 (A)</span>
                </div>
              ) : (
                <div className={styles.legendTicks}>
                  <span>0.0</span>
                  <span>0.5</span>
                  <span>1.0</span>
                </div>
              )}
            </>
          )}
          <div className={styles.legendNote}>
            Cortical proxy surface only · No subcortical or diagnostic claims
          </div>
        </div>

        <div className={styles.orbitCluster}>
          <div
            className={styles.orbitBar}
            role="group"
            aria-label="Camera orbit presets"
          >
            {ORBIT_PRESET_ORDER.map((presetId) => {
              const preset = ORBIT_PRESETS[presetId];
              const active = activePreset === presetId;
              return (
                <button
                  key={presetId}
                  type="button"
                  className={
                    active
                      ? `${styles.segmentBtn} ${styles.segmentBtnActive}`
                      : styles.segmentBtn
                  }
                  aria-label={preset.label}
                  aria-pressed={active}
                  onClick={() => applyPreset(presetId)}
                >
                  {preset.shortLabel}
                </button>
              );
            })}
            <span className={styles.orbitDivider} aria-hidden="true" />
            <button
              type="button"
              className={styles.segmentBtn}
              onClick={handleResetView}
              title="Reset view (R or Home)"
            >
              Reset
            </button>
          </div>
          <div className={styles.hintText}>
            Drag orbit · Scroll zoom · Click parcel · Arrows rotate · 1/2/3
            mode · R reset
          </div>
        </div>
      </div>

      {/* WebGL Context Lost Banner */}
      {contextLost && (
        <div className={styles.contextBanner} role="alert">
          WebGL context lost — waiting for browser GPU recovery…
        </div>
      )}

      {/* Loading Mesh Overlay */}
      {!mesh && !meshError && (
        <div className={styles.overlayCenter} role="status" aria-live="polite">
          <div className={styles.statusCard}>
            <div className={styles.spinner} aria-hidden="true" />
            <h3 className={styles.statusTitle}>Loading cortical surface</h3>
            <p className={styles.statusBody}>
              Preparing fsaverage5 pial geometry (20,484 vertices · 148
              Destrieux parcels)…
            </p>
          </div>
        </div>
      )}

      {/* Mesh Fetch Error Overlay */}
      {meshError && (
        <div className={styles.overlayCenter} role="alert">
          <div className={styles.statusCard}>
            <h3 className={styles.statusTitle}>Cortical mesh unavailable</h3>
            <p className={styles.statusBody}>{meshError}</p>
            <div style={{ marginTop: "12px" }}>
              <button
                type="button"
                className={styles.miniBtn}
                onClick={handleRetryMesh}
              >
                Retry Loading Mesh
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WebGL Unavailable Fallback */}
      {webglError && (
        <div className={styles.overlayCenter} role="alert">
          <div className={styles.statusCard}>
            <h3 className={styles.statusTitle}>3D WebGL viewport unavailable</h3>
            <p className={styles.statusBody}>
              This environment could not create a WebGL rendering context (
              {webglError}). Regional comparison readouts remain available
              below.
            </p>
            {fallbackTopRegions.length > 0 && (
              <ul className={styles.fallbackSummaryList}>
                {fallbackTopRegions.map((item) => (
                  <li key={item.id} className={styles.fallbackSummaryRow}>
                    <span>{item.id}</span>
                    <span>{formatMetricValue(item.delta, true)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
