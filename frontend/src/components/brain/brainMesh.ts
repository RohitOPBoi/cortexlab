import type {
  BrainMeshPayload,
  ParsedBrainMesh,
  RegionMeta,
} from "./types";

export const LH_VERTEX_COUNT = 10242;
export const TOTAL_VERTEX_COUNT = 20484;
export const EXPECTED_FACE_COUNT = 40960;
const MESH_WORLD_SCALE = 0.02;

const DESTRIEUX_TOKEN_MAP: Record<string, string> = {
  frontomargin: "Frontomarginal",
  occipital_inf: "Inferior Occipital",
  occipital_sup: "Superior Occipital",
  occipital_middle: "Middle Occipital",
  occipital_ant: "Anterior Occipital",
  paracentral: "Paracentral",
  subcentral: "Subcentral",
  transv_frontopol: "Transverse Frontopolar",
  "cingul-Ant": "Anterior Cingulate",
  "cingul-Mid-Ant": "Middle-Anterior Cingulate",
  "cingul-Mid-Post": "Middle-Posterior Cingulate",
  "cingul-Post-dorsal": "Dorsal Posterior Cingulate",
  "cingul-Post-ventral": "Ventral Posterior Cingulate",
  "cingul-Marginalis": "Marginal Cingulate",
  cuneus: "Cuneus",
  "front_inf-Opercular": "Inferior Frontal (Opercular)",
  "front_inf-Orbital": "Inferior Frontal (Orbital)",
  "front_inf-Triangul": "Inferior Frontal (Triangular)",
  front_middle: "Middle Frontal",
  front_sup: "Superior Frontal",
  front_inf: "Inferior Frontal",
  insular_short: "Short Insular",
  Ins_lg_and_S_cent_ins: "Long Insular & Central Sulcus",
  "oc-temp_lat-fusifor": "Fusiform (Lateral Occipitotemporal)",
  "oc-temp_med-Lingual": "Lingual (Medial Occipitotemporal)",
  "oc-temp_med-Parahip": "Parahippocampal",
  "oc-temp_lat": "Lateral Occipitotemporal",
  "oc-temp_med_and_Lingual": "Medial Occipitotemporal & Lingual",
  orbital: "Orbital",
  "orbital-H_Shaped": "Orbital H-Shaped",
  orbital_lateral: "Lateral Orbital",
  "orbital_med-olfact": "Medial Olfactory Orbital",
  "pariet_inf-Angular": "Angular (Inferior Parietal)",
  "pariet_inf-Supramar": "Supramarginal (Inferior Parietal)",
  parietal_sup: "Superior Parietal",
  postcentral: "Postcentral",
  precentral: "Precentral",
  "precentral-inf-part": "Precentral (Inferior)",
  "precentral-sup-part": "Precentral (Superior)",
  precuneus: "Precuneus",
  rectus: "Rectus",
  subcallosal: "Subcallosal",
  "temp_sup-G_T_transv": "Transverse Temporal (Heschl)",
  "temp_sup-Lateral": "Superior Temporal (Lateral)",
  "temp_sup-Plan_polar": "Planum Polare",
  "temp_sup-Plan_tempo": "Planum Temporale",
  temporal_inf: "Inferior Temporal",
  temporal_middle: "Middle Temporal",
  temporal_sup: "Superior Temporal",
  temporal_transverse: "Transverse Temporal",
  "ant-Horizont": "Anterior Horizontal Lateral Fissure",
  "ant-Vertical": "Anterior Vertical Lateral Fissure",
  post: "Posterior Lateral Fissure",
  occipital: "Occipital Pole",
  temporal: "Temporal Pole",
  calcarine: "Calcarine",
  central: "Central",
  circular_insula_ant: "Anterior Circular Insular",
  circular_insula_inf: "Inferior Circular Insular",
  circular_insula_sup: "Superior Circular Insular",
  collat_transv_ant: "Anterior Transverse Collateral",
  collat_transv_post: "Posterior Transverse Collateral",
  "interm_prim-Jensen": "Intermediate Jensen",
  intrapariet_and_P_trans: "Intraparietal & Transverse Parietal",
  oc_middle_and_Lunatus: "Middle Occipital & Lunatus",
  oc_sup_and_transversal: "Superior & Transverse Occipital",
  parieto_occipital: "Parieto-Occipital",
  pericallosal: "Pericallosal",
  suborbital: "Suborbital",
  subparietal: "Subparietal",
};

