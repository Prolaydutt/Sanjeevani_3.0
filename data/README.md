# Sanjeevani Ayurvedic Knowledge Base (`data/`)

This directory holds the structured datasets and trained NLP artifact for **Layer 4B (Custom NLP and Local Retrieval Pipeline)** and **Layer 6B/6C (Database and Data Sources Layer)**:

- `ayurgenix.csv`: Structured AyurGenixAI-compatible Ayurvedic disease, symptom, dosha, herb, formulation, and lifestyle dataset. You may replace this file with the full ~15,160-entry AyurGenixAI CSV (preserving column headers or mapping them in `src/lib/ai/nlp-retriever.ts`) and re-run `npm run train:nlp`.
- `medicinal_plants.csv`: Indian Medicinal Plants dataset schema aligned with NMPB & FRLHT (~7,680 datapoints full corpus).
- `medicines.json`: Classical Ayurvedic formulations, indications, dosages, and contraindications for the JSON retrieval branch.
- `symptoms.json`: Symptom-to-Dosha taxonomy, red-flag clinical triage alerts, and herb mappings for the JSON retrieval branch.
- `model.nlp`: Pre-trained `node-nlp` intent classification model generated offline via `npm run train:nlp` (`scripts/train-nlp.ts`).
