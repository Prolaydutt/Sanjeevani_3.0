import fs from "node:fs/promises";
import path from "node:path";
import Papa from "papaparse";
import { NlpManager } from "node-nlp";

/**
 * Layer 4B: Custom NLP and Local Retrieval Pipeline
 * Technologies: node-nlp; pre-trained model.nlp artifact; PapaParse;
 * custom AyurGenixAI retriever; keyword-based scoring and retrieval;
 * TypeScript-based local JSON retrieval.
 *
 * Parallel retrieval paths (CSV branch and JSON branch) execute concurrently
 * and converge at disease/symptom matching -> structured Ayurvedic response.
 */

export interface AyurGenixCsvRecord {
  disease: string;
  hindi_name: string;
  sanskrit_name: string;
  dosha: string;
  symptoms: string;
  ayurvedic_herbs: string;
  formulation: string;
  diet_lifestyle: string;
  precautions: string;
  severity: string;
}

export interface MedicinalPlantRecord {
  botanical_name: string;
  sanskrit_name: string;
  common_name: string;
  part_used: string;
  rasa: string;
  virya: string;
  vipaka: string;
  dosha_action: string;
  primary_indications: string;
  source_reference: string;
}

export interface AyurvedicMedicineJson {
  id: string;
  name: string;
  sanskritName: string;
  category: string;
  doshaEffect: string;
  keyIngredients: string[];
  indications: string[];
  typicalDosage: string;
  contraindications: string[];
  classicalReference: string;
}

export interface SymptomClusterJson {
  id: string;
  symptom: string;
  keywords: string[];
  primaryDosha: string;
  bodySystem: string;
  possibleConditions: string[];
  redFlags: string[];
  recommendedHerbs: string[];
  guidance: string;
}

export interface ScoredCsvMatch {
  record: AyurGenixCsvRecord;
  score: number;
  matchedTerms: string[];
}

export interface AyurvedicSymptomResponse {
  pipeline: "Layer 4B · Custom NLP & Parallel Local Retrieval";
  query: string;
  nlpClassification: {
    intent: string;
    confidence: number;
    topCandidates: Array<{ intent: string; score: number }>;
    modelLoaded: boolean;
  };
  parallelBranches: {
    csvBranchCount: number;
    jsonBranchCount: number;
    executionMs: number;
  };
  matchedConditions: ScoredCsvMatch[];
  matchedFormulations: AyurvedicMedicineJson[];
  matchedSymptomClusters: SymptomClusterJson[];
  matchedPlants: MedicinalPlantRecord[];
  doshaProfile: Array<{ dosha: string; weight: number }>;
  redFlags: string[];
  markdownSummary: string;
}

const STOP_WORDS = new Set([
  "i",
  "have",
  "am",
  "feeling",
  "experiencing",
  "with",
  "and",
  "or",
  "the",
  "a",
  "an",
  "my",
  "in",
  "on",
  "for",
  "of",
  "to",
  "from",
  "since",
  "days",
  "mild",
  "severe",
  "very",
  "pain",
  "problem",
]);

let cachedNlpManager: NlpManager | null = null;

async function getNlpManager(): Promise<{ manager: NlpManager; modelLoaded: boolean }> {
  if (cachedNlpManager) {
    return { manager: cachedNlpManager, modelLoaded: true };
  }

  const modelPath = path.join(process.cwd(), "data", "model.nlp");
  const manager = new NlpManager({
    languages: ["en"],
    forceNER: true,
    nlu: { log: false },
  });

  try {
    await fs.access(modelPath);
    manager.load(modelPath);
    cachedNlpManager = manager;
    return { manager, modelLoaded: true };
  } catch {
    return { manager, modelLoaded: false };
  }
}