export function formatDestrieuxName(
  key: string,
  hemisphere: "L" | "R",
): string {
  const hemiLabel = hemisphere === "L" ? "Left" : "Right";

  if (key.startsWith("G_and_S_")) {
    const rest = key.slice("G_and_S_".length);
    const base = DESTRIEUX_TOKEN_MAP[rest] ?? rest.replace(/_/g, " ");
    return `${hemiLabel} ${base} Gyrus & Sulcus`;
  }
  if (key.startsWith("G_")) {
    const rest = key.slice("G_".length);
    const base = DESTRIEUX_TOKEN_MAP[rest] ?? rest.replace(/_/g, " ");
    return base.includes("Sulcus")
      ? `${hemiLabel} ${base}`
      : `${hemiLabel} ${base} Gyrus`;
  }
  if (key.startsWith("S_")) {
    const rest = key.slice("S_".length);
    const base = DESTRIEUX_TOKEN_MAP[rest] ?? rest.replace(/_/g, " ");
    return `${hemiLabel} ${base} Sulcus`;
  }
  if (key.startsWith("Lat_Fis-")) {
    const rest = key.slice("Lat_Fis-".length);
    const base = DESTRIEUX_TOKEN_MAP[rest] ?? rest.replace(/_/g, " ");
    return `${hemiLabel} ${base}`;
  }
  if (key.startsWith("Pole_")) {
    const rest = key.slice("Pole_".length);
    const base = DESTRIEUX_TOKEN_MAP[rest] ?? `${rest} Pole`;
    return `${hemiLabel} ${base}`;
  }

  return `${hemiLabel} ${key.replace(/_/g, " ")}`;
}

export function computeSmoothNormals(
  positions: Float32Array,
  indices: Uint32Array,
): Float32Array {
  const normals = new Float32Array(positions.length);

  for (let i = 0; i < indices.length; i += 3) {
    const ia = indices[i] * 3;
    const ib = indices[i + 1] * 3;
    const ic = indices[i + 2] * 3;

    const ax = positions[ia];
    const ay = positions[ia + 1];
    const az = positions[ia + 2];

    const abx = positions[ib] - ax;
    const aby = positions[ib + 1] - ay;
    const abz = positions[ib + 2] - az;

    const acx = positions[ic] - ax;
    const acy = positions[ic + 1] - ay;
    const acz = positions[ic + 2] - az;

    // Area-weighted face normal (right-handed cross product)
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;

    normals[ia] += nx;
    normals[ia + 1] += ny;
    normals[ia + 2] += nz;

    normals[ib] += nx;
    normals[ib + 1] += ny;
    normals[ib + 2] += nz;

    normals[ic] += nx;
    normals[ic + 1] += ny;
    normals[ic + 2] += nz;
  }

  for (let i = 0; i < normals.length; i += 3) {
    const nx = normals[i];
    const ny = normals[i + 1];
    const nz = normals[i + 2];
    const len = Math.hypot(nx, ny, nz);
    if (len > 1e-8) {
      normals[i] = nx / len;
      normals[i + 1] = ny / len;
      normals[i + 2] = nz / len;
    } else {
      normals[i + 1] = 1;
    }
  }

  return normals;
}

/**
 * Estimates discrete mean curvature via 1-ring mesh Laplacian projected onto
 * vertex normals so sulcal folds gain subtle, realistic anatomical occlusion.
 */
