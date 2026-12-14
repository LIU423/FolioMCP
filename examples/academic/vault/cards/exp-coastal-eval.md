---
id: exp-coastal-eval
type: project
date: 2024–2026
tags:
- multimodal evaluation
- remote sensing
- experimental design
- reproducibility
claims:
- id: claim-shared-split
  subject: self
  text: Designed the shared data split and comparison protocol used to evaluate six image-text baselines under matched conditions.
  verification: source_supported
  evidence:
  - source: raw/records.pdf
    page: 1
- id: claim-reproducibility
  subject: project
  text: The release includes a split manifest, six baseline configurations and per-site error summaries.
  verification: source_supported
  evidence:
  - source: raw/records.pdf
    page: 2
relationships:
- kind: publication
  target: exp-preprint
raw_refs:
- raw/records.pdf
---

# Shared-split evaluation for coastal scene understanding

Designed a comparative evaluation study for image-text models on coastal habitat descriptions. The central contribution was defining one shared train/validation/test split, a consistent label protocol, and matched evaluation conditions so that model comparisons were interpretable rather than driven by data leakage or incompatible subsets.

_Synthetic portfolio · Nora Lind._
