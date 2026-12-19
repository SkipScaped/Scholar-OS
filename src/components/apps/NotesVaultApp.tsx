import React, { useEffect, useMemo, useState } from 'react';
import {
  CloudDownload,
  CloudUpload,
  Download,
  ExternalLink,
  FilePlus2,
  FileSearch,
  FileText,
  FolderPlus,
  Globe,
  Image as ImageIcon,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  buildGoogleDocInsertRequests,
  buildGoogleDocReplaceRequests,
  buildGoogleDocUrl,
  extractGoogleDocPlainText,
  GOOGLE_DOC_MIME,
  type GoogleDocDocument,
} from '../../utils/googleDocsHelpers';
import { parseStudyDocument, type ParsedDocumentResult } from '../../utils/documentParser';
import {
  formatProviderLabel,
  generateLocalReply,
  getLocalModelSnapshot,
  resolveModelPreset,
  runLocalVision,
  runUnifiedText,
  type CloudAttachment,
  type CloudProviderId,
} from '../../utils/localLlm';
import { formatFileSize, formatScholarNotation, type SubjectCode } from '../../utils/scholarLogic';
import { isSafeHttpUrl } from '../../utils/securityHelpers';
import { soundFx } from '../../utils/soundFx';
import type { NoteItem } from '../../data/scholarSeed';
import type { ScholarState, VfsFile } from '../../utils/storage';
import { WorkspaceConnectCard } from '../WorkspaceConnectCard';

interface NotesVaultAppProps {
  state: ScholarState;
  updateState: (updater: (prev: ScholarState) => ScholarState) => void;
  user: User | null;
  workspaceToken: string | null;
  onGoogleSignIn: () => void;
  isSigningIn: boolean;
  openNoteRequest?: { noteId: string; nonce: number } | null;
  onPinShortcut?: (shortcut: {
    label: string;
    kind: 'gdoc' | 'note';
    target: string;
    iconKey: string;
    accent: string;
  }) => void;
}

const SUBJECTS: SubjectCode[] = ['Physics', 'Chemistry', 'Computer Science', 'Mathematics'];