export function computeSulcalShade(
  positions: Float32Array,
  normals: Float32Array,
  indices: Uint32Array,
): Float32Array {
  const vertexCount = positions.length / 3;
  const sumPos = new Float32Array(positions.length);
  const counts = new Uint16Array(vertexCount);

  for (let i = 0; i < indices.length; i += 3) {
    for (let corner = 0; corner < 3; corner++) {
      const vertex = indices[i + corner];
      const first = indices[i + (corner + 1) % 3] * 3;
      const second = indices[i + (corner + 2) % 3] * 3;
      for (let axis = 0; axis < 3; axis++) {
        sumPos[vertex * 3 + axis] += positions[first + axis] + positions[second + axis];
      }
      counts[vertex] += 2;
    }
  }

  const shade = new Float32Array(vertexCount);
  for (let v = 0; v < vertexCount; v++) {
    const cnt = counts[v];
    if (cnt === 0) {
      shade[v] = 1.0;
      continue;
    }
    const v3 = v * 3;
    const lx = sumPos[v3] / cnt - positions[v3];
    const ly = sumPos[v3 + 1] / cnt - positions[v3 + 1];
    const lz = sumPos[v3 + 2] / cnt - positions[v3 + 2];

    // Positive projection => concave sulcus; negative => convex gyrus crown
    const h = lx * normals[v3] + ly * normals[v3 + 1] + lz * normals[v3 + 2];
    const normalized = Math.tanh(h * 18);
    shade[v] = Math.max(0.72, Math.min(1.08, 0.94 - normalized * 0.18));
  }

  return shade;
}

export function validateBrainMeshPayload(
  raw: unknown,
): asserts raw is BrainMeshPayload {
  if (!raw || typeof raw !== "object") {
    throw new Error("Brain mesh payload must be an object.");
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.vertices) || obj.vertices.length !== TOTAL_VERTEX_COUNT) {
    throw new Error(
      `Expected ${TOTAL_VERTEX_COUNT} vertices in fsaverage5 mesh.`,
    );
  }
  if (!Array.isArray(obj.faces) || obj.faces.length === 0) {
    throw new Error("Brain mesh faces array is missing or empty.");
  }
  if (!obj.regionMap || typeof obj.regionMap !== "object") {
    throw new Error("Brain mesh regionMap dictionary is missing.");
  }
}