function tokenize(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

function normalizeIntentSlug(disease: string): string {
  return `ayurveda.${disease
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")}`;
}

/**
 * Parallel Path 1: AyurGenixAI CSV + NMPB/FRLHT Medicinal Plants via PapaParse
 */
async function retrieveFromCsvBranch(
  query: string,
  tokens: string[],
  predictedIntent: string
): Promise<{
  conditions: ScoredCsvMatch[];
  plants: MedicinalPlantRecord[];
}> {
  const ayurCsvPath = path.join(process.cwd(), "data", "ayurgenix.csv");
  const plantsCsvPath = path.join(process.cwd(), "data", "medicinal_plants.csv");

  const [ayurRaw, plantsRaw] = await Promise.all([
    fs.readFile(ayurCsvPath, "utf8"),
    fs.readFile(plantsCsvPath, "utf8"),
  ]);

  const parsedAyur = Papa.parse<AyurGenixCsvRecord>(ayurRaw, {
    header: true,
    skipEmptyLines: true,
  });

  const parsedPlants = Papa.parse<MedicinalPlantRecord>(plantsRaw, {
    header: true,
    skipEmptyLines: true,
  });

  const normalizedQuery = query.toLowerCase();

  const scoredConditions: ScoredCsvMatch[] = parsedAyur.data
    .filter((row) => row.disease && row.symptoms)
    .map((row) => {
      let score = 0;
      const matchedTerms: string[] = [];

      if (normalizeIntentSlug(row.disease) === predictedIntent) {
        score += 5;
        matchedTerms.push("NLP Intent Match");
      }

      const symptomItems = row.symptoms
        .split(";")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);

      for (const sym of symptomItems) {
        if (normalizedQuery.includes(sym)) {
          score += 4;
          matchedTerms.push(sym);
        }
      }

      const searchableText = [
        row.disease,
        row.hindi_name,
        row.sanskrit_name,
        row.symptoms,
        row.ayurvedic_herbs,
      ]
        .join(" ")
        .toLowerCase();

      for (const token of tokens) {
        if (searchableText.includes(token)) {
          score += 1.5;
          if (!matchedTerms.includes(token)) {
            matchedTerms.push(token);
          }
        }
      }

      return { record: row, score, matchedTerms };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  // Match medicinal plants mentioned in top conditions or matching query tokens
  const topHerbsText = scoredConditions
    .map((c) => c.record.ayurvedic_herbs.toLowerCase())
    .join(" ");

  const scoredPlants = parsedPlants.data
    .map((plant) => {
      let score = 0;
      const plantKeys = [
        plant.sanskrit_name,
        plant.common_name,
        plant.botanical_name,
      ]
        .join(" ")
        .toLowerCase();

      for (const token of tokens) {
        if (plant.primary_indications.toLowerCase().includes(token)) score += 2;
        if (plantKeys.includes(token)) score += 3;
      }

      const sanskritTokens = plant.sanskrit_name.toLowerCase().split(/[\s/]+/);
      for (const st of sanskritTokens) {
        if (st.length > 3 && topHerbsText.includes(st)) {
          score += 3;
        }
      }

      return { plant, score };
    })
    .filter((p) => p.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map((p) => p.plant);

  return {
    conditions: scoredConditions,
    plants: scoredPlants,
  };
}

/**
 * Parallel Path 2: TypeScript-based Local JSON Retrieval (medicines.json & symptoms.json)
 */
async function retrieveFromJsonBranch(
  query: string,
  tokens: string[]
): Promise<{
  medicines: AyurvedicMedicineJson[];
  symptoms: SymptomClusterJson[];
}> {
  const medicinesPath = path.join(process.cwd(), "data", "medicines.json");
  const symptomsPath = path.join(process.cwd(), "data", "symptoms.json");

  const [medicinesRaw, symptomsRaw] = await Promise.all([
    fs.readFile(medicinesPath, "utf8"),
    fs.readFile(symptomsPath, "utf8"),
  ]);

  const medicines = JSON.parse(medicinesRaw) as AyurvedicMedicineJson[];
  const symptomClusters = JSON.parse(symptomsRaw) as SymptomClusterJson[];
  const normalizedQuery = query.toLowerCase();

  const matchedClusters = symptomClusters
    .map((cluster) => {
      let score = 0;
      for (const kw of cluster.keywords) {
        if (normalizedQuery.includes(kw.toLowerCase())) {
          score += 4;
        }
      }
      const haystack = `${cluster.symptom} ${cluster.keywords.join(" ")} ${cluster.possibleConditions.join(" ")}`.toLowerCase();
      for (const token of tokens) {
        if (haystack.includes(token)) score += 1.5;
      }
      return { cluster, score };
    })
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((c) => c.cluster);

  const clusterConditionsText = matchedClusters
    .flatMap((c) => c.possibleConditions)
    .join(" ")
    .toLowerCase();

  const matchedMedicines = medicines
    .map((med) => {
      let score = 0;
      for (const ind of med.indications) {
        if (normalizedQuery.includes(ind.toLowerCase())) {
          score += 4;
        }
        if (clusterConditionsText.includes(ind.toLowerCase())) {
          score += 2;
        }
      }
      const medText = `${med.name} ${med.indications.join(" ")} ${med.keyIngredients.join(" ")}`.toLowerCase();
      for (const token of tokens) {
        if (medText.includes(token)) score += 1.5;
      }
      return { med, score };
    })
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((m) => m.med);

  return {
    medicines: matchedMedicines,
    symptoms: matchedClusters,
  };
}

function computeDoshaProfile(
  conditions: ScoredCsvMatch[],
  clusters: SymptomClusterJson[]
): Array<{ dosha: string; weight: number }> {
  const counts = { Vata: 0, Pitta: 0, Kapha: 0 };

  for (const item of conditions) {
    const d = item.record.dosha.toLowerCase();
    if (d.includes("vata")) counts.Vata += Math.round(item.score);
    if (d.includes("pitta")) counts.Pitta += Math.round(item.score);
    if (d.includes("kapha")) counts.Kapha += Math.round(item.score);
  }

  for (const cluster of clusters) {
    const d = cluster.primaryDosha.toLowerCase();
    if (d.includes("vata")) counts.Vata += 3;
    if (d.includes("pitta")) counts.Pitta += 3;
    if (d.includes("kapha")) counts.Kapha += 3;
  }

  const total = counts.Vata + counts.Pitta + counts.Kapha || 1;
  return [
    { dosha: "Vata", weight: Math.round((counts.Vata / total) * 100) },
    { dosha: "Pitta", weight: Math.round((counts.Pitta / total) * 100) },
    { dosha: "Kapha", weight: Math.round((counts.Kapha / total) * 100) },
  ];
}

function buildMarkdownSummary(params: {
  query: string;
  prakriti?: string;
  conditions: ScoredCsvMatch[];
  medicines: AyurvedicMedicineJson[];
  plants: MedicinalPlantRecord[];
  redFlags: string[];
}): string {
  if (params.conditions.length === 0 && params.medicines.length === 0) {
    return [
      `### No Exact Ayurvedic Match Found`,
      `No direct match was found in the local AyurGenixAI dataset for **"${params.query}"**.`,
      `- Try describing specific symptoms (e.g., *fever and chills*, *burning acidity*, *joint stiffness*, *dry cough*, *insomnia*).`,
      `- For laboratory report interpretation or complex multi-system symptoms, use the **Medical Report Summarizer** or **Prescription Parser** (Layer 4A).`,
    ].join("\n\n");
  }

  const primary = params.conditions[0]?.record;
  const lines: string[] = [];

  if (primary) {
    lines.push(`### Primary Ayurvedic Assessment: ${primary.disease}`);
    lines.push(
      `- **Classical / Regional Name:** ${primary.sanskrit_name} (${primary.hindi_name})\n` +
        `- **Dosha Involvement:** ${primary.dosha}${params.prakriti && params.prakriti !== "unknown" ? ` (Patient Prakriti: ${params.prakriti.toUpperCase()})` : ""}\n` +
        `- **Key Herbs:** ${primary.ayurvedic_herbs.split(";").join(", ")}\n` +
        `- **Classical Formulations:** ${primary.formulation.split(";").join(", ")}\n` +
        `- **Diet & Lifestyle (Pathya):** ${primary.diet_lifestyle}`
    );
    lines.push(`> **Clinical Precaution:** ${primary.precautions}`);
  }

  if (params.medicines.length > 0) {
    lines.push(`### Classical Formulations (JSON Knowledge Branch)`);
    for (const med of params.medicines.slice(0, 3)) {
      lines.push(
        `- **${med.name}** (*${med.category}*, ${med.doshaEffect}): ${med.typicalDosage}. *Avoid in:* ${med.contraindications.join(", ")}.`
      );
    }
  }

  if (params.plants.length > 0) {
    lines.push(`### Supporting Medicinal Plants (NMPB / FRLHT Reference)`);
    for (const plant of params.plants.slice(0, 3)) {
      lines.push(
        `- **${plant.sanskrit_name}** (*${plant.botanical_name}*): Part used — ${plant.part_used}; Virya — ${plant.virya}; Action — ${plant.dosha_action}.`
      );
    }
  }

  if (params.redFlags.length > 0) {
    lines.push(`### When to Seek Immediate Medical Care`);
    lines.push(params.redFlags.map((flag) => `- ${flag}`).join("\n"));
  }

  return lines.join("\n\n");
}

export async function runAyurvedicNlpPipeline(params: {
  query: string;
  prakriti?: string;
}): Promise<AyurvedicSymptomResponse> {
  const startedAt = Date.now();
  const tokens = tokenize(params.query);

  // Step 1: node-nlp Intent Classification using trained model.nlp
  const { manager, modelLoaded } = await getNlpManager();
  let predictedIntent = "None";
  let confidence = 0;
  let topCandidates: Array<{ intent: string; score: number }> = [];

  if (modelLoaded) {
    const nlpResult = await manager.process("en", params.query);
    predictedIntent = nlpResult.intent || "None";
    confidence = Number((nlpResult.score ?? 0).toFixed(3));
    topCandidates = (nlpResult.classifications ?? [])
      .slice(0, 4)
      .map((c) => ({
        intent: c.intent,
        score: Number(c.score.toFixed(3)),
      }));
  }

  // Step 2: Parallel Retrieval Paths (CSV Branch || JSON Branch)
  const [csvBranch, jsonBranch] = await Promise.all([
    retrieveFromCsvBranch(params.query, tokens, predictedIntent),
    retrieveFromJsonBranch(params.query, tokens),
  ]);

  // Step 3: Converge & synthesize structured Ayurvedic response
  const redFlags = Array.from(
    new Set(jsonBranch.symptoms.flatMap((cluster) => cluster.redFlags))
  );

  const doshaProfile = computeDoshaProfile(
    csvBranch.conditions,
    jsonBranch.symptoms
  );

  const markdownSummary = buildMarkdownSummary({
    query: params.query,
    prakriti: params.prakriti,
    conditions: csvBranch.conditions,
    medicines: jsonBranch.medicines,
    plants: csvBranch.plants,
    redFlags,
  });

  return {
    pipeline: "Layer 4B · Custom NLP & Parallel Local Retrieval",
    query: params.query,
    nlpClassification: {
      intent: predictedIntent,
      confidence,
      topCandidates,
      modelLoaded,
    },
    parallelBranches: {
      csvBranchCount: csvBranch.conditions.length + csvBranch.plants.length,
      jsonBranchCount: jsonBranch.medicines.length + jsonBranch.symptoms.length,
      executionMs: Date.now() - startedAt,
    },
    matchedConditions: csvBranch.conditions,
    matchedFormulations: jsonBranch.medicines,
    matchedSymptomClusters: jsonBranch.symptoms,
    matchedPlants: csvBranch.plants,
    doshaProfile,
    redFlags,
    markdownSummary,
  };
}
