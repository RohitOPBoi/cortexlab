export interface RegionDescription {
  anatomicalName: string;
  lobe: "Frontal" | "Parietal" | "Temporal" | "Occipital" | "Insular" | "Limbic / Cingulate";
  corticalContext: string;
}

/**
 * Complete anatomical dictionary for the 74 bilateral Destrieux (aparc.a2009s)
 * cortical surface keys present in /public/brain/mesh.json.
 * Strictly cortical anatomical descriptions and design-hypothesis context only
 * (no subcortical, clinical, or diagnostic claims).
 */
export const DESTRIEUX_REGION_MAP: Record<string, RegionDescription> = {
  G_Ins_lg_and_S_cent_ins: {
    anatomicalName: "Long insular gyrus & central insular sulcus",
    lobe: "Insular",
    corticalContext: "Salience integration and interoceptive tone during visual appraisal.",
  },
  "G_and_S_cingul-Ant": {
    anatomicalName: "Anterior cingulate gyrus & sulcus (ACC)",
    lobe: "Limbic / Cingulate",
    corticalContext: "Conflict monitoring when layout elements compete for response selection.",
  },
  "G_and_S_cingul-Mid-Ant": {
    anatomicalName: "Middle-anterior cingulate gyrus & sulcus",
    lobe: "Limbic / Cingulate",
    corticalContext: "Executive attention allocation across competing interface cues.",
  },
  "G_and_S_cingul-Mid-Post": {
    anatomicalName: "Middle-posterior cingulate gyrus & sulcus",
    lobe: "Limbic / Cingulate",
    corticalContext: "Visuospatial orientation and task-set shift coordination.",
  },
  G_and_S_frontomargin: {
    anatomicalName: "Frontomarginal gyrus & sulcus",
    lobe: "Frontal",
    corticalContext: "Anterior prefrontal evaluation of multi-option visual propositions.",
  },
  G_and_S_occipital_inf: {
    anatomicalName: "Inferior occipital gyrus & sulcus",
    lobe: "Occipital",
    corticalContext: "Early contour, contrast edge, and shape boundary extraction.",
  },
  G_and_S_paracentral: {
    anatomicalName: "Paracentral lobule & sulcus",
    lobe: "Frontal",
    corticalContext: "Medial sensorimotor boundary region included in whole-cortex coverage.",
  },
  G_and_S_subcentral: {
    anatomicalName: "Subcentral gyrus & sulci",
    lobe: "Parietal",
    corticalContext: "Inferior pericentral cortex; baseline structural control region.",
  },
  G_and_S_transv_frontopol: {
    anatomicalName: "Transverse frontopolar gyri & sulci",
    lobe: "Frontal",
    corticalContext: "Rostral prefrontal integration of abstract aesthetic framing.",
  },
  "G_cingul-Post-dorsal": {
    anatomicalName: "Posterior-dorsal cingulate gyrus",
    lobe: "Limbic / Cingulate",
    corticalContext: "Contextual framing and global scene coherence appraisal.",
  },
  "G_cingul-Post-ventral": {
    anatomicalName: "Posterior-ventral cingulate gyrus",
    lobe: "Limbic / Cingulate",
    corticalContext: "Retrosplenial-adjacent spatial context integration.",
  },
  G_cuneus: {
    anatomicalName: "Cuneus",
    lobe: "Occipital",
    corticalContext: "Early retinotopic visual cortex sensitive to local luminance and density.",
  },
  "G_front_inf-Opercular": {
    anatomicalName: "Inferior frontal gyrus, pars opercularis",
    lobe: "Frontal",
    corticalContext: "Structured hierarchy parsing and sequential label decoding.",
  },
  "G_front_inf-Orbital": {
    anatomicalName: "Inferior frontal gyrus, pars orbitalis",
    lobe: "Frontal",
    corticalContext: "Semantic and affective valuation of headline or offer framing.",
  },
  "G_front_inf-Triangul": {
    anatomicalName: "Inferior frontal gyrus, pars triangularis",
    lobe: "Frontal",
    corticalContext: "Linguistic-visual binding across headlines, badges, and CTAs.",
  },
  G_front_middle: {
    anatomicalName: "Middle frontal gyrus (dlPFC)",
    lobe: "Frontal",
    corticalContext: "Working-memory load and top-down executive filtering of visual clutter.",
  },
  G_front_sup: {
    anatomicalName: "Superior frontal gyrus",
    lobe: "Frontal",
    corticalContext: "Goal-directed attention maintenance and cognitive demand modulation.",
  },
  G_insular_short: {
    anatomicalName: "Short insular gyri",
    lobe: "Insular",
    corticalContext: "Anterior insular salience detection for prominent alerts and contrast.",
  },
  "G_oc-temp_lat-fusifor": {
    anatomicalName: "Lateral occipito-temporal (fusiform) gyrus",
    lobe: "Temporal",
    corticalContext: "High-level form, typography, and portrait-configuration recognition.",
  },
  "G_oc-temp_med-Lingual": {
    anatomicalName: "Lingual gyrus",
    lobe: "Occipital",
    corticalContext: "Visual word-form and global figure-ground contrast processing.",
  },
  "G_oc-temp_med-Parahip": {
    anatomicalName: "Parahippocampal gyrus (cortical surface)",
    lobe: "Temporal",
    corticalContext: "Ventral cortical scene-layout and environmental context processing.",
  },
  G_occipital_middle: {
    anatomicalName: "Middle occipital gyrus",
    lobe: "Occipital",
    corticalContext: "Mid-level spatial frequency, pattern complexity, and edge grouping.",
  },
  G_occipital_sup: {
    anatomicalName: "Superior occipital gyrus",
    lobe: "Occipital",
    corticalContext: "Dorsal-stream visual spatial layout and upper-field salience.",
  },
  G_orbital: {
    anatomicalName: "Orbital gyri (OFC)",
    lobe: "Frontal",
    corticalContext: "Orbitofrontal valuation of clean visual reward vs. friction cues.",
  },
  "G_pariet_inf-Angular": {
    anatomicalName: "Angular gyrus",
    lobe: "Parietal",
    corticalContext: "Cross-modal semantic synthesis of numbers, icons, and copy.",
  },
  "G_pariet_inf-Supramar": {
    anatomicalName: "Supramarginal gyrus",
    lobe: "Parietal",
    corticalContext: "Phonological and attentional reorienting across dense UI badges.",
  },
  G_parietal_sup: {
    anatomicalName: "Superior parietal lobule",
    lobe: "Parietal",
    corticalContext: "Voluntary spatial attention shifts across multi-column grids.",
  },
  G_postcentral: {
    anatomicalName: "Postcentral gyrus",
    lobe: "Parietal",
    corticalContext: "Primary somatosensory strip; baseline cortical reference area.",
  },
  G_precentral: {
    anatomicalName: "Precentral gyrus",
    lobe: "Frontal",
    corticalContext: "Motor-preparatory cortex linked to affordance and action-target clarity.",
  },
  G_precuneus: {
    anatomicalName: "Precuneus",
    lobe: "Parietal",
    corticalContext: "Visuospatial imagery and holistic composition integration.",
  },
  G_rectus: {
    anatomicalName: "Gyrus rectus",
    lobe: "Frontal",
    corticalContext: "Ventromedial prefrontal aesthetic and value appraisal.",
  },
  G_subcallosal: {
    anatomicalName: "Subcallosal gyrus",
    lobe: "Limbic / Cingulate",
    corticalContext: "Ventral medial affective tone modulation.",
  },
  "G_temp_sup-G_T_transv": {
    anatomicalName: "Anterior transverse temporal gyrus (Heschl)",
    lobe: "Temporal",
    corticalContext: "Perisylvian temporal cortex; baseline cross-modal reference.",
  },
  "G_temp_sup-Lateral": {
    anatomicalName: "Superior temporal gyrus, lateral aspect",
    lobe: "Temporal",
    corticalContext: "Social/expressive cue and language-prosody association cortex.",
  },
  "G_temp_sup-Plan_polar": {
    anatomicalName: "Planum polare of superior temporal gyrus",
    lobe: "Temporal",
    corticalContext: "Anterior temporal narrative and semantic context binding.",
  },
  "G_temp_sup-Plan_tempo": {
    anatomicalName: "Planum temporale",
    lobe: "Temporal",
    corticalContext: "Posterior temporal sequence and lexical-structural integration.",
  },
  G_temporal_inf: {
    anatomicalName: "Inferior temporal gyrus",
    lobe: "Temporal",
    corticalContext: "Ventral visual object, icon, and brand-mark identification.",
  },
  G_temporal_middle: {
    anatomicalName: "Middle temporal gyrus",
    lobe: "Temporal",
    corticalContext: "Semantic retrieval linking UI symbols to learned meanings.",
  },
  "Lat_Fis-ant-Horizont": {
    anatomicalName: "Horizontal ramus of anterior lateral sulcus",
    lobe: "Frontal",
    corticalContext: "Inferior frontal boundary for semantic-syntactic parsing.",
  },
  "Lat_Fis-ant-Vertical": {
    anatomicalName: "Vertical ramus of anterior lateral sulcus",
    lobe: "Frontal",
    corticalContext: "Anterior opercular junction supporting label discrimination.",
  },
  "Lat_Fis-post": {
    anatomicalName: "Posterior ramus of lateral sulcus",
    lobe: "Temporal",
    corticalContext: "Temporoparietal junction boundary for multisensory orienting.",
  },
  Pole_occipital: {
    anatomicalName: "Occipital pole (V1/V2 foveal)",
    lobe: "Occipital",
    corticalContext: "Central-field contrast, sharpness, and focal-point luminance load.",
  },
  Pole_temporal: {
    anatomicalName: "Temporal pole",
    lobe: "Temporal",
    corticalContext: "High-level conceptual and affective framing of subjects.",
  },
  S_calcarine: {
    anatomicalName: "Calcarine sulcus",
    lobe: "Occipital",
    corticalContext: "Primary visual cortex folding along horizontal meridian contrast.",
  },
  S_central: {
    anatomicalName: "Central sulcus",
    lobe: "Frontal",
    corticalContext: "Sensorimotor boundary landmark between frontal and parietal lobes.",
  },
  "S_cingul-Marginalis": {
    anatomicalName: "Marginal branch of cingulate sulcus",
    lobe: "Limbic / Cingulate",
    corticalContext: "Posterior medial attentional switching boundary.",
  },
  S_circular_insula_ant: {
    anatomicalName: "Anterior circular sulcus of insula",
    lobe: "Insular",
    corticalContext: "Salience-network anchor responsive to intrusive warnings or friction.",
  },
  S_circular_insula_inf: {
    anatomicalName: "Inferior circular sulcus of insula",
    lobe: "Insular",
    corticalContext: "Ventral insular integration of sensory tone.",
  },
  S_circular_insula_sup: {
    anatomicalName: "Superior circular sulcus of insula",
    lobe: "Insular",
    corticalContext: "Dorsal insular alerting and cognitive effort signaling.",
  },
  S_collat_transv_ant: {
    anatomicalName: "Anterior transverse collateral sulcus",
    lobe: "Temporal",
    corticalContext: "Ventral medial visual-category boundary.",
  },
  S_collat_transv_post: {
    anatomicalName: "Posterior transverse collateral sulcus",
    lobe: "Occipital",
    corticalContext: "Ventral visual surface texture and scene boundary processing.",
  },
  S_front_inf: {
    anatomicalName: "Inferior frontal sulcus",
    lobe: "Frontal",
    corticalContext: "Rule-based visual search and cognitive control demand.",
  },
  S_front_middle: {
    anatomicalName: "Middle frontal sulcus",
    lobe: "Frontal",
    corticalContext: "Dorsolateral working-memory maintenance under dense layouts.",
  },
  S_front_sup: {
    anatomicalName: "Superior frontal sulcus",
    lobe: "Frontal",
    corticalContext: "Frontal eye-field-adjacent saccade planning and scanpath effort.",
  },
  "S_interm_prim-Jensen": {
    anatomicalName: "Sulcus intermedius primus (Jensen)",
    lobe: "Parietal",
    corticalContext: "Inferior parietal junction integrating spatial and symbolic labels.",
  },
  S_intrapariet_and_P_trans: {
    anatomicalName: "Intraparietal & transverse parietal sulci",
    lobe: "Parietal",
    corticalContext: "Visual search efficiency, quantitative comparison, and focal selection.",
  },
  "S_oc-temp_lat": {
    anatomicalName: "Lateral occipito-temporal sulcus",
    lobe: "Temporal",
    corticalContext: "Ventral stream boundary for typography and object discrimination.",
  },
  "S_oc-temp_med_and_Lingual": {
    anatomicalName: "Medial occipito-temporal & lingual sulcus",
    lobe: "Occipital",
    corticalContext: "Retinotopic pattern density and reading-surface contrast.",
  },
  S_oc_middle_and_Lunatus: {
    anatomicalName: "Middle occipital & lunate sulci",
    lobe: "Occipital",
    corticalContext: "Extrastriate edge clutter and mid-level contour crowding.",
  },
  S_oc_sup_and_transversal: {
    anatomicalName: "Superior & transverse occipital sulci",
    lobe: "Occipital",
    corticalContext: "Dorsal occipital spatial grouping and figure-ground separation.",
  },
  S_occipital_ant: {
    anatomicalName: "Anterior occipital sulcus",
    lobe: "Occipital",
    corticalContext: "Motion/depth-cue boundary in lateral visual cortex.",
  },
  "S_orbital-H_Shaped": {
    anatomicalName: "H-shaped orbital sulcus",
    lobe: "Frontal",
    corticalContext: "Orbitofrontal integration of aesthetic coherence and reward.",
  },
  S_orbital_lateral: {
    anatomicalName: "Lateral orbital sulcus",
    lobe: "Frontal",
    corticalContext: "Lateral OFC evaluation of competing visual choices.",
  },
  "S_orbital_med-olfact": {
    anatomicalName: "Medial orbital sulcus",
    lobe: "Frontal",
    corticalContext: "Medial OFC positive valuation and low-friction preference cues.",
  },
  S_parieto_occipital: {
    anatomicalName: "Parieto-occipital sulcus",
    lobe: "Occipital",
    corticalContext: "Global scene-layout boundary linking early vision and spatial attention.",
  },
  S_pericallosal: {
    anatomicalName: "Pericallosal sulcus",
    lobe: "Limbic / Cingulate",
    corticalContext: "Medial callosal boundary strip.",
  },
  S_postcentral: {
    anatomicalName: "Postcentral sulcus",
    lobe: "Parietal",
    corticalContext: "Anterior parietal transition toward spatial-attention cortex.",
  },
  "S_precentral-inf-part": {
    anatomicalName: "Inferior precentral sulcus",
    lobe: "Frontal",
    corticalContext: "Action-cue and oculomotor target selection boundary.",
  },
  "S_precentral-sup-part": {
    anatomicalName: "Superior precentral sulcus",
    lobe: "Frontal",
    corticalContext: "Dorsal saccadic scanpath and gaze-guidance region.",
  },
  S_suborbital: {
    anatomicalName: "Suborbital sulcus",
    lobe: "Frontal",
    corticalContext: "Ventromedial frontal affective evaluation.",
  },
  S_subparietal: {
    anatomicalName: "Subparietal sulcus",
    lobe: "Parietal",
    corticalContext: "Posteromedial integrative imagery and semantic coherence.",
  },
  S_temporal_inf: {
    anatomicalName: "Inferior temporal sulcus",
    lobe: "Temporal",
    corticalContext: "Ventral object and graphic-element boundary processing.",
  },
  S_temporal_sup: {
    anatomicalName: "Superior temporal sulcus",
    lobe: "Temporal",
    corticalContext: "Gaze-direction, expressive portrait cues, and social salience.",
  },
  S_temporal_transverse: {
    anatomicalName: "Transverse temporal sulcus",
    lobe: "Temporal",
    corticalContext: "Superior temporal structural landmark.",
  },
};

export interface FormattedRegion {
  id: string;
  hemisphere: "L" | "R";
  hemisphereLabel: "Left" | "Right";
  atlasKey: string;
  anatomicalName: string;
  lobe: string;
  corticalContext: string;
}

export function formatRegionId(regionId: string): FormattedRegion {
  const match = /^(L|R):(.+)$/.exec(regionId);
  const hemisphere: "L" | "R" = match?.[1] === "R" ? "R" : "L";
  const atlasKey = match ? match[2] : regionId;
  const entry = DESTRIEUX_REGION_MAP[atlasKey];

  return {
    id: regionId,
    hemisphere,
    hemisphereLabel: hemisphere === "L" ? "Left" : "Right",
    atlasKey,
    anatomicalName: entry?.anatomicalName ?? atlasKey.replaceAll("_", " "),
    lobe: entry?.lobe ?? "Cortical",
    corticalContext:
      entry?.corticalContext ??
      "Cortical surface region from the fsaverage5 Destrieux atlas.",
  };
}
