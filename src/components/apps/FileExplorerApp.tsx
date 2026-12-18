import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ChevronRight,
  Compass,
  Copy,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Film,
  Folder,
  FolderOpen,
  FolderPlus,
  Globe,
  Grid,
  Image as ImageIcon,
  List,
  Music,
  Pencil,
  Plus,
  Presentation,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { UniversalFileViewer } from '../UniversalFileViewer';
import { detectVfsFileKind, formatFileKindLabel, isTextEditableKind } from '../../utils/fileViewerHelpers';
import { formatFileSize, type SubjectCode } from '../../utils/scholarLogic';
import { createStarterScholarScript } from '../../utils/scholarScript';
import { soundFx } from '../../utils/soundFx';
import type { ScholarState, VfsFile, VfsFolder } from '../../utils/storage';

interface FileExplorerAppProps {
  state: ScholarState;
  updateState: (updater: (prev: ScholarState) => ScholarState) => void;
  onOpenBrowserUrl: (url: string) => void;
  onOpenApp: (appId: string) => void;
  onOpenInScholarCode?: (file: VfsFile) => void;
  openTrashRequest?: { nonce: number } | null;
}

type SpecialView = 'notes-synced' | 'trash' | null;

export const FileExplorerApp: React.FC<FileExplorerAppProps> = ({
  state,
  updateState,
  onOpenBrowserUrl,
  onOpenApp,
  onOpenInScholarCode,
  openTrashRequest,
}) => {
  const [selectedFolderId, setSelectedFolderId] = useState<string>('folder-docs');
  const [specialView, setSpecialView] = useState<SpecialView>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
  const [search, setSearch] = useState('');
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const [draggingOver, setDraggingOver] = useState(false);

  useEffect(() => {
    if (openTrashRequest?.nonce) {
      setSpecialView('trash');
      setSearch('');
      setSelectedFileId(null);
    }
  }, [openTrashRequest?.nonce]);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [newFolderName, setNewFolderName] = useState('');
  const [showNewFolder, setShowNewFolder] = useState(false);

  const fileUploadRef = useRef<HTMLInputElement | null>(null);

  const currentFolder = state.vfsFolders.find((f) => f.id === selectedFolderId) ?? state.vfsFolders[0];

  // Build folder breadcrumb chain
  const breadcrumbs = useMemo(() => {
    const chain: VfsFolder[] = [];
    let cursor: VfsFolder | undefined = currentFolder;
    let guard = 0;
    while (cursor && guard < 10) {
      chain.unshift(cursor);
      cursor = cursor.parentId ? state.vfsFolders.find((f) => f.id === cursor!.parentId) : undefined;
      guard++;
    }
    return chain;
  }, [currentFolder, state.vfsFolders]);

  const childFolders = useMemo(() => {
    if (specialView || search.trim()) return [];
    return state.vfsFolders.filter((f) => f.parentId === selectedFolderId);
  }, [state.vfsFolders, selectedFolderId, specialView, search]);

  const visibleFiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (specialView === 'trash') {
      return state.vfsFiles.filter((f) => f.trashed && (!q || f.name.toLowerCase().includes(q)));
    }
    if (q) {
      return state.vfsFiles.filter(
        (f) => !f.trashed && (f.name.toLowerCase().includes(q) || f.content.toLowerCase().includes(q)),
      );
    }
    return state.vfsFiles.filter((f) => !f.trashed && f.folderId === selectedFolderId);
  }, [state.vfsFiles, selectedFolderId, specialView, search]);

  const activeFile = state.vfsFiles.find((f) => f.id === selectedFileId) ?? null;

  const createNewFile = (ext: VfsFile['ext']) => {
    soundFx.playSuccess();
    const now = new Date().toISOString();
    const count = state.vfsFiles.length + 1;
    const defaultName =
      ext === 'ss'
        ? `Study_App_${count}.ss`
        : ext === 'pseudo'
        ? `Algorithm_${count}.pseudo`
        : ext === 'url'
        ? `Bookmark_${count}.url`
        : ext === 'md'
        ? `Study_Sheet_${count}.md`
        : `Draft_${count}.txt`;

    const content =
      ext === 'ss'
        ? createStarterScholarScript(`Study App ${count}`)
        : ext === 'url'
        ? 'https://en.wikipedia.org/wiki/GCE_Ordinary_Level'
        : ext === 'pseudo'
        ? '// Cambridge CS 2210 Pseudocode\nDECLARE Total : INTEGER\nTotal <- 0\n'
        : `# ${defaultName.replace(/\.[^.]+$/, '')}\n\n`;

    const file: VfsFile = {
      id: `vfs-${Date.now()}`,
      folderId: specialView ? 'folder-docs' : selectedFolderId,
      name: defaultName,
      ext,
      mimeType: ext === 'md' ? 'text/markdown' : 'text/plain',
      content,
      subject: currentFolder?.subject,
      sizeBytes: new Blob([content]).size,
      trashed: false,
      updatedAt: now,
    };
    updateState((prev) => ({ ...prev, vfsFiles: [file, ...prev.vfsFiles] }));
    setSpecialView(null);
    setSelectedFileId(file.id);
  };

  const createFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    soundFx.playSuccess();
    const folder: VfsFolder = {
      id: `folder-${Date.now()}`,
      name: newFolderName.trim(),
      parentId: specialView ? null : selectedFolderId,
      subject: currentFolder?.subject,
      createdAt: new Date().toISOString(),
    };
    updateState((prev) => ({ ...prev, vfsFolders: [...prev.vfsFolders, folder] }));
    setNewFolderName('');
    setShowNewFolder(false);
    setSpecialView(null);
    setSelectedFolderId(folder.id);
  };

  const ingestFileList = (files: FileList) => {
    if (!files || files.length === 0) return;
    Array.from(files).forEach((raw) => {
      const reader = new FileReader();
      const kind = detectVfsFileKind(raw.name, raw.type);
      const isText = isTextEditableKind(kind);

      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const newFile: VfsFile = {
          id: `vfs-up-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          folderId: specialView ? 'folder-uploads' : selectedFolderId,
          name: raw.name,
          ext: kind,
          mimeType: raw.type || 'application/octet-stream',
          content: isText ? result : '',
          dataUrl: !isText ? result : undefined,
          subject: currentFolder?.subject,
          sizeBytes: raw.size,
          trashed: false,
          updatedAt: new Date().toISOString(),
        };
        updateState((prev) => ({ ...prev, vfsFiles: [newFile, ...prev.vfsFiles] }));
        setSpecialView(null);
        setSelectedFileId(newFile.id);
        soundFx.playSuccess();
      };

      if (isText) reader.readAsText(raw);
      else reader.readAsDataURL(raw);
    });
  };

  const handleUploadFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) ingestFileList(e.target.files);
    e.target.value = '';
  };

  const updateActiveFileContent = (content: string) => {
    if (!activeFile) return;
    updateState((prev) => ({
      ...prev,
      vfsFiles: prev.vfsFiles.map((f) =>
        f.id === activeFile.id
          ? {
              ...f,
              content,
              sizeBytes: new Blob([content]).size,
              updatedAt: new Date().toISOString(),
            }
          : f,
      ),
    }));
  };

  const commitRename = (fileId: string) => {
    if (!renameText.trim()) {
      setRenamingId(null);
      return;
    }
    updateState((prev) => ({
      ...prev,
      vfsFiles: prev.vfsFiles.map((f) =>
        f.id === fileId ? { ...f, name: renameText.trim(), updatedAt: new Date().toISOString() } : f,
      ),
    }));
    setRenamingId(null);
    soundFx.playDockTap();
  };

  const duplicateFile = (file: VfsFile) => {
    soundFx.playDockTap();
    const copy: VfsFile = {
      ...file,
      id: `vfs-copy-${Date.now()}`,
      name: `Copy of ${file.name}`,
      updatedAt: new Date().toISOString(),
    };
    updateState((prev) => ({ ...prev, vfsFiles: [copy, ...prev.vfsFiles] }));
    setSelectedFileId(copy.id);
  };

  const toggleTrashFile = (fileId: string, trashed: boolean) => {
    soundFx.playDockTap();
    updateState((prev) => ({
      ...prev,
      vfsFiles: prev.vfsFiles.map((f) => (f.id === fileId ? { ...f, trashed } : f)),
    }));
    if (selectedFileId === fileId) setSelectedFileId(null);
  };

  const permanentlyDeleteFile = (fileId: string) => {
    soundFx.playWindowClose();
    updateState((prev) => ({
      ...prev,
      vfsFiles: prev.vfsFiles.filter((f) => f.id !== fileId),
    }));
    if (selectedFileId === fileId) setSelectedFileId(null);
  };

  const downloadFile = (file: VfsFile) => {
    soundFx.playSuccess();
    const a = document.createElement('a');
    if (file.dataUrl) {
      a.href = file.dataUrl;
    } else {
      const blob = new Blob([file.content], { type: file.mimeType || 'text/plain' });
      a.href = URL.createObjectURL(blob);
    }
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const renderFileIcon = (ext: VfsFile['ext']) => {
    if (ext === 'image' || ext === 'svg') return <ImageIcon className="w-4 h-4 text-fuchsia-500 shrink-0" />;
    if (ext === 'pdf') return <FileText className="w-4 h-4 text-rose-500 shrink-0" />;
    if (ext === 'docx' || ext === 'doc') return <FileText className="w-4 h-4 text-blue-500 shrink-0" />;
    if (ext === 'pptx' || ext === 'ppt') return <Presentation className="w-4 h-4 text-orange-500 shrink-0" />;
    if (ext === 'xlsx' || ext === 'csv') return <FileSpreadsheet className="w-4 h-4 text-emerald-500 shrink-0" />;
    if (ext === 'audio') return <Music className="w-4 h-4 text-violet-500 shrink-0" />;
    if (ext === 'video') return <Film className="w-4 h-4 text-pink-500 shrink-0" />;
    if (ext === 'zip') return <Archive className="w-4 h-4 text-amber-500 shrink-0" />;
    if (ext === 'ss') return <Sparkles className="w-4 h-4 text-cyan-500 shrink-0" />;
    if (ext === 'url' || ext === 'html') return <Globe className="w-4 h-4 text-sky-500 shrink-0" />;
    if (ext === 'pseudo' || ext === 'code' || ext === 'json') return <FileCode2 className="w-4 h-4 text-emerald-500 shrink-0" />;
    return <FileText className="w-4 h-4 text-indigo-400 shrink-0" />;
  };

  return (
    <div className="h-full flex flex-col md:flex-row text-slate-900 dark:text-slate-100">
      {/* Finder Sidebar */}
      <aside className="w-full md:w-52 shrink-0 border-b md:border-b-0 md:border-r border-slate-900/10 dark:border-white/10 p-3 space-y-1 bg-white/35 dark:bg-slate-950/35 overflow-y-auto">
        <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Locations
        </p>
        {state.vfsFolders
          .filter((f) => f.parentId === null)
          .map((folder) => {
            const active = !specialView && selectedFolderId === folder.id;
            return (
              <button
                key={folder.id}
                type="button"
                onClick={() => {
                  soundFx.playDockTap();
                  setSpecialView(null);
                  setSelectedFolderId(folder.id);
                  setSelectedFileId(null);
                }}
                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  active
                    ? 'bg-sky-600 text-white'
                    : 'hover:bg-slate-900/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200'
                }`}
              >
                {active ? <FolderOpen className="w-3.5 h-3.5 shrink-0" /> : <Folder className="w-3.5 h-3.5 text-sky-500 shrink-0" />}
                <span className="truncate">{folder.name}</span>
              </button>
            );
          })}

        <div className="pt-2 border-t border-slate-900/10 dark:border-white/10 space-y-1">
          <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Smart Views
          </p>
          <button
            type="button"
            onClick={() => {
              soundFx.playDockTap();
              setSpecialView('notes-synced');
              setSelectedFileId(null);
            }}
            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
              specialView === 'notes-synced'
                ? 'bg-sky-600 text-white'
                : 'hover:bg-slate-900/5 dark:hover:bg-white/10'
            }`}
          >
            <span className="truncate">Notes Vault (Synced)</span>
            <span className="font-mono text-[10px] opacity-75">{state.notes.length}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundFx.playDockTap();
              setSpecialView('trash');
              setSelectedFileId(null);
            }}
            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
              specialView === 'trash'
                ? 'bg-rose-600 text-white'
                : 'hover:bg-slate-900/5 dark:hover:bg-white/10'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <Trash2 className="w-3.5 h-3.5" />
              Trash
            </span>
            <span className="font-mono text-[10px] opacity-75">
              {state.vfsFiles.filter((f) => f.trashed).length}
            </span>
          </button>
        </div>
      </aside>

      {/* Main Finder Content */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!draggingOver) setDraggingOver(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setDraggingOver(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDraggingOver(false);
          if (e.dataTransfer.files?.length) ingestFileList(e.dataTransfer.files);
        }}
        className={`flex-1 min-w-0 flex flex-col transition-colors ${
          draggingOver ? 'ring-2 ring-inset ring-sky-500 bg-sky-500/10' : ''
        }`}
      >
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-900/10 dark:border-white/10 bg-white/40 dark:bg-slate-900/40 text-xs">
          {/* Breadcrumbs */}
          <div className="flex items-center gap-1 font-semibold min-w-0">
            {specialView === 'trash' ? (
              <span>Trash</span>
            ) : specialView === 'notes-synced' ? (
              <span>My Notes Vault (Synced)</span>
            ) : (
              breadcrumbs.map((bc, idx) => (
                <React.Fragment key={bc.id}>
                  {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                  <button
                    type="button"
                    onClick={() => setSelectedFolderId(bc.id)}
                    className="hover:underline truncate cursor-pointer"
                  >
                    {bc.name}
                  </button>
                </React.Fragment>
              ))
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-300/60 dark:border-white/15 bg-white/75 dark:bg-slate-800 px-2.5 py-1">
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search files..."
                className="w-28 sm:w-36 bg-transparent outline-none text-xs"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowNewFolder((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900/10 dark:bg-white/10 hover:bg-sky-500/15 cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              Folder
            </button>
            <button
              type="button"
              onClick={() => createNewFile('md')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-600 text-white font-medium hover:bg-sky-700 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New File
            </button>
            <button
              type="button"
              onClick={() => createNewFile('pseudo')}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-medium hover:bg-emerald-700 cursor-pointer"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              .pseudo
            </button>
            <button
              type="button"
              onClick={() => createNewFile('ss')}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-600 text-white font-medium hover:bg-cyan-700 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              .ss
            </button>
            <button
              type="button"
              onClick={() => fileUploadRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white font-medium hover:bg-indigo-700 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload
            </button>
            <input
              ref={fileUploadRef}
              type="file"
              multiple
              onChange={handleUploadFiles}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => setViewMode((m) => (m === 'grid' ? 'list' : 'grid'))}
              aria-label="Toggle grid or list view"
              className="p-1.5 rounded-lg bg-slate-900/10 dark:bg-white/10 hover:bg-sky-500/15 cursor-pointer"
            >
              {viewMode === 'grid' ? <List className="w-3.5 h-3.5" /> : <Grid className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {showNewFolder && (
          <form onSubmit={createFolder} className="px-4 py-2 border-b border-slate-900/10 dark:border-white/10 bg-sky-500/10 flex items-center gap-2 text-xs">
            <input
              autoFocus
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="New subfolder name (e.g. Organic Chemistry Lab)"
              className="flex-1 rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/85 dark:bg-slate-800 px-3 py-1.5"
            />
            <button type="submit" className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-medium cursor-pointer">
              Create
            </button>
          </form>
        )}

        {/* File Listing + Inspector Split */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
          <div
            className={`${
              previewExpanded && activeFile ? 'hidden' : 'lg:col-span-5'
            } p-4 overflow-auto space-y-2 border-b lg:border-b-0 lg:border-r border-slate-900/10 dark:border-white/10`}
          >
            {specialView === 'notes-synced' ? (
              state.notes.length === 0 ? (
                <div className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center space-y-2">
                  <p>No saved study notes yet.</p>
                  <button
                    type="button"
                    onClick={() => onOpenApp('notes')}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-medium cursor-pointer"
                  >
                    Open Notes Vault
                  </button>
                </div>
              ) : (
                state.notes.map((n) => (
                  <div
                    key={n.id}
                    onClick={() => onOpenApp('notes')}
                    className="rounded-xl border border-slate-200/70 dark:border-white/10 bg-white/60 dark:bg-slate-900/50 p-3 flex items-center justify-between gap-2 cursor-pointer hover:border-sky-500"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{n.title}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {n.subject} · {n.topic}
                      </p>
                    </div>
                    <span className="text-[10px] font-mono text-slate-400">{n.updatedAt.slice(0, 10)}</span>
                  </div>
                ))
              )
            ) : (
              <>
                {childFolders.length > 0 && (
                  <div className={viewMode === 'grid' ? 'grid grid-cols-2 sm:grid-cols-3 gap-2' : 'space-y-1.5'}>
                    {childFolders.map((cf) => (
                      <button
                        key={cf.id}
                        type="button"
                        onClick={() => {
                          soundFx.playDockTap();
                          setSelectedFolderId(cf.id);
                        }}
                        className="w-full rounded-xl border border-slate-200/70 dark:border-white/10 bg-white/55 dark:bg-slate-900/45 p-2.5 flex items-center gap-2 text-left text-xs font-semibold hover:border-sky-500 cursor-pointer"
                      >
                        <Folder className="w-4 h-4 text-sky-500 shrink-0" />
                        <span className="truncate">{cf.name}</span>
                      </button>
                    ))}
                  </div>
                )}

                {visibleFiles.length === 0 && childFolders.length === 0 ? (
                  <div className="py-10 text-center space-y-2 text-xs text-slate-500 dark:text-slate-400">
                    <p>
                      {specialView === 'trash'
                        ? 'Trash is empty.'
                        : 'This folder is empty. Click "+ New File", ".pseudo", or "Upload" above, or save webpages from the Built-in Browser.'}
                    </p>
                  </div>
                ) : (
                  <div className={viewMode === 'grid' ? 'grid grid-cols-2 sm:grid-cols-3 gap-2' : 'space-y-1.5'}>
                    {visibleFiles.map((file) => {
                      const isSel = selectedFileId === file.id;
                      return (
                        <div
                          key={file.id}
                          onClick={() => {
                            soundFx.playDockTap();
                            setSelectedFileId(file.id);
                          }}
                          className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 text-xs cursor-pointer transition ${
                            isSel
                              ? 'border-sky-500 bg-sky-500/15'
                              : 'border-slate-200/70 dark:border-white/10 bg-white/60 dark:bg-slate-900/45 hover:bg-white/80 dark:hover:bg-slate-800/70'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {renderFileIcon(file.ext)}
                            {renamingId === file.id ? (
                              <input
                                autoFocus
                                value={renameText}
                                onChange={(e) => setRenameText(e.target.value)}
                                onBlur={() => commitRename(file.id)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitRename(file.id);
                                  if (e.key === 'Escape') setRenamingId(null);
                                }}
                                onClick={(e) => e.stopPropagation()}
                                className="rounded bg-white dark:bg-slate-900 px-1.5 py-0.5 text-xs border border-sky-500 outline-none w-full"
                              />
                            ) : (
                              <div className="min-w-0">
                                <p className="font-semibold truncate">{file.name}</p>
                                <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                  {formatFileSize(file.sizeBytes)} · {file.updatedAt.slice(0, 10)}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Inspector & Universal Viewer */}
          <div
            className={`${
              previewExpanded && activeFile ? 'lg:col-span-12' : 'lg:col-span-7'
            } p-4 flex flex-col min-h-[260px] bg-white/25 dark:bg-slate-950/35`}
          >
            {activeFile ? (
              <div className="flex flex-col h-full gap-3 text-xs min-h-0">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/10 dark:border-white/10 pb-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    {renderFileIcon(activeFile.ext)}
                    <div className="min-w-0">
                      <p className="font-bold truncate">{activeFile.name}</p>
                      <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        {formatFileKindLabel(detectVfsFileKind(activeFile.name, activeFile.mimeType, activeFile.ext))} · {formatFileSize(activeFile.sizeBytes)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    {activeFile.ext === 'url' && activeFile.content.startsWith('http') && (
                      <button
                        type="button"
                        onClick={() => onOpenBrowserUrl(activeFile.content.trim())}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-600 text-white font-medium cursor-pointer"
                      >
                        <Compass className="w-3 h-3" />
                        Open in Browser
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingId(activeFile.id);
                        setRenameText(activeFile.name);
                      }}
                      title="Rename file"
                      className="p-1.5 rounded-lg bg-slate-900/10 dark:bg-white/10 hover:bg-sky-500/20 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateFile(activeFile)}
                      title="Duplicate file"
                      className="p-1.5 rounded-lg bg-slate-900/10 dark:bg-white/10 hover:bg-sky-500/20 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadFile(activeFile)}
                      title="Download to disk"
                      className="p-1.5 rounded-lg bg-slate-900/10 dark:bg-white/10 hover:bg-emerald-500/20 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    {activeFile.trashed ? (
                      <>
                        <button
                          type="button"
                          onClick={() => toggleTrashFile(activeFile.id, false)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 text-white cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Restore
                        </button>
                        <button
                          type="button"
                          onClick={() => permanentlyDeleteFile(activeFile.id)}
                          className="px-2 py-1 rounded-lg bg-rose-600 text-white cursor-pointer"
                        >
                          Delete Forever
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => toggleTrashFile(activeFile.id, true)}
                        title="Move to Trash"
                        className="p-1.5 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-300 hover:bg-rose-500/30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Subject Tag:</span>
                  <select
                    value={activeFile.subject ?? ''}
                    onChange={(e) =>
                      updateState((prev) => ({
                        ...prev,
                        vfsFiles: prev.vfsFiles.map((f) =>
                          f.id === activeFile.id
                            ? { ...f, subject: (e.target.value || undefined) as SubjectCode | undefined }
                            : f,
                        ),
                      }))
                    }
                    className="rounded-lg border border-slate-300/60 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2 py-1 text-[11px]"
                  >
                    <option value="">General</option>
                    <option value="Physics">Physics (5054)</option>
                    <option value="Chemistry">Chemistry (5070)</option>
                    <option value="Computer Science">Computer Science (2210)</option>
                    <option value="Mathematics">Mathematics (4024)</option>
                  </select>
                </div>

                <div className="min-h-0 flex-1">
                  <UniversalFileViewer
                    file={activeFile}
                    onUpdateContent={(_id, next) => updateActiveFileContent(next)}
                    onOpenInScholarCode={onOpenInScholarCode}
                    expanded={previewExpanded}
                    onToggleExpand={() => setPreviewExpanded((v) => !v)}
                  />
                </div>
              </div>
            ) : (
              <div className="h-full flex items-center justify-center text-center text-xs text-slate-500 dark:text-slate-400 px-6">
                Select or drop any file (PDF, Word, PowerPoint, Excel, CSV, code, audio, video, ZIP, or binary) to preview offline.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
