import {
  BufferAttribute, BufferGeometry, Group, Mesh, OrthographicCamera, Points,
  Scene, ShaderMaterial, WebGLRenderer,
} from "three";
import type { ParsedBrainMesh } from "@/components/brain/types";

import { landmarks } from "./landmarks";

// Colours are mixed directly in the same display space as the printed page.
const vertexShader = `
  attribute float depthInk;
  attribute vec4 region;
  varying vec3 vNormal;
  varying vec3 vPosition;
  varying float vInk;
  varying vec4 vRegion;
  void main() {
    vNormal = normalMatrix * normal;
    vPosition = position;
    vRegion = region;
    vInk = depthInk;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
  }
`;

const fragmentShader = `
  varying vec3 vNormal;
  varying vec3 vPosition;
  varying float vInk;
  varying vec4 vRegion;
  uniform vec4 selection;
  uniform float pixelRatio;
  uniform float dissolve;
  uniform float atlas;

  float grain(vec2 p) {
    vec3 h = fract(p.xyx * vec3(.1031,.11369,.13787));
    h += dot(h, h.yzx + 19.19);
    return fract((h.x+h.y)*h.z);
  }
  void main() {
    vec3 n = normalize(vNormal);
    vec2 xy = gl_FragCoord.xy / pixelRatio;
    float seed = grain(floor(gl_FragCoord.xy));
    float field = vPosition.y*.16 + vPosition.z*.13;
    if(dissolve>0. && dissolve*1.8 > seed + field + .4) discard;
    float key = dot(n, normalize(vec3(-.5,.83,.46)));
    float value = smoothstep(-.7, 1.25, key*.78 + (vInk-.94)*2.95 + .14 + vPosition.y*.19);
    float rim = pow(1.-clamp(n.z,0.,1.), 2.);
    float stripe = .5 + .5*cos(xy.x*1.08 + xy.y*1.7 + vPosition.y*29. + vPosition.z*19.);
    float printNoise = .57*seed + .43*grain(floor(xy*.87));
    float dots = smoothstep(.49,.54,printNoise + (value-.5)*.86);
    vec3 shadow = vec3(.015,.027,.19);
    vec3 ink = vec3(.135,.21,.995);
    vec3 paper = vec3(.72,.83,1.);
    float lit = clamp(.12*rim + value + (dots-.5)*.22 + (printNoise-.5)*.42 + (stripe-.55)*.08, 0., 1.);
    vec3 paint = mix(shadow,ink,smoothstep(-.16,.63,lit));
    paint = mix(paint,paper,pow(lit,3.8)*.95);
    float mask = smoothstep(.40,.6,dot(vRegion,selection));
    vec3 graphite = mix(vec3(.061,.069,.064),vec3(.925,.917,.88),lit);
    gl_FragColor = vec4(mix(paint,graphite,atlas*(1.-mask)),1.);
  }
`;

