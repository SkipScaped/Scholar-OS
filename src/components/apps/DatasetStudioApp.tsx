import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Cpu,
  Database,
  Download,
  ExternalLink,
  FileCode2,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  buildKaggleNotebookJson,
  DATASET_BOARDS,
  PRETRAINED_BASE_MODELS,
  SCHOLAR_FINE_TUNE_DATASET,
  toAlpacaJsonl,
  toChatMlJsonl,
  toShareGptJson,
  triggerTextDownload,
  type DatasetBoardId,
  type FineTuneExample,
  type PretrainedModelSpec,
} from '../../data/aiFineTuneDataset';
import { soundFx } from '../../utils/soundFx';

type StudioTab = 'dataset' | 'models' | 'notebook';
const CUSTOM_DATASET_KEY = 'scholar_os_custom_dataset_v1';

function loadCustomExamples(): FineTuneExample[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_DATASET_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const DatasetStudioApp: React.FC = () => {
  const [tab, setTab] = useState<StudioTab>('dataset');
  const [boardFilter, setBoardFilter] = useState<'all' | DatasetBoardId>('all');
  const [search, setSearch] = useState('');
  const [customRows, setCustomRows] = useState<FineTuneExample[]>(loadCustomExamples);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [selectedModel, setSelectedModel] = useState<PretrainedModelSpec>(
    PRETRAINED_BASE_MODELS.find((m) => m.id === 'qwen-7b') ?? PRETRAINED_BASE_MODELS[0],
  );

  // Custom row creator
  const [showAdd, setShowAdd] = useState(false);
  const [newBoard, setNewBoard] = useState<DatasetBoardId>('o-level');
  const [newSubject, setNewSubject] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newInstruction, setNewInstruction] = useState('');
  const [newResponse, setNewResponse] = useState('');

  const allExamples = useMemo(
    () => [...customRows, ...SCHOLAR_FINE_TUNE_DATASET],
    [customRows],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allExamples.filter((ex) => {
      if (boardFilter !== 'all' && ex.board !== boardFilter) return false;
      if (!q) return true;
      return (
        ex.boardLabel.toLowerCase().includes(q) ||
        ex.subject.toLowerCase().includes(q) ||
        ex.code.toLowerCase().includes(q) ||
        ex.instruction.toLowerCase().includes(q) ||
        ex.response.toLowerCase().includes(q)
      );
    });
  }, [allExamples, boardFilter, search]);

  const countsByBoard = useMemo(() => {
    const map: Record<string, number> = {};
    for (const ex of allExamples) {
      map[ex.board] = (map[ex.board] || 0) + 1;
    }
    return map;
  }, [allExamples]);

  const copyText = (key: string, text: string) => {
    void navigator.clipboard.writeText(text);
    soundFx.playDockTap();
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleAddRow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newInstruction.trim() || !newResponse.trim()) return;
    const meta = DATASET_BOARDS.find((b) => b.id === newBoard) ?? DATASET_BOARDS[0];
    const row: FineTuneExample = {
      id: `custom-${Date.now()}`,
      board: newBoard,
      boardLabel: meta.label,
      subject: newSubject.trim() || 'General',
      code: newCode.trim() || meta.shortLabel.toUpperCase(),
      level: meta.authority,
      difficulty: 'Standard',
      system: `You are Scholar AI, an exam tutor for ${meta.label} ${newSubject.trim() || 'exams'}. Follow official mark-scheme structure and show every step.`,
      instruction: newInstruction.trim(),
      response: newResponse.trim(),
      markSchemePoints: ['Custom teacher/student verified answer'],
    };
    const next = [row, ...customRows];
    setCustomRows(next);
    try {
      window.localStorage.setItem(CUSTOM_DATASET_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    setNewSubject('');
    setNewCode('');
    setNewInstruction('');
    setNewResponse('');
    setShowAdd(false);
    soundFx.playSuccess();
  };

  const handleRemoveCustom = (id: string) => {
    const next = customRows.filter((r) => r.id !== id);
    setCustomRows(next);
    try {
      window.localStorage.setItem(CUSTOM_DATASET_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const exportLabel = boardFilter === 'all' ? 'all-boards' : boardFilter;

  const pythonSnippet = `from unsloth import FastLanguageModel

model, tokenizer = FastLanguageModel.from_pretrained(
    model_name="${selectedModel.repoId}",
    max_seq_length=${selectedModel.maxSeqLen},
    dtype=None,
    load_in_4bit=True,
)
model = FastLanguageModel.get_peft_model(
    model,
    r=${selectedModel.loraR},
    lora_alpha=${selectedModel.loraAlpha},
    target_modules=["q_proj","k_proj","v_proj","o_proj","gate_proj","up_proj","down_proj"],
    use_gradient_checkpointing="unsloth",
)`;

  return (
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground overflow-hidden">
      {/* Header */}
      <header className="border-b border-border bg-card/80 backdrop-blur-md px-4 sm:px-6 py-4 space-y-3 shrink-0">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold tracking-tight">
              AI Datasets &amp; Fine-Tune Studio
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
              {allExamples.length} curated exam pairs · 9 boards (O Level, Matric, FSc, ICom, Pak Uni, A Level, IAL, IGCSE, Edexcel) · Ready for Kaggle / Unsloth
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundFx.playDockTap();
                triggerTextDownload(
                  `scholar-os-${exportLabel}-chatml.jsonl`,
                  toChatMlJsonl(filtered),
                  'application/x-ndjson',
                );
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary text-primary-foreground px-3.5 py-2 text-xs font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap min-h-[38px]"
            >
              <Download className="w-3.5 h-3.5" />
              Export ChatML JSONL ({filtered.length})
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-muted/70 w-fit max-w-full overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'dataset', label: 'Training Dataset', icon: Database },
              { id: 'models', label: 'Pre-Trained Models', icon: Cpu },
              { id: 'notebook', label: 'Kaggle Notebook', icon: FileCode2 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  soundFx.playDockTap();
                  setTab(item.id);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition ${
                  active
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5">
        {tab === 'dataset' && (
          <>
            {/* Quick static file downloads */}
            <section className="rounded-2xl border border-border bg-card p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <h2 className="text-sm font-semibold">Direct ready-to-upload files</h2>
                <p className="text-xs text-muted-foreground">
                  Download pre-built files in ChatML, Alpaca, or ShareGPT format — or filter by board below and export a subset.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <a
                  href="/datasets/scholar-os-all-boards-chatml.jsonl"
                  download="scholar-os-all-boards-chatml.jsonl"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background hover:bg-accent px-3 py-2 text-xs font-medium whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  ChatML .jsonl
                </a>
                <button
                  type="button"
                  onClick={() =>
                    triggerTextDownload(
                      `scholar-os-${exportLabel}-alpaca.jsonl`,
                      toAlpacaJsonl(filtered),
                      'application/x-ndjson',
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background hover:bg-accent px-3 py-2 text-xs font-medium whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Alpaca .jsonl
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerTextDownload(
                      `scholar-os-${exportLabel}-sharegpt.json`,
                      toShareGptJson(filtered),
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background hover:bg-accent px-3 py-2 text-xs font-medium whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  ShareGPT .json
                </button>
              </div>
            </section>

            {/* Board Filter + Search + Add */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search subject, code (5054, WPH11, 4MA1, CS301, ICom) or question..."
                    className="w-full rounded-xl border border-border bg-background pl-9 pr-3 py-2.5 text-xs outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowAdd((v) => !v)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-card hover:bg-accent px-4 py-2.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Add Example
                </button>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                <button
                  type="button"
                  onClick={() => setBoardFilter('all')}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer tabular-nums ${
                    boardFilter === 'all'
                      ? 'bg-foreground text-background'
                      : 'bg-muted/70 text-muted-foreground hover:text-foreground'
                  }`}
                >
                  All Boards ({allExamples.length})
                </button>
                {DATASET_BOARDS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setBoardFilter(b.id)}
                    className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer tabular-nums ${
                      boardFilter === b.id
                        ? 'bg-foreground text-background'
                        : 'bg-muted/70 text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {b.shortLabel} ({countsByBoard[b.id] || 0})
                  </button>
                ))}
              </div>
            </div>

            {showAdd && (
              <form
                onSubmit={handleAddRow}
                className="rounded-2xl border border-border bg-card p-4 space-y-3"
              >
                <h3 className="text-sm font-semibold">Add custom training example</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={newBoard}
                    onChange={(e) => setNewBoard(e.target.value as DatasetBoardId)}
                    className="rounded-lg border border-border bg-background px-3 py-2 text-xs outline-none"
                  >
                    {DATASET_BOARDS.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                  <input
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                    placeholder="Subject (e.g. Physics, Accounting)"
                    className="rounded-lg border border-border bg-background px-3 py-2 text-xs outline-none"
                  />
                  <input
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value)}
                    placeholder="Code (e.g. 5054, WPH11, CS201)"
                    className="rounded-lg border border-border bg-background px-3 py-2 text-xs outline-none"
                  />
                </div>
                <textarea
                  value={newInstruction}
                  onChange={(e) => setNewInstruction(e.target.value)}
                  rows={2}
                  required
                  placeholder="Exam question / student prompt..."
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs outline-none resize-y"
                />
                <textarea
                  value={newResponse}
                  onChange={(e) => setNewResponse(e.target.value)}
                  rows={4}
                  required
                  placeholder="Exact mark-scheme accurate worked solution..."
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs outline-none resize-y"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAdd(false)}
                    className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-primary text-primary-foreground px-4 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    Save to Dataset
                  </button>
                </div>
              </form>
            )}

            {/* Dataset Examples List */}
            {filtered.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
                No training examples match your search.
              </div>
            ) : (
              <div className="divide-y divide-border rounded-2xl border border-border bg-card overflow-hidden">
                {filtered.map((ex) => {
                  const isCustom = ex.id.startsWith('custom-');
                  return (
                    <article key={ex.id} className="p-4 sm:p-5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <span className="font-semibold text-foreground">{ex.boardLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>{ex.subject}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-primary">{ex.code}</span>
                          <span aria-hidden="true">·</span>
                          <span>{ex.difficulty}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              copyText(
                                ex.id,
                                JSON.stringify({
                                  messages: [
                                    { role: 'system', content: ex.system },
                                    { role: 'user', content: ex.instruction },
                                    { role: 'assistant', content: ex.response },
                                  ],
                                }),
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer"
                          >
                            {copiedKey === ex.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                            {copiedKey === ex.id ? 'Copied' : 'JSONL'}
                          </button>
                          {isCustom && (
                            <button
                              type="button"
                              onClick={() => handleRemoveCustom(ex.id)}
                              aria-label="Delete custom example"
                              className="p-1.5 rounded-md text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="text-sm font-medium text-foreground leading-snug">
                        {ex.instruction}
                      </p>

                      <pre className="rounded-xl bg-muted/60 p-3 text-xs font-mono whitespace-pre-wrap break-words text-foreground/90 leading-relaxed overflow-x-auto">
                        {ex.response}
                      </pre>

                      <p className="text-[11px] text-muted-foreground">
                        Mark scheme: {ex.markSchemePoints.join(' · ')}
                      </p>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}

        {tab === 'models' && (
          <div className="space-y-5">
            <p className="text-sm text-muted-foreground max-w-3xl">
              These are real, open-weight pre-trained Hugging Face models pre-quantized in 4-bit (<span className="font-mono text-foreground">bnb-4bit</span>) by Unsloth. Pick one below, download the JSONL dataset, and run QLoRA fine-tuning directly on a free Kaggle GPU.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {PRETRAINED_BASE_MODELS.map((m) => {
                const isSelected = selectedModel.id === m.id;
                return (
                  <article
                    key={m.id}
                    onClick={() => setSelectedModel(m)}
                    className={`rounded-2xl border p-4 space-y-3 cursor-pointer transition ${
                      isSelected
                        ? 'border-primary bg-primary/5'
                        : 'border-border bg-card hover:border-primary/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-foreground">{m.name}</h3>
                        <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                          {m.tier} · {m.params} · {m.vramTrainGb} VRAM
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          copyText(m.id, m.repoId);
                        }}
                        className="p-2 rounded-lg hover:bg-accent text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
                        aria-label={`Copy ${m.repoId}`}
                      >
                        {copiedKey === m.id ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>

                    <p className="font-mono text-[11px] text-primary break-all">{m.repoId}</p>
                    <p className="text-xs text-muted-foreground leading-relaxed">{m.recommendedFor}</p>
                    <p className="text-[11px] text-muted-foreground tabular-nums">
                      GPU: {m.kaggleGpu} · r={m.loraR} · α={m.loraAlpha} · lr={m.learningRate}
                    </p>

                    <div className="pt-2 border-t border-border flex items-center justify-between gap-2">
                      <a
                        href={m.hfUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                      >
                        Open on Hugging Face
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          triggerTextDownload(
                            `ScholarOS_QLoRA_${m.id}.ipynb`,
                            buildKaggleNotebookJson(m.repoId),
                          );
                        }}
                        className="text-xs font-semibold text-foreground hover:text-primary cursor-pointer"
                      >
                        Download .ipynb
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold">Quick-start Unsloth loader ({selectedModel.name})</h3>
                  <p className="text-xs text-muted-foreground">{selectedModel.notes}</p>
                </div>
                <button
                  type="button"
                  onClick={() => copyText('py-snippet', pythonSnippet)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-accent cursor-pointer"
                >
                  {copiedKey === 'py-snippet' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'py-snippet' ? 'Copied' : 'Copy Python'}
                </button>
              </div>
              <pre className="rounded-xl bg-slate-950 text-slate-100 p-4 text-xs font-mono overflow-x-auto leading-relaxed">
                {pythonSnippet}
              </pre>
            </section>
          </div>
        )}

        {tab === 'notebook' && (
          <div className="max-w-3xl space-y-5">
            <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
              <div>
                <h2 className="text-base font-bold">Ready-to-run Kaggle QLoRA Fine-Tuning Notebook</h2>
                <p className="text-xs text-muted-foreground mt-1">
                  Everything is pre-configured with Unsloth 4-bit loading, ChatML prompt formatting, LoRA adapters, sanity testing, and GGUF export for local offline inference.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <a
                  href="/datasets/ScholarOS_QLoRA_FineTune_Kaggle.ipynb"
                  download="ScholarOS_QLoRA_FineTune_Kaggle.ipynb"
                  className="inline-flex items-center gap-2 rounded-xl bg-primary text-primary-foreground px-4 py-2.5 text-xs font-semibold hover:opacity-90"
                >
                  <Download className="w-4 h-4" />
                  Download Default Notebook (Qwen2.5-7B)
                </a>
                <button
                  type="button"
                  onClick={() =>
                    triggerTextDownload(
                      `ScholarOS_QLoRA_${selectedModel.id}.ipynb`,
                      buildKaggleNotebookJson(selectedModel.repoId),
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-xl border border-border bg-background hover:bg-accent px-4 py-2.5 text-xs font-semibold cursor-pointer"
                >
                  <FileCode2 className="w-4 h-4" />
                  Generate for {selectedModel.params} ({selectedModel.tier})
                </button>
              </div>

              <ol className="space-y-3 pt-2 border-t border-border text-sm">
                <li className="flex gap-3">
                  <span className="font-mono text-xs font-bold text-primary mt-0.5">01</span>
                  <span>
                    Download <strong className="font-semibold">scholar-os-all-boards-chatml.jsonl</strong> from the Training Dataset tab (all 9 boards included).
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono text-xs font-bold text-primary mt-0.5">02</span>
                  <span>
                    Upload it to Kaggle as a private Dataset named <span className="font-mono text-xs">scholar-os-dataset</span>.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono text-xs font-bold text-primary mt-0.5">03</span>
                  <span>
                    Import <span className="font-mono text-xs">ScholarOS_QLoRA_FineTune_Kaggle.ipynb</span> into Kaggle, set Accelerator to <strong className="font-semibold">GPU T4 x2</strong> or <strong className="font-semibold">P100</strong>, and turn Internet ON.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono text-xs font-bold text-primary mt-0.5">04</span>
                  <span>
                    Click <strong className="font-semibold">Run All</strong>. The last cell saves both the LoRA adapter and a quantized <span className="font-mono text-xs">q4_k_m</span> GGUF model ready for Ollama, llama.cpp, or Scholar OS.
                  </span>
                </li>
              </ol>
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