export function parseBrainMesh(raw: unknown): ParsedBrainMesh {
  validateBrainMeshPayload(raw);

  const { vertices, faces, regionMap } = raw;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < TOTAL_VERTEX_COUNT; i++) {
    const v = vertices[i];
    if (v[0] < minX) minX = v[0];
    if (v[0] > maxX) maxX = v[0];
    if (v[1] < minY) minY = v[1];
    if (v[1] > maxY) maxY = v[1];
    if (v[2] < minZ) minZ = v[2];
    if (v[2] > maxZ) maxZ = v[2];
  }

  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const cz = (minZ + maxZ) * 0.5;

  const rhVertexCount = TOTAL_VERTEX_COUNT - LH_VERTEX_COUNT;
  const lhPositions = new Float32Array(LH_VERTEX_COUNT * 3);
  const rhPositions = new Float32Array(rhVertexCount * 3);

  let maxRadiusSq = 0;

  // Map FreeSurfer RAS (X=Right, Y=Anterior, Z=Superior) to Three.js Y-up
  // via -90deg rotation around X: (x, y, z) -> (x, z, -y) (det = +1).
  for (let i = 0; i < TOTAL_VERTEX_COUNT; i++) {
    const v = vertices[i];
    const tx = (v[0] - cx) * MESH_WORLD_SCALE;
    const ty = (v[2] - cz) * MESH_WORLD_SCALE;
    const tz = -(v[1] - cy) * MESH_WORLD_SCALE;

    const rSq = tx * tx + ty * ty + tz * tz;
    if (rSq > maxRadiusSq) maxRadiusSq = rSq;

    if (i < LH_VERTEX_COUNT) {
      const o = i * 3;
      lhPositions[o] = tx;
      lhPositions[o + 1] = ty;
      lhPositions[o + 2] = tz;
    } else {
      const o = (i - LH_VERTEX_COUNT) * 3;
      rhPositions[o] = tx;
      rhPositions[o + 1] = ty;
      rhPositions[o + 2] = tz;
    }
  }

  const lhFaceList: number[] = [];
  const rhFaceList: number[] = [];

  for (let i = 0; i < faces.length; i++) {
    const [a, b, c] = faces[i];
    if (
      a < LH_VERTEX_COUNT &&
      b < LH_VERTEX_COUNT &&
      c < LH_VERTEX_COUNT
    ) {
      lhFaceList.push(a, b, c);
    } else if (
      a >= LH_VERTEX_COUNT &&
      b >= LH_VERTEX_COUNT &&
      c >= LH_VERTEX_COUNT
    ) {
      rhFaceList.push(
        a - LH_VERTEX_COUNT,
        b - LH_VERTEX_COUNT,
        c - LH_VERTEX_COUNT,
      );
    }
  }

  const lhIndices = new Uint32Array(lhFaceList);
  const rhIndices = new Uint32Array(rhFaceList);

  const lhNormals = computeSmoothNormals(lhPositions, lhIndices);
  const rhNormals = computeSmoothNormals(rhPositions, rhIndices);

  const lhSulcalShade = computeSulcalShade(lhPositions, lhNormals, lhIndices);
  const rhSulcalShade = computeSulcalShade(rhPositions, rhNormals, rhIndices);

  const vertexToRegion: (string | null)[] = new Array(TOTAL_VERTEX_COUNT).fill(
    null,
  );
  const regionVertices = new Map<string, Uint32Array>();
  const regionMeta = new Map<string, RegionMeta>();
  const regionsOrdered: RegionMeta[] = [];

  const sortedKeys = Object.keys(regionMap).sort();
  for (const key of sortedKeys) {
    const indices = regionMap[key];
    if (!Array.isArray(indices)) continue;

    const lhVerts: number[] = [];
    const rhVerts: number[] = [];

    for (let i = 0; i < indices.length; i++) {
      const vi = indices[i];
      if (!Number.isInteger(vi) || vi < 0 || vi >= TOTAL_VERTEX_COUNT) continue;
      if (vi < LH_VERTEX_COUNT) {
        lhVerts.push(vi);
      } else {
        rhVerts.push(vi);
      }
    }

    const registerHemisphere = (
      hemisphere: "L" | "R",
      verts: number[],
    ): void => {
      if (verts.length === 0) return;
      const id = `${hemisphere}:${key}`;
      let sx = 0;
      let sy = 0;
      let sz = 0;

      for (let i = 0; i < verts.length; i++) {
        const vi = verts[i];
        vertexToRegion[vi] = id;
        if (vi < LH_VERTEX_COUNT) {
          const o = vi * 3;
          sx += lhPositions[o];
          sy += lhPositions[o + 1];
          sz += lhPositions[o + 2];
        } else {
          const o = (vi - LH_VERTEX_COUNT) * 3;
          sx += rhPositions[o];
          sy += rhPositions[o + 1];
          sz += rhPositions[o + 2];
        }
      }

      const meta: RegionMeta = {
        id,
        key,
        hemisphere,
        displayName: formatDestrieuxName(key, hemisphere),
        vertexCount: verts.length,
        centroid: [sx / verts.length, sy / verts.length, sz / verts.length],
      };

      regionVertices.set(id, new Uint32Array(verts));
      regionMeta.set(id, meta);
      regionsOrdered.push(meta);
    };

    registerHemisphere("L", lhVerts);
    registerHemisphere("R", rhVerts);
  }

  return {
    vertexCount: TOTAL_VERTEX_COUNT,
    lhVertexCount: LH_VERTEX_COUNT,
    rhVertexCount: rhVertexCount,
    lhPositions,
    rhPositions,
    lhNormals,
    rhNormals,
    lhIndices,
    rhIndices,
    lhSulcalShade,
    rhSulcalShade,
    vertexToRegion,
    regionVertices,
    regionMeta,
    regionsOrdered,
    center: [cx, cy, cz],
    boundingRadius: Math.sqrt(maxRadiusSq),
  };
}

let cachedMeshPromise: Promise<ParsedBrainMesh> | null = null;

export function clearBrainMeshCache(): void {
  cachedMeshPromise = null;
}

export async function fetchBrainMesh(
  url = "/brain/mesh.json",
  signal?: AbortSignal,
): Promise<ParsedBrainMesh> {
  if (!cachedMeshPromise) {
    cachedMeshPromise = (async () => {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(
          `Failed to load cortical mesh (${response.status} ${response.statusText})`,
        );
      }
      const payload: unknown = await response.json();
      return parseBrainMesh(payload);
    })().catch((err) => {
      cachedMeshPromise = null;
      throw err;
    });
  }

  if (!signal) {
    return cachedMeshPromise;
  }

  return new Promise<ParsedBrainMesh>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const onAbort = () => {
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
    cachedMeshPromise!.then(
      (mesh) => {
        signal.removeEventListener("abort", onAbort);
        resolve(mesh);
      },
      (err) => {
        signal.removeEventListener("abort", onAbort);
        reject(err);
      },
    );
  });
}