export const NotesVaultApp: React.FC<NotesVaultAppProps> = ({
  state,
  updateState,
  user,
  workspaceToken,
  onGoogleSignIn,
  isSigningIn,
  openNoteRequest,
  onPinShortcut,
}) => {
  const [subTab, setSubTab] = useState<'notes' | 'files' | 'research' | 'drive'>('notes');
  const [selectedId, setSelectedId] = useState<string>(state.notes[0]?.id ?? '');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyCheatSheets, setOnlyCheatSheets] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Doc analyzer state
  const [rawDocFile, setRawDocFile] = useState<File | null>(null);
  const [parsedDoc, setParsedDoc] = useState<ParsedDocumentResult | null>(null);
  const [parsingDoc, setParsingDoc] = useState(false);
  const [docDragging, setDocDragging] = useState(false);
  const [renderAllPdfPages, setRenderAllPdfPages] = useState(false);
  const [showExtractedPreview, setShowExtractedPreview] = useState(false);
  const [docRouting, setDocRouting] = useState<'engine' | 'local' | 'cloud'>('engine');
  const [docMode, setDocMode] = useState<'extract' | 'notes' | 'cheatsheet' | 'ocr'>('extract');
  const [docQuestion, setDocQuestion] = useState('');
  const [docOutput, setDocOutput] = useState('');
  const [docEngineUsed, setDocEngineUsed] = useState<string | null>(null);
  const [docNotice, setDocNotice] = useState<string | null>(null);

  // Grounded Web Research state
  const [researchQuery, setResearchQuery] = useState('');
  const [researchReport, setResearchReport] = useState('');
  const [researchSources, setResearchSources] = useState<Array<{ uri: string; title?: string }>>([]);

  // Google Docs & Drive live files
  const [driveFiles, setDriveFiles] = useState<
    Array<{ id: string; name: string; mimeType: string; modifiedTime?: string; webViewLink?: string }>
  >([]);
  const [driveFilter, setDriveFilter] = useState<'all' | 'docs'>('all');
  const [driveLoading, setDriveLoading] = useState(false);
  const [driveNotice, setDriveNotice] = useState<string | null>(null);
  const [driveAuthExpired, setDriveAuthExpired] = useState(false);
  const [pendingDeleteDriveFile, setPendingDeleteDriveFile] = useState<{ id: string; name: string } | null>(null);
  const [pendingUpdateGoogleDoc, setPendingUpdateGoogleDoc] = useState<{
    noteId: string;
    docId: string;
    title: string;
  } | null>(null);

  useEffect(() => {
    if (!openNoteRequest?.noteId) return;
    setSubTab('notes');
    setSelectedId(openNoteRequest.noteId);
    setSearchQuery('');
    setOnlyCheatSheets(false);
  }, [openNoteRequest]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.notes.filter((n) => {
      if (state.studyFocusOnly && !state.activeSubjects.includes(n.subject)) return false;
      if (onlyCheatSheets && !n.isCheatSheet) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.topic.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.subject.toLowerCase().includes(q)
      );
    });
  }, [state.notes, state.studyFocusOnly, state.activeSubjects, searchQuery, onlyCheatSheets]);

  const activeNote = filteredNotes.find((n) => n.id === selectedId) ?? filteredNotes[0] ?? null;

  const updateActiveNote = (patch: Partial<NoteItem>) => {
    if (!activeNote) return;
    updateState((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === activeNote.id ? { ...n, ...patch, updatedAt: new Date().toISOString().slice(0, 10) } : n,
      ),
    }));
  };

  const handleCreateNote = () => {
    soundFx.playSuccess();
    const defaultSubj = state.activeSubjects[0] ?? 'Physics';
    const newNote: NoteItem = {
      id: `note-${Date.now()}`,
      title: 'Untitled Study Note',
      subject: defaultSubj,
      topic: 'General',
      content: '# Key Concept\n- Add mark-scheme definitions and formulas here.',
      isCheatSheet: false,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    updateState((prev) => ({ ...prev, notes: [newNote, ...prev.notes] }));
    setSelectedId(newNote.id);
  };

  const handleDeleteActiveNote = () => {
    if (!activeNote) return;
    soundFx.playDockTap();
    updateState((prev) => ({
      ...prev,
      notes: prev.notes.filter((n) => n.id !== activeNote.id),
    }));
  };

  const handleSummarize = async (mode: 'summary' | 'cheatsheet') => {
    if (!activeNote) return;
    setAiBusy(true);
    setAiError(null);
    try {
      const prompt =
        mode === 'cheatsheet'
          ? `Create a concise single-page Cambridge GCE O Level ${activeNote.subject} revision cheat sheet for "${activeNote.title}" with key definitions, formulas, and mark-scheme traps based on:\n\n${activeNote.content.slice(0, 1400)}`
          : `Summarize these Cambridge GCE O Level ${activeNote.subject} study notes ("${activeNote.title}") in 4 concise bullet points highlighting mark-scheme keywords:\n\n${activeNote.content.slice(0, 1400)}`;
      const result = await runUnifiedText({
        state,
        prompt,
        maxNewTokens: mode === 'cheatsheet' ? 240 : 160,
        cloudRequest: async () => {
          const res = await fetch('/api/ai/summarize', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: activeNote.title,
              subject: activeNote.subject,
              content: activeNote.content,
              mode,
            }),
          });
          const data = (await res.json()) as { text?: string; error?: string };
          if (!res.ok) throw new Error(data.error || 'Summary generation failed');
          return { text: data.text || '' };
        },
      });
      soundFx.playSuccess();
      if (mode === 'cheatsheet') {
        updateActiveNote({
          content: `${activeNote.content}\n\n---\n${result.text}`,
          isCheatSheet: true,
        });
      } else {
        updateActiveNote({ summary: result.text });
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Summary failed');
    } finally {
      setAiBusy(false);
    }
  };

  const handleExportMarkdown = () => {
    if (!activeNote) return;
    soundFx.playDockTap();
    const blob = new Blob([`# ${activeNote.title}\nSubject: ${activeNote.subject} (${activeNote.topic})\n\n${activeNote.content}`], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeNote.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const parseIncomingDoc = async (file: File, allPages: boolean) => {
    setParsingDoc(true);
    setAiError(null);
    setDocNotice(null);
    try {
      const result = await parseStudyDocument(file, {
        renderAllPdfPages: allPages,
        maxPdfTextPages: 20,
        maxRenderedPages: 6,
      });
      setRawDocFile(file);
      setParsedDoc(result);
      soundFx.playDockTap();
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to read uploaded file.');
    } finally {
      setParsingDoc(false);
    }
  };

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocOutput('');
    setDocEngineUsed(null);
    void parseIncomingDoc(file, renderAllPdfPages);
    e.target.value = '';
  };

  const handleToggleRenderAllPdf = (checked: boolean) => {
    setRenderAllPdfPages(checked);
    if (rawDocFile && parsedDoc?.kind === 'pdf') {
      void parseIncomingDoc(rawDocFile, checked);
    }
  };

  const handleAnalyzeDoc = async () => {
    if (!parsedDoc) return;
    setAiBusy(true);
    setAiError(null);
    setDocNotice(null);
    setDocEngineUsed(null);
    try {
      const useLocal =
        docRouting === 'local' || (docRouting === 'engine' && state.aiEngine === 'local-hf');

      const modePrompt =
        docMode === 'notes'
          ? 'Convert this study file into structured O Level Markdown revision notes with headings, bold mark-scheme keywords, and formulas.'
          : docMode === 'cheatsheet'
          ? 'Create a concise 1-page O Level cheat sheet with formulas, definitions, and common examiner traps.'
          : docMode === 'ocr'
          ? 'Transcribe all visible text, equations, labels, and diagram relationships clearly.'
          : 'Extract key points, formulas/definitions, and 5 practice O Level questions with mark-scheme keywords.';
      const qSuffix = docQuestion.trim() ? `\n\nQuestion: ${docQuestion.trim()}` : '';

      if (useLocal) {
        const needsVision =
          parsedDoc.images.length > 0 && (docMode === 'ocr' || !parsedDoc.extractedText.trim());
        const snap = getLocalModelSnapshot();

        if (needsVision) {
          if (snap.status !== 'ready' || snap.modality !== 'vision') {
            throw new Error(
              'No on-device Vision/OCR model is loaded yet. Load Florence-2 Base (OCR) in Scholar AI / Settings, or switch routing to Cloud API.',
            );
          }
          const preset = resolveModelPreset(snap.modelId);
          const reply = await runLocalVision({
            images: parsedDoc.images.slice(0, 4).map((i) => i.dataUrl),
            prompt: `${modePrompt}${qSuffix}`,
            taskPrompt: preset.architecture === 'florence2' ? '<OCR>' : undefined,
            modelId: snap.modelId,
            device: state.localHfDevice,
            maxNewTokens: 320,
          });
          setDocOutput(reply);
          setDocEngineUsed(`${preset.label} (Local)`);
          soundFx.playSuccess();
          return;
        }

        const reply = await generateLocalReply(
          `${modePrompt}${qSuffix}\n\nDocument "${parsedDoc.fileName}":\n${parsedDoc.extractedText.slice(0, 6000)}`,
          undefined,
          state.localHfModelId,
          320,
          undefined,
          0.1,
          state.localHfDevice,
        );
        setDocOutput(reply);
        setDocEngineUsed(`${resolveModelPreset(state.localHfModelId).label} (Local)`);
        soundFx.playSuccess();
        return;
      }

      const provider: CloudProviderId | 'auto' =
        state.aiEngine === 'cloud-gemini'
          ? 'gemini'
          : state.aiEngine === 'groq'
          ? 'groq'
          : state.aiEngine === 'claude'
          ? 'claude'
          : state.aiEngine === 'openrouter'
          ? 'openrouter'
          : state.aiEngine === 'openai-compat'
          ? 'openai-compat'
          : 'auto';
      const model =
        provider === 'gemini'
          ? state.geminiModel
          : provider === 'groq'
          ? state.groqModel
          : provider === 'claude'
          ? state.claudeModel
          : provider === 'openrouter'
          ? state.openrouterModel
          : provider === 'openai-compat'
          ? state.openaiCompatModel
          : undefined;

      const attachments: CloudAttachment[] = parsedDoc.images.slice(0, 6).map((img) => ({
        mimeType: img.mimeType,
        base64: img.base64,
        name: img.name,
      }));
      if (attachments.length === 0 && parsedDoc.kind === 'pdf' && parsedDoc.rawPdfBase64) {
        attachments.push({
          mimeType: 'application/pdf',
          base64: parsedDoc.rawPdfBase64,
          name: parsedDoc.fileName,
        });
      }

      const res = await fetch('/api/ai/analyze-file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: parsedDoc.fileName,
          extractedText: parsedDoc.extractedText,
          attachments,
          mode: docMode,
          question: docQuestion,
          provider,
          model,
        }),
      });
      const data = (await res.json()) as {
        text?: string;
        provider?: CloudProviderId;
        model?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Document analysis failed');
      soundFx.playSuccess();
      setDocOutput(data.text || '');
      setDocEngineUsed(
        data.provider ? formatProviderLabel(data.provider, data.model) : 'Cloud AI',
      );
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Document analysis failed');
    } finally {
      setAiBusy(false);
    }
  };

  const handleSaveDocOutputAsNote = () => {
    if (!docOutput.trim()) return;
    soundFx.playSuccess();
    const baseName = (parsedDoc?.fileName || 'Study Document').replace(/\.[^.]+$/, '');
    const modeTag =
      docMode === 'cheatsheet'
        ? 'Cheat Sheet'
        : docMode === 'notes'
        ? 'Notes'
        : docMode === 'ocr'
        ? 'OCR'
        : 'Summary';
    const newNote: NoteItem = {
      id: `note-doc-${Date.now()}`,
      title: `${baseName} · ${modeTag}`,
      subject: state.activeSubjects[0] ?? 'Physics',
      topic: 'Doc Analyzer',
      content: docOutput,
      isCheatSheet: docMode === 'cheatsheet',
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    updateState((prev) => ({ ...prev, notes: [newNote, ...prev.notes] }));
    setSelectedId(newNote.id);
    setSubTab('notes');
  };

  const handleAppendDocOutputToActive = () => {
    if (!docOutput.trim() || !activeNote) return;
    soundFx.playSuccess();
    updateActiveNote({
      content: `${activeNote.content.trimEnd()}\n\n---\n\n${docOutput.trim()}`,
    });
    setDocNotice(`Appended analysis to "${activeNote.title}".`);
  };

  const handleSaveDocOutputToFinder = () => {
    if (!docOutput.trim()) return;
    soundFx.playSuccess();
    const base = (parsedDoc?.fileName || 'study-analysis')
      .replace(/\.[^.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'study-analysis';
    const fileName = `${base}-${docMode}.md`;
    const newFile: VfsFile = {
      id: `vfs-doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      folderId: 'folder-docs',
      name: fileName,
      ext: 'md',
      mimeType: 'text/markdown',
      content: docOutput,
      subject: state.activeSubjects[0] ?? 'Physics',
      sizeBytes: new Blob([docOutput]).size,
      trashed: false,
      updatedAt: new Date().toISOString(),
    };
    updateState((prev) => ({ ...prev, vfsFiles: [newFile, ...prev.vfsFiles] }));
    setDocNotice(`Saved "${fileName}" to Finder (Documents).`);
  };

  const handleRunResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!researchQuery.trim()) return;
    setAiBusy(true);
    setAiError(null);
    try {
      const result = await runUnifiedText({
        state,
        prompt: `Give a clear, exam-focused Cambridge GCE O Level explanation for: ${researchQuery.trim()}. Include core definitions, equations, and common examiner pitfalls.`,
        maxNewTokens: 220,
        cloudRequest: async () => {
          const res = await fetch('/api/ai/research', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query: researchQuery }),
          });
          const data = (await res.json()) as {
            report?: string;
            sources?: Array<{ uri: string; title?: string }>;
            error?: string;
          };
          if (!res.ok) throw new Error(data.error || 'Web research failed');
          return { text: data.report || '', sources: data.sources || [] };
        },
      });
      soundFx.playSuccess();
      setResearchReport(result.text || '');
      setResearchSources(result.sources || []);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Web research failed');
    } finally {
      setAiBusy(false);
    }
  };

  const handleGoogleHttpError = async (res: Response, fallback: string): Promise<Error> => {
    if (res.status === 401 || res.status === 403) {
      setDriveAuthExpired(true);
      return new Error('Google permission expired or Google Docs access was not granted yet. Click Reconnect Google to continue.');
    }
    try {
      const data = (await res.json()) as { error?: { message?: string } };
      return new Error(data.error?.message || fallback);
    } catch {
      return new Error(fallback);
    }
  };

  const fetchDriveFiles = async () => {
    if (!workspaceToken) return;
    setDriveLoading(true);
    setDriveNotice(null);
    setDriveAuthExpired(false);
    try {
      const params = new URLSearchParams({
        pageSize: '20',
        q: 'trashed = false',
        fields: 'files(id,name,mimeType,modifiedTime,webViewLink)',
        orderBy: 'modifiedTime desc',
      });
      const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
        headers: { Authorization: `Bearer ${workspaceToken}` },
      });
      if (!res.ok) throw await handleGoogleHttpError(res, 'Failed to list Google Drive files');
      const data = (await res.json()) as {
        files?: Array<{ id: string; name: string; mimeType: string; modifiedTime?: string; webViewLink?: string }>;
      };
      setDriveFiles(data.files ?? []);
    } catch (err) {
      setDriveNotice(err instanceof Error ? err.message : 'Google Drive read failed');
    } finally {
      setDriveLoading(false);
    }
  };

  const importGoogleDoc = async (docId: string, fallbackName: string) => {
    if (!workspaceToken) return;
    setDriveLoading(true);
    setDriveNotice(null);
    setDriveAuthExpired(false);
    try {
      const res = await fetch(
        `https://docs.googleapis.com/v1/documents/${encodeURIComponent(docId)}`,
        { headers: { Authorization: `Bearer ${workspaceToken}` } },
      );
      if (!res.ok) throw await handleGoogleHttpError(res, 'Failed to read Google Doc');
      const doc = (await res.json()) as GoogleDocDocument;
      const parsed = extractGoogleDocPlainText(doc);
      const docUrl = buildGoogleDocUrl(docId);
      const existing = state.notes.find((n) => n.googleDocId === docId);

      if (existing) {
        updateState((prev) => ({
          ...prev,
          notes: prev.notes.map((n) =>
            n.id === existing.id
              ? {
                  ...n,
                  title: parsed.title || fallbackName,
                  content: parsed.text || n.content,
                  googleDocUrl: docUrl,
                  updatedAt: new Date().toISOString().slice(0, 10),
                }
              : n,
          ),
        }));
        setSelectedId(existing.id);
      } else {
        const imported: NoteItem = {
          id: `note-gdoc-${Date.now()}`,
          title: parsed.title || fallbackName,
          subject: state.activeSubjects[0] ?? 'Physics',
          topic: 'Google Doc',
          content: parsed.text || '(Empty Google Doc)',
          isCheatSheet: false,
          googleDocId: docId,
          googleDocUrl: docUrl,
          updatedAt: new Date().toISOString().slice(0, 10),
        };
        updateState((prev) => ({ ...prev, notes: [imported, ...prev.notes] }));
        setSelectedId(imported.id);
      }
      soundFx.playSuccess();
      setDriveNotice(`Imported "${parsed.title || fallbackName}" from Google Docs.`);
      setSubTab('notes');
    } catch (err) {
      setDriveNotice(err instanceof Error ? err.message : 'Google Doc import failed');
    } finally {
      setDriveLoading(false);
    }
  };

  const createGoogleDocFromActiveNote = async () => {
    if (!workspaceToken || !activeNote) return;
    setDriveLoading(true);
    setDriveNotice(null);
    setAiError(null);
    setDriveAuthExpired(false);
    try {
      const createRes = await fetch('https://docs.googleapis.com/v1/documents', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${workspaceToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ title: activeNote.title.trim() || 'O Level Study Note' }),
      });
      if (!createRes.ok) throw await handleGoogleHttpError(createRes, 'Failed to create Google Doc');
      const created = (await createRes.json()) as { documentId?: string };
      const docId = created.documentId;
      if (!docId) throw new Error('Google Docs did not return a document ID.');

      const bodyText = `Subject: ${activeNote.subject} (${activeNote.topic})\n\n${activeNote.content}`;
      const requests = buildGoogleDocInsertRequests(bodyText);
      if (requests.length > 0) {
        const updateRes = await fetch(
          `https://docs.googleapis.com/v1/documents/${encodeURIComponent(docId)}:batchUpdate`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${workspaceToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ requests }),
          },
        );
        if (!updateRes.ok) throw await handleGoogleHttpError(updateRes, 'Created Google Doc but failed to write body');
      }

      const docUrl = buildGoogleDocUrl(docId);
      updateActiveNote({ googleDocId: docId, googleDocUrl: docUrl });
      soundFx.playSuccess();
      setDriveNotice(`Created and linked Google Doc "${activeNote.title}".`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create Google Doc';
      setDriveNotice(msg);
      setAiError(msg);
    } finally {
      setDriveLoading(false);
    }
  };

  const confirmUpdateLinkedGoogleDoc = async () => {
    if (!workspaceToken || !pendingUpdateGoogleDoc) return;
    const targetNote = state.notes.find((n) => n.id === pendingUpdateGoogleDoc.noteId);
    if (!targetNote) {
      setPendingUpdateGoogleDoc(null);
      return;
    }
    setDriveLoading(true);
    setDriveNotice(null);
    setAiError(null);
    setDriveAuthExpired(false);
    try {
      const getRes = await fetch(
        `https://docs.googleapis.com/v1/documents/${encodeURIComponent(pendingUpdateGoogleDoc.docId)}`,
        { headers: { Authorization: `Bearer ${workspaceToken}` } },
      );
      if (!getRes.ok) throw await handleGoogleHttpError(getRes, 'Failed to read existing Google Doc');
      const existingDoc = (await getRes.json()) as GoogleDocDocument;
      const { endIndex } = extractGoogleDocPlainText(existingDoc);
      const bodyText = `Subject: ${targetNote.subject} (${targetNote.topic})\n\n${targetNote.content}`;
      const requests = buildGoogleDocReplaceRequests(endIndex, bodyText);

      if (requests.length > 0) {
        const batchRes = await fetch(
          `https://docs.googleapis.com/v1/documents/${encodeURIComponent(pendingUpdateGoogleDoc.docId)}:batchUpdate`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${workspaceToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ requests }),
          },
        );
        if (!batchRes.ok) throw await handleGoogleHttpError(batchRes, 'Failed to update Google Doc');
      }
      soundFx.playSuccess();
      setDriveNotice(`Updated Google Doc "${pendingUpdateGoogleDoc.title}".`);
      setPendingUpdateGoogleDoc(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Doc update failed';
      setDriveNotice(msg);
      setAiError(msg);
    } finally {
      setDriveLoading(false);
    }
  };

  const saveActiveNoteToDrive = async () => {
    if (!workspaceToken || !activeNote) return;
    setDriveLoading(true);
    setDriveNotice(null);
    try {
      const metadata = { name: `${activeNote.title}.md`, mimeType: 'text/markdown' };
      const bodyContent = `# ${activeNote.title}\nSubject: ${activeNote.subject}\n\n${activeNote.content}`;
      const boundary = 'scholar_os_boundary_991';
      const multipart =
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
        `--${boundary}\r\nContent-Type: text/markdown\r\n\r\n${bodyContent}\r\n--${boundary}--`;

      const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${workspaceToken}`,
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body: multipart,
      });
      if (!res.ok) throw await handleGoogleHttpError(res, 'Failed to save to Drive');
      soundFx.playSuccess();
      setDriveNotice(`Saved "${activeNote.title}.md" to Google Drive.`);
      await fetchDriveFiles();
    } catch (err) {
      setDriveNotice(err instanceof Error ? err.message : 'Drive upload failed');
    } finally {
      setDriveLoading(false);
    }
  };

  const confirmDeleteDriveFile = async () => {
    if (!workspaceToken || !pendingDeleteDriveFile) return;
    setDriveLoading(true);
    try {
      const res = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(pendingDeleteDriveFile.id)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${workspaceToken}` },
        },
      );
      if (!res.ok) throw await handleGoogleHttpError(res, 'Delete failed');
      setDriveFiles((prev) => prev.filter((f) => f.id !== pendingDeleteDriveFile.id));
      setDriveNotice(`Deleted "${pendingDeleteDriveFile.name}" from Google Drive.`);
      setPendingDeleteDriveFile(null);
    } catch (err) {
      setDriveNotice(err instanceof Error ? err.message : 'Failed to delete Drive file');
    } finally {
      setDriveLoading(false);
    }
  };

  return (
    <div className="p-5 space-y-4 text-slate-900 dark:text-slate-100 h-full flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-900/10 dark:border-white/10 pb-3 shrink-0">
        <div>
          <h3 className="text-lg font-bold tracking-tight">Notes Writer, File Vault & Doc Analyzer</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Instant offline saving · Scientific notation formatter · PDF/DOCX/XLSX/PPTX AI reader
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900/5 dark:bg-white/10">
          {(
            [
              ['notes', 'Notes & Cheat Sheets'],
              ['files', 'Analyze Docs (.pdf/.docx)'],
              ['research', 'Web Research'],
              ['drive', 'Google Docs & Drive'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                soundFx.playDockTap();
                setSubTab(id);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {aiError && (
        <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-500/10 px-3 py-2 rounded-lg">
          {aiError}
        </p>
      )}

      {subTab === 'notes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 min-h-0">
          <div className="lg:col-span-4 flex flex-col gap-2.5 border-r border-slate-900/10 dark:border-white/10 pr-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Fast search notes..."
                  aria-label="Search notes"
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/70 dark:bg-slate-800/80"
                />
              </div>
              <button
                type="button"
                onClick={handleCreateNote}
                aria-label="New note"
                className="p-2 rounded-lg bg-sky-600 text-white hover:bg-sky-700 cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyCheatSheets}
                onChange={(e) => setOnlyCheatSheets(e.target.checked)}
              />
              Single-Page Cheat Sheets only
            </label>

            <div className="space-y-1.5 overflow-auto max-h-[380px]">
              {filteredNotes.map((note) => (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => {
                    soundFx.playDockTap();
                    setSelectedId(note.id);
                  }}
                  className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                    activeNote?.id === note.id
                      ? 'border-sky-500/60 bg-sky-500/10'
                      : 'border-slate-200/70 dark:border-white/10 bg-white/40 dark:bg-slate-900/35 hover:bg-white/70 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {note.subject} · {note.topic}{note.isCheatSheet ? ' · Cheat Sheet' : ''}
                  </p>
                  <p className="text-sm font-semibold truncate">{note.title}</p>
                </button>
              ))}
            </div>
          </div>

          {activeNote ? (
            <div className="lg:col-span-8 flex flex-col gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  value={activeNote.title}
                  onChange={(e) => updateActiveNote({ title: e.target.value })}
                  aria-label="Note title"
                  className="sm:col-span-2 rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/75 dark:bg-slate-800/80 px-3 py-1.5 text-sm font-semibold"
                />
                <select
                  value={activeNote.subject}
                  onChange={(e) => updateActiveNote({ subject: e.target.value as SubjectCode })}
                  aria-label="Note subject"
                  className="rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/75 dark:bg-slate-800/80 px-2.5 py-1.5 text-xs"
                >
                  {SUBJECTS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900/5 dark:bg-white/5 p-2 rounded-xl">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateActiveNote({ content: formatScholarNotation(activeNote.content) })}
                    className="px-2.5 py-1 rounded-md bg-white/80 dark:bg-slate-800 text-xs font-medium hover:bg-white dark:hover:bg-slate-700 cursor-pointer"
                  >
                    Auto-Format Symbols (→ H₂O x²)
                  </button>
                  <button
                    type="button"
                    onClick={() => updateActiveNote({ isCheatSheet: !activeNote.isCheatSheet })}
                    className="px-2.5 py-1 rounded-md bg-white/80 dark:bg-slate-800 text-xs font-medium hover:bg-white dark:hover:bg-slate-700 cursor-pointer"
                  >
                    {activeNote.isCheatSheet ? 'Unmark Cheat Sheet' : 'Mark Cheat Sheet'}
                  </button>
                  {onPinShortcut && (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playSuccess();
                        onPinShortcut({
                          label: activeNote.title.slice(0, 32) || 'Study Note',
                          kind: 'note',
                          target: activeNote.id,
                          iconKey: 'note',
                          accent: 'from-indigo-400 via-indigo-500 to-violet-600',
                        });
                        setDriveNotice(`Pinned "${activeNote.title}" to desktop.`);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/80 dark:bg-slate-800 text-xs font-medium hover:bg-white dark:hover:bg-slate-700 cursor-pointer"
                    >
                      <Pin className="w-3 h-3" />
                      Pin
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={() => void handleSummarize('summary')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-600 text-white text-xs font-medium hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    {aiBusy ? 'Working...' : 'Summarize'}
                  </button>
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={() => void handleSummarize('cheatsheet')}
                    className="px-2.5 py-1 rounded-md bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                  >
                    1-Page Cheat Sheet
                  </button>
                  <button
                    type="button"
                    onClick={handleExportMarkdown}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-800 dark:bg-white text-white dark:text-slate-900 text-xs font-medium cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    Save File
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteActiveNote}
                    aria-label="Delete active note"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-600/90 text-white text-xs font-medium hover:bg-rose-700 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Delete
                  </button>
                </div>
              </div>

              {/* Google Docs Sync Bar */}
              {(user && workspaceToken) || activeNote.googleDocId ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/25 bg-sky-500/8 px-3 py-1.5 text-xs">
                  <span className="text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-sky-500" />
                    {activeNote.googleDocId ? 'Linked to Google Docs' : 'Google Docs connected'}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeNote.googleDocId && workspaceToken ? (
                      <button
                        type="button"
                        disabled={driveLoading}
                        onClick={() =>
                          setPendingUpdateGoogleDoc({
                            noteId: activeNote.id,
                            docId: activeNote.googleDocId!,
                            title: activeNote.title,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-sky-600 text-white text-[11px] font-medium hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Update Google Doc
                      </button>
                    ) : workspaceToken ? (
                      <button
                        type="button"
                        disabled={driveLoading}
                        onClick={() => void createGoogleDocFromActiveNote()}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-sky-600 text-white text-[11px] font-medium hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
                      >
                        <FilePlus2 className="w-3 h-3" />
                        Create Google Doc
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onGoogleSignIn}
                        className="px-2 py-1 rounded-md bg-sky-600 text-white text-[11px] font-medium hover:bg-sky-700 cursor-pointer"
                      >
                        Reconnect Google
                      </button>
                    )}
                    {activeNote.googleDocUrl && isSafeHttpUrl(activeNote.googleDocUrl) && (
                      <a
                        href={activeNote.googleDocUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/80 dark:bg-slate-800 text-[11px] font-medium hover:bg-white dark:hover:bg-slate-700"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Open
                      </a>
                    )}
                  </div>
                </div>
              ) : null}

              {pendingUpdateGoogleDoc && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <p>
                    Overwrite the body of Google Doc <strong>{pendingUpdateGoogleDoc.title}</strong> with this note&apos;s current text?
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPendingUpdateGoogleDoc(null)}
                      className="px-2.5 py-1 rounded-lg bg-slate-900/10 dark:bg-white/10 text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={driveLoading}
                      onClick={() => void confirmUpdateLinkedGoogleDoc()}
                      className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-xs font-medium hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
                    >
                      {driveLoading ? 'Updating...' : 'Confirm Overwrite'}
                    </button>
                  </div>
                </div>
              )}

              <textarea
                value={activeNote.content}
                onChange={(e) => updateActiveNote({ content: e.target.value })}
                aria-label="Note markdown editor"
                rows={10}
                className="w-full rounded-xl border border-slate-300/70 dark:border-white/15 bg-white/75 dark:bg-slate-900/70 p-3 text-xs font-mono leading-relaxed outline-none focus:ring-1 focus:ring-sky-500"
              />

              {activeNote.summary && (
                <div className="rounded-xl border border-sky-500/25 bg-sky-500/10 p-3 text-xs space-y-1">
                  <p className="font-semibold text-sky-700 dark:text-sky-300">Automated Summary</p>
                  <p className="whitespace-pre-wrap leading-relaxed">{activeNote.summary}</p>
                </div>
              )}
            </div>
          ) : (
            <div className="lg:col-span-8 flex flex-col items-center justify-center gap-3 py-12 text-center">
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                {state.notes.length === 0
                  ? 'No study notes saved yet'
                  : 'No notes match your current filter'}
              </p>
              <button
                type="button"
                onClick={handleCreateNote}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-medium hover:bg-sky-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Create First O Level Note
              </button>
            </div>
          )}
        </div>
      )}

      {subTab === 'files' && (
        <div className="space-y-4 overflow-auto flex-1 min-h-0 pr-0.5">
          <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold flex items-center gap-2">
                <FileSearch className="w-4 h-4 text-sky-500" />
                Document &amp; Diagram Analyzer
              </h4>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                PDF, DOCX, XLSX, PPTX, PNG/JPG/WEBP, TXT/MD
              </span>
            </div>

            {/* Drag-and-Drop Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDocDragging(true);
              }}
              onDragLeave={() => setDocDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDocDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) {
                  setDocOutput('');
                  setDocEngineUsed(null);
                  void parseIncomingDoc(file, renderAllPdfPages);
                }
              }}
              className={`rounded-xl border-2 border-dashed p-4 transition flex flex-col sm:flex-row items-center justify-between gap-3 ${
                docDragging
                  ? 'border-sky-500 bg-sky-500/10'
                  : 'border-slate-300/80 dark:border-white/15 bg-white/40 dark:bg-slate-950/35'
              }`}
            >
              <div className="flex items-center gap-3 text-xs">
                <div className="w-9 h-9 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-300 flex items-center justify-center shrink-0">
                  {parsingDoc ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                </div>
                <div>
                  <p className="font-medium">
                    {parsingDoc
                      ? 'Parsing document locally in browser...'
                      : parsedDoc
                      ? parsedDoc.fileName
                      : 'Drag and drop a study file here, or choose from your device'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {parsedDoc
                      ? `${parsedDoc.kind.toUpperCase()} · ${formatFileSize(parsedDoc.sizeBytes)} · ${parsedDoc.pageCount} ${parsedDoc.pageCount === 1 ? 'page' : 'pages'}${parsedDoc.scannedPageCount > 0 ? ` · ${parsedDoc.scannedPageCount} scanned` : ''}${parsedDoc.images.length > 0 ? ` · ${parsedDoc.images.length} visual preview${parsedDoc.images.length === 1 ? '' : 's'}` : ''}`
                      : 'Scanned PDF pages are automatically rendered to images for vision/OCR.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <label className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white px-3 py-1.5 text-xs font-medium cursor-pointer">
                  <span>{parsedDoc ? 'Replace File' : 'Choose File'}</span>
                  <input
                    type="file"
                    accept=".pdf,.docx,.xlsx,.pptx,.png,.jpg,.jpeg,.webp,.txt,.md"
                    onChange={handleFilePicked}
                    className="sr-only"
                  />
                </label>
                {parsedDoc && (
                  <button
                    type="button"
                    aria-label="Clear uploaded document"
                    onClick={() => {
                      setRawDocFile(null);
                      setParsedDoc(null);
                      setDocOutput('');
                      setDocEngineUsed(null);
                      setDocNotice(null);
                    }}
                    className="p-1.5 rounded-lg border border-slate-300/70 dark:border-white/15 hover:bg-rose-500/15 hover:text-rose-500 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {parsedDoc && (
              <div className="space-y-2.5 text-xs">
                {parsedDoc.kind === 'pdf' && (
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={renderAllPdfPages}
                      onChange={(e) => handleToggleRenderAllPdf(e.target.checked)}
                    />
                    Render all PDF pages as images (for diagrams &amp; graphs)
                  </label>
                )}

                {parsedDoc.warnings.length > 0 && (
                  <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200 space-y-0.5">
                    {parsedDoc.warnings.map((w, i) => (
                      <p key={i}>• {w}</p>
                    ))}
                  </div>
                )}

                {parsedDoc.images.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <ImageIcon className="w-3 h-3" />
                      Rendered Visual Pages ({parsedDoc.images.length})
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {parsedDoc.images.map((img) => (
                        <div
                          key={img.id}
                          className="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900 p-1 text-center"
                        >
                          <img
                            src={img.thumbnailDataUrl}
                            alt={img.name}
                            className="w-16 h-20 object-cover rounded"
                          />
                          {img.pageNumber && (
                            <p className="text-[10px] text-slate-500 mt-0.5 font-mono">p.{img.pageNumber}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {parsedDoc.extractedText.trim() && (
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => setShowExtractedPreview((v) => !v)}
                      className="text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      {showExtractedPreview ? 'Hide' : 'Preview'} extracted text (
                      {parsedDoc.extractedText.length.toLocaleString()} chars)
                    </button>
                    {showExtractedPreview && (
                      <pre className="max-h-36 overflow-auto rounded-lg border border-slate-200 dark:border-white/10 bg-white/75 dark:bg-slate-950/70 p-2.5 text-[11px] font-mono whitespace-pre-wrap">
                        {parsedDoc.extractedText.slice(0, 3000)}
                        {parsedDoc.extractedText.length > 3000 ? '\n…' : ''}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Routing & Output Mode */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 text-xs">
              <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Analysis output mode">
                {(
                  [
                    ['extract', 'Study Extraction'],
                    ['notes', 'Structured Notes'],
                    ['cheatsheet', '1-Page Cheat Sheet'],
                    ['ocr', 'Read Diagrams / OCR'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={docMode === id}
                    onClick={() => {
                      soundFx.playDockTap();
                      setDocMode(id);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                      docMode === id
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-900/5 dark:bg-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/15'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="inline-flex rounded-lg bg-slate-900/5 dark:bg-white/10 p-0.5 text-[11px]" role="group" aria-label="Analysis AI routing">
                {(
                  [
                    ['engine', 'App Engine'],
                    ['local', 'Local On-Device'],
                    ['cloud', 'Cloud API'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={docRouting === id}
                    onClick={() => {
                      soundFx.playDockTap();
                      setDocRouting(id);
                    }}
                    className={`px-2 py-0.5 rounded-md font-medium cursor-pointer ${
                      docRouting === id
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={docQuestion}
                onChange={(e) => setDocQuestion(e.target.value)}
                placeholder="Ask a specific question about the file (optional)..."
                aria-label="Optional document analysis question"
                className="flex-1 rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/75 dark:bg-slate-800 px-3 py-2 text-xs"
              />
              <button
                type="button"
                disabled={!parsedDoc || parsingDoc || aiBusy}
                onClick={() => void handleAnalyzeDoc()}
                className="px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-medium hover:bg-sky-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {aiBusy ? 'Analyzing...' : 'Analyze Document'}
              </button>
            </div>
          </div>

          {docNotice && (
            <p className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 rounded-lg">
              {docNotice}
            </p>
          )}

          {docOutput && (
            <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/65 dark:bg-slate-900/55 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/10 dark:border-white/10 pb-2">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Analysis Result{docEngineUsed ? ` · ${docEngineUsed}` : ''}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleSaveDocOutputAsNote}
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                  >
                    <FilePlus2 className="w-3 h-3" />
                    Save to Notes Vault
                  </button>
                  <button
                    type="button"
                    disabled={!activeNote}
                    onClick={handleAppendDocOutputToActive}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900/8 dark:bg-white/10 hover:bg-slate-900/15 dark:hover:bg-white/20 disabled:opacity-45 px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    Append to Active Note
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveDocOutputToFinder}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900/8 dark:bg-white/10 hover:bg-slate-900/15 dark:hover:bg-white/20 px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                  >
                    <FolderPlus className="w-3 h-3" />
                    Save to Finder
                  </button>
                </div>
              </div>
              <div className="text-xs whitespace-pre-wrap leading-relaxed">{docOutput}</div>
            </div>
          )}
        </div>
      )}

      {subTab === 'research' && (
        <div className="space-y-4">
          <form onSubmit={handleRunResearch} className="flex flex-col sm:flex-row gap-2">
            <input
              value={researchQuery}
              onChange={(e) => setResearchQuery(e.target.value)}
              placeholder="Research any O Level syllabus concept, past examiner report trend, or practical setup..."
              className="flex-1 rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/75 dark:bg-slate-800 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={aiBusy || !researchQuery.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-medium hover:bg-sky-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              {aiBusy ? 'Researching...' : 'Run Grounded Research'}
            </button>
          </form>

          {researchReport && (
            <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/65 dark:bg-slate-900/55 p-4 space-y-3">
              <div className="text-xs whitespace-pre-wrap leading-relaxed">{researchReport}</div>
              {researchSources.length > 0 && (
                <div className="pt-2 border-t border-slate-900/10 dark:border-white/10 space-y-1">
                  <p className="text-xs font-semibold">Cited Sources</p>
                  {researchSources
                    .filter((src) => isSafeHttpUrl(src.uri))
                    .map((src, i) => (
                      <a
                        key={`${src.uri}-${i}`}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block text-xs text-sky-600 dark:text-sky-400 hover:underline truncate"
                      >
                        {src.title || src.uri}
                      </a>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {subTab === 'drive' && (
        <div className="space-y-4 overflow-auto flex-1 min-h-0">
          {!user || !workspaceToken ? (
            <WorkspaceConnectCard
              serviceLabel="Google Docs & Drive"
              description="Sign in with Google to read, import, create, and update Google Docs alongside your Google Drive study files."
              onSignIn={onGoogleSignIn}
              isSigningIn={isSigningIn}
              notice={driveNotice}
            />
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Connected as {user.email}
                  </p>
                  <div className="inline-flex rounded-lg bg-slate-900/5 dark:bg-white/10 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setDriveFilter('all')}
                      className={`px-2 py-0.5 rounded-md cursor-pointer ${
                        driveFilter === 'all' ? 'bg-white dark:bg-slate-800 font-medium shadow-sm' : ''
                      }`}
                    >
                      All Files
                    </button>
                    <button
                      type="button"
                      onClick={() => setDriveFilter('docs')}
                      className={`px-2 py-0.5 rounded-md cursor-pointer ${
                        driveFilter === 'docs' ? 'bg-white dark:bg-slate-800 font-medium shadow-sm' : ''
                      }`}
                    >
                      Google Docs
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={driveLoading || !activeNote}
                    onClick={() => void createGoogleDocFromActiveNote()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    New Google Doc from Note
                  </button>
                  <button
                    type="button"
                    disabled={driveLoading || !activeNote}
                    onClick={() => void saveActiveNoteToDrive()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-medium hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
                  >
                    <CloudUpload className="w-3.5 h-3.5" />
                    Save .md to Drive
                  </button>
                  <button
                    type="button"
                    disabled={driveLoading}
                    onClick={() => void fetchDriveFiles()}
                    className="px-3 py-1.5 rounded-lg bg-slate-900/10 dark:bg-white/10 text-xs font-medium hover:bg-slate-900/15 dark:hover:bg-white/15 cursor-pointer"
                  >
                    {driveLoading ? 'Loading...' : 'Load Docs & Files'}
                  </button>
                </div>
              </div>

              {driveNotice && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-sky-700 dark:text-sky-300 bg-sky-500/10 px-3 py-2 rounded-lg">
                  <span>{driveNotice}</span>
                  {driveAuthExpired && (
                    <button
                      type="button"
                      onClick={onGoogleSignIn}
                      className="px-2.5 py-1 rounded-md bg-sky-600 text-white text-[11px] font-medium cursor-pointer"
                    >
                      Reconnect Google
                    </button>
                  )}
                </div>
              )}

              {pendingDeleteDriveFile && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 flex items-center justify-between gap-3">
                  <p className="text-xs">
                    Delete <strong>{pendingDeleteDriveFile.name}</strong> from your Google Drive permanently?
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPendingDeleteDriveFile(null)}
                      className="px-2.5 py-1 rounded-lg bg-slate-900/10 dark:bg-white/10 text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => void confirmDeleteDriveFile()}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-medium cursor-pointer"
                    >
                      Confirm Delete
                    </button>
                  </div>
                </div>
              )}

              <div className="divide-y divide-slate-900/10 dark:divide-white/10 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/55 dark:bg-slate-900/45">
                {driveFiles.filter((f) => driveFilter === 'all' || f.mimeType === GOOGLE_DOC_MIME).length === 0 ? (
                  <p className="p-4 text-xs text-slate-500 dark:text-slate-400">
                    {driveFiles.length === 0
                      ? 'Click "Load Docs & Files" to browse your Google Docs and Drive study files.'
                      : 'No Google Docs found in your latest 20 files.'}
                  </p>
                ) : (
                  driveFiles
                    .filter((f) => driveFilter === 'all' || f.mimeType === GOOGLE_DOC_MIME)
                    .map((file) => {
                      const isDoc = file.mimeType === GOOGLE_DOC_MIME;
                      const docUrl = isDoc
                        ? buildGoogleDocUrl(file.id)
                        : file.webViewLink && isSafeHttpUrl(file.webViewLink)
                        ? file.webViewLink
                        : null;
                      return (
                        <div key={file.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <FileText className={`w-4 h-4 shrink-0 ${isDoc ? 'text-blue-500' : 'text-sky-500'}`} />
                            <div className="min-w-0">
                              <p className="font-medium truncate">{file.name}</p>
                              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                                {isDoc ? 'Google Doc' : file.mimeType.split('.').pop() || 'Drive file'}
                                {file.modifiedTime ? ` · ${file.modifiedTime.slice(0, 10)}` : ''}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {isDoc && (
                              <button
                                type="button"
                                disabled={driveLoading}
                                onClick={() => void importGoogleDoc(file.id, file.name)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-600/15 text-blue-700 dark:text-blue-300 hover:bg-blue-600/25 text-[11px] font-medium cursor-pointer"
                              >
                                <CloudDownload className="w-3 h-3" />
                                Import
                              </button>
                            )}
                            {isDoc && onPinShortcut && (
                              <button
                                type="button"
                                aria-label={`Pin ${file.name} to desktop`}
                                onClick={() => {
                                  soundFx.playSuccess();
                                  onPinShortcut({
                                    label: file.name.slice(0, 32),
                                    kind: 'gdoc',
                                    target: buildGoogleDocUrl(file.id),
                                    iconKey: 'gdoc',
                                    accent: 'from-sky-400 via-blue-500 to-blue-600',
                                  });
                                  setDriveNotice(`Pinned Google Doc "${file.name}" to desktop.`);
                                }}
                                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 cursor-pointer"
                              >
                                <Pin className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {docUrl && (
                              <a
                                href={docUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Open ${file.name}`}
                                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                            <button
                              type="button"
                              aria-label={`Delete ${file.name}`}
                              onClick={() => setPendingDeleteDriveFile({ id: file.id, name: file.name })}
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
