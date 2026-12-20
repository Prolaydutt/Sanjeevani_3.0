import fs from "node:fs";
import path from "node:path";
import Papa from "papaparse";
import { NlpManager } from "node-nlp";

interface AyurGenixRow {
  disease: string;
  hindi_name?: string;
  sanskrit_name?: string;
  dosha?: string;
  symptoms: string;
  ayurvedic_herbs?: string;
  formulation?: string;
  diet_lifestyle?: string;
  precautions?: string;
  severity?: string;
}

function normalizeIntentName(disease: string): string {
  return `ayurveda.${disease
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")}`;
}

async function trainModel() {
  const csvPath = path.join(process.cwd(), "data", "ayurgenix.csv");
  const modelOutPath = path.join(process.cwd(), "data", "model.nlp");

  if (!fs.existsSync(csvPath)) {
    throw new Error(`AyurGenixAI CSV dataset not found at ${csvPath}`);
  }

  const csvContent = fs.readFileSync(csvPath, "utf8");
  const parsed = Papa.parse<AyurGenixRow>(csvContent, {
    header: true,
    skipEmptyLines: true,
  });

  if (parsed.errors.length > 0) {
    console.warn("CSV parse warnings:", parsed.errors);
  }

  const manager = new NlpManager({
    languages: ["en"],
    forceNER: true,
    nlu: { log: false },
  });

  let documentCount = 0;

  for (const row of parsed.data) {
    if (!row.disease || !row.symptoms) continue;
    const intent = normalizeIntentName(row.disease);

    const symptomsList = row.symptoms
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean);

    // Register disease name, Hindi name, and Sanskrit name utterances
    const utterances = new Set<string>([
      row.disease,
      `symptoms of ${row.disease}`,
      `remedy for ${row.disease}`,
      ...(row.hindi_name ? [row.hindi_name, `treatment for ${row.hindi_name}`] : []),
      ...(row.sanskrit_name ? [row.sanskrit_name, `ayurvedic cure for ${row.sanskrit_name}`] : []),
      symptomsList.join(" "),
      `I have ${symptomsList.slice(0, 3).join(" and ")}`,
      `experiencing ${symptomsList.slice(0, 2).join(", ")}`,
    ]);

    for (const symptom of symptomsList) {
      utterances.add(symptom);
      utterances.add(`I have ${symptom}`);
      utterances.add(`suffering from ${symptom}`);
      utterances.add(`ayurvedic medicine for ${symptom}`);
    }

    for (const utterance of utterances) {
      manager.addDocument("en", utterance, intent);
      documentCount += 1;
    }

    manager.addAnswer(
      "en",
      intent,
      `Matched Ayurvedic profile: ${row.disease} (${row.dosha ?? "Tridoshic"}). Key herbs: ${row.ayurvedic_herbs ?? "Consult practitioner"}.`
    );
  }

  console.log(
    `Training node-nlp model on ${parsed.data.length} AyurGenixAI entries (${documentCount} training utterances)...`
  );
  await manager.train();
  manager.save(modelOutPath, true);
  console.log(`Saved trained model artifact to ${modelOutPath}`);
}

trainModel().catch((error) => {
  console.error("Offline NLP training failed:", error);
  process.exit(1);
});
