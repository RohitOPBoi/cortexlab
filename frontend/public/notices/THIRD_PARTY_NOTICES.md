# Third-party notices

## Bundled cortical template and atlas conversion

The fsaverage5 pial template originates with FreeSurfer, The General Hospital Corporation (MGH) and contributors.

All or portions of this licensed product (such portions are the "Software") have been obtained under license from The General Hospital Corporation "MGH" and are subject to the following terms and conditions:

**The complete agreement, including all of Part B, accompanies this notice in [FREESURFER-NOTICE.txt](FREESURFER-NOTICE.txt). Include it with every distributed asset package and user documentation.** The agreement includes as-is warranty disclaimers and states that clinical applications are neither recommended nor advised.

Modification notice: `frontend/public/brain/mesh.json` is a JSON conversion, not an original FreeSurfer file. It concatenates left then right pial coordinates, offsets right triangle indices by 10,242, and converts Destrieux annotations to bilateral named lists excluding Unknown/Medial_wall/empty names. Source coordinates are unchanged. Dataset access: Nilearn contributors. Reference export: [rehanmollick/NeuroDesignV2](https://github.com/rehanmollick/NeuroDesignV2/blob/ea41250d89272049ab8ecc2043063112817dbe4e/scripts/export_mesh.py).

Atlas attribution: Christophe Destrieux, Bruce Fischl, Anders Dale and Eric Halgren, Automatic parcellation of human cortical gyri and sulci using standard anatomical nomenclature, NeuroImage 53 (2010), 1–15, [doi:10.1016/j.neuroimage.2010.06.010](https://doi.org/10.1016/j.neuroimage.2010.06.010). Attribution does not resolve atlas permission uncertainty; see [LICENSE_AUDIT.md](LICENSE_AUDIT.md).

## Optional TRIBE v2; no weights bundled

Copyright (c) Meta Platforms, Inc. and affiliates. All rights reserved. [TRIBE v2 source](https://github.com/facebookresearch/tribev2/tree/af58661791a351a448a489042a28f6c37e1c14b7) and [model](https://huggingface.co/facebook/tribev2) are under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). Full terms and warranty disclaimer: [TRIBE-CC-BY-NC-4.0.txt](TRIBE-CC-BY-NC-4.0.txt). CortexLab's optional adapter changes stimulus handling to repeated still-image video and temporal averaging; this is an experimental application, not an upstream-validated protocol or endorsement. Static presets are synthetic, not TRIBE predictions or measured human responses.

Separate extractor terms apply if installed: V-JEPA2 and DINOv2 model cards specify Apache-2.0; W2v-BERT 2.0 specifies MIT; Llama 3.2-3B uses its Community License and Acceptable Use Policy. None of their weights is included. Review each extractor before enabling the optional worker. A future Llama-containing distribution must include its required Notice and branding; this synthetic application does not claim to contain Llama.

## Website and local image model

See [the asset inventory](LICENSE_AUDIT.md) for CLIP, LAION, the local SqueezeNet 1.1 model, font licences, frontend packages and remaining atlas distribution questions.
