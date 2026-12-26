import fs from 'node:fs';
import path from 'node:path';
import {
  buildKaggleNotebookJson,
  SCHOLAR_FINE_TUNE_DATASET,
  toAlpacaJsonl,
  toChatMlJsonl,
  toShareGptJson,
} from '../src/data/aiFineTuneDataset';

const outDir = path.resolve(process.cwd(), 'public/datasets');
fs.mkdirSync(outDir, { recursive: true });

fs.writeFileSync(
  path.join(outDir, 'scholar-os-all-boards-chatml.jsonl'),
  `${toChatMlJsonl(SCHOLAR_FINE_TUNE_DATASET)}\n`,
  'utf8',
);
fs.writeFileSync(
  path.join(outDir, 'scholar-os-all-boards-alpaca.jsonl'),
  `${toAlpacaJsonl(SCHOLAR_FINE_TUNE_DATASET)}\n`,
  'utf8',
);
fs.writeFileSync(
  path.join(outDir, 'scholar-os-all-boards-sharegpt.json'),
  `${toShareGptJson(SCHOLAR_FINE_TUNE_DATASET)}\n`,
  'utf8',
);
fs.writeFileSync(
  path.join(outDir, 'ScholarOS_QLoRA_FineTune_Kaggle.ipynb'),
  `${buildKaggleNotebookJson('unsloth/Qwen2.5-7B-Instruct-bnb-4bit')}\n`,
  'utf8',
);

console.log(`Exported ${SCHOLAR_FINE_TUNE_DATASET.length} examples to ${outDir}`);
