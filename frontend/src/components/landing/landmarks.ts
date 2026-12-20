// In the atlas shader each landmark occupies one channel of the region attribute.
export const landmarks = [
  {
    name: "Frontal",
    id: "L:G_front_middle",
    label: "Middle frontal gyrus",
    description: "On the outer face of the frontal lobe, between the superior and inferior frontal sulci.",
    tilt: .22, yaw: 2.05,
  },
  {
    name: "Temporal",
    id: "L:G_temporal_middle",
    label: "Middle temporal gyrus",
    description: "A long fold along the side of the cortex, below the lateral fissure.",
    tilt: -.16, yaw: 1.66,
  },
  {
    name: "Parietal",
    id: "L:G_parietal_sup",
    label: "Superior parietal lobule",
    description: "Near the top of the brain, behind the postcentral gyrus.",
    tilt: .83, yaw: 1.21,
  },
  {
    name: "Occipital",
    id: "L:G_occipital_middle",
    label: "Middle occipital gyrus",
    description: "Along the outer surface of the occipital lobe, near the back of the brain.",
    tilt: .26, yaw: .88,
  },
] as const;
