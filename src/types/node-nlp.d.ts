declare module "node-nlp" {
  export interface NlpClassification {
    intent: string;
    score: number;
  }

  export interface NlpProcessResult {
    locale: string;
    utterance: string;
    intent: string;
    score: number;
    classifications: NlpClassification[];
    answer?: string;
  }

  export class NlpManager {
    constructor(settings?: Record<string, unknown>);
    addDocument(locale: string, utterance: string, intent: string): void;
    addAnswer(locale: string, intent: string, answer: string): void;
    train(): Promise<void>;
    process(locale: string, text: string): Promise<NlpProcessResult>;
    save(srcFileName?: string, minified?: boolean): void;
    load(srcFileName?: string): void;
  }
}