export function createEngraving(canvas: HTMLCanvasElement, mesh: ParsedBrainMesh) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, powerPreference: "high-performance" });
  if (!gl) return;
  const renderer = new WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
  const camera = new OrthographicCamera(-2.1, 2.1, 1.65, -1.65, .1, 25);
  camera.position.set(0, 0, 8);
  const scene = new Scene();
  const brain = new Group();
  scene.add(brain);
  const uniforms = {
    pixelRatio: { value: 1 },
    dissolve: { value: 0 },
    assemble: { value: 0 },
    atlas: { value: 0 },
    selection: { value: [0,0,0,0] },
  };
  const surface = new ShaderMaterial({ uniforms, vertexShader, fragmentShader });
  const dots = new ShaderMaterial({
    uniforms,
    vertexShader: `
      uniform float dissolve;
      uniform float pixelRatio;
      uniform float assemble;
      varying float phase;
      varying vec3 tint;
      float hash(float n){ return fract(sin(n)*43758.5453123); }
      void main(){
        float index = float(gl_VertexID);
        float rand = hash(index+.5);
        float radius = hash(index+35.02);
        float arc = hash(index+15.1);
        float progress = smoothstep(0.,.76,assemble - arc*.24);
        float flare = sin(progress*3.14159265);
        vec4 particle = modelViewMatrix * vec4(position,1.);
        // A triangular sample distribution inside a 16:9 superellipse.
        // Every vertex keeps its finish point for precise scroll reversal.
        float angle = arc*6.2831853;
        vec2 circle = vec2(cos(angle),sin(angle));
        vec2 rounded = sign(circle)*pow(abs(circle),vec2(.25));
        bool frame = rand > .36;
        vec2 target = frame
          ? rounded * vec2(1.66,.934) * (.96+radius*.10)
          : vec2(.64-1.10*sqrt(radius), (arc-.5)*1.34*sqrt(radius));
        particle.xy = mix(particle.xy, target, progress);
        float orbit = progress*4.5 + rand*1.2;
        mat2 turn = mat2(cos(orbit),sin(orbit),-sin(orbit),cos(orbit));
        particle.xy += flare * (turn*circle*(.16+radius*.88) + normal.xy*.25);
        particle.z += flare * normal.z;
        gl_Position = projectionMatrix * particle;
        gl_PointSize = (1.05+rand*1.55+progress*.5)*pixelRatio;
        tint = frame ? mix(vec3(.30,.44,1.),vec3(.92,.95,1.),arc)
                     : vec3(.86,1.,.29);
        phase = progress;
      }
    `,
    fragmentShader: `
      uniform float dissolve;
      varying float phase;
      varying vec3 tint;
      void main(){
        if (distance(gl_PointCoord,vec2(.5))>.5) discard;
        gl_FragColor=vec4(mix(vec3(.14,.28,1.),tint,smoothstep(0.,.7,phase)),smoothstep(0.,.27,dissolve));
      }
    `,
    transparent: true,
  });

  const surfaceMeshes: Mesh[] = [];
  let maxField = -Infinity;
  const geometries = [true, false].map((left) => {
    const geometry = new BufferGeometry();
    const positions = left ? mesh.lhPositions : mesh.rhPositions;
    for (let i = 0; i < positions.length; i += 3) {
      const f = positions[i + 1] * 0.16 + positions[i + 2] * 0.13;
      if (f > maxField) maxField = f;
    }
    const regions = new Float32Array(positions.length / 3 * 4);
    if (left) landmarks.forEach((view,i) => {
      mesh.regionVertices.get(view.id)?.forEach((vertex) => { regions[vertex*4+i] = 1; });
    });
    geometry.setAttribute("position", new BufferAttribute(positions,3));
    geometry.setAttribute("normal",new BufferAttribute(left ? mesh.lhNormals : mesh.rhNormals,3));
    geometry.setAttribute("region",new BufferAttribute(regions,4));
    geometry.setAttribute("depthInk",new BufferAttribute(left ? mesh.lhSulcalShade : mesh.rhSulcalShade,1));
    geometry.setIndex(new BufferAttribute(left ? mesh.lhIndices : mesh.rhIndices,1));
    const meshObj = new Mesh(geometry, surface);
    surfaceMeshes.push(meshObj);
    brain.add(meshObj);
    return geometry;
  });
  // A non-indexed point cloud draws each cortical vertex exactly once.
  const cloud = new BufferGeometry();
  const positions = new Float32Array(mesh.vertexCount * 3);
  positions.set(mesh.lhPositions); positions.set(mesh.rhPositions,mesh.lhPositions.length);
  const normals = new Float32Array(positions.length);
  normals.set(mesh.lhNormals); normals.set(mesh.rhNormals,mesh.lhNormals.length);
  cloud.setAttribute("position", new BufferAttribute(positions,3));
  cloud.setAttribute("normal", new BufferAttribute(normals,3));
  const particles = new Points(cloud,dots);
  brain.add(particles);

  let lastWidth = 0;
  let lastHeight = 0;
  let lastRatio = 0;
  const fullyDissolvedAt = maxField + 1.41;

  return {
    resize() {
      const width = canvas.clientWidth, height = canvas.clientHeight;
      if (!width || !height) return;
      const ratio = Math.min(1.7, window.devicePixelRatio || 1, 1680/width);
      if (width === lastWidth && height === lastHeight && ratio === lastRatio) return;
      lastWidth = width;
      lastHeight = height;
      lastRatio = ratio;
      uniforms.pixelRatio.value = ratio;
      renderer.setPixelRatio(ratio);
      renderer.setSize(width,height,false);
      const aspect = width/height;
      camera.right = Math.max(2.04, 1.59*aspect);
      camera.top = camera.right/aspect;
      camera.left = -camera.right;
      camera.bottom = -camera.top;
      camera.updateProjectionMatrix();
    },
    draw(yaw: number, tilt: number, scatter: number, region = -1, assemble = 0) {
      brain.rotation.set(tilt, yaw, region < 0 ? .075 : 0, "ZXY");
      particles.visible = scatter > 0;
      const showSurface = scatter * 1.8 <= fullyDissolvedAt;
      for (let i = 0; i < surfaceMeshes.length; i++) surfaceMeshes[i].visible = showSurface;
      uniforms.dissolve.value = scatter;
      uniforms.assemble.value = assemble;
      uniforms.atlas.value = region < 0 ? 0 : 1;
      uniforms.selection.value.fill(0);
      if (region >= 0) uniforms.selection.value[region] = 1;
      renderer.render(scene, camera);
    },
    dispose(){
      geometries.forEach(g => g.dispose());
      cloud.dispose();
      surface.dispose();
      dots.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
