import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Download,
  Eye,
  FileText,
  Heart,
  LoaderCircle,
  PencilLine,
  RefreshCw,
  Save,
  Trash2,
  Wand2,
} from 'lucide-react';
import { api, downloadFile } from '../api/client';
import type { DocumentStatus, FieldDef, UserDocumentDetail } from '../api/types';
import { EmptyState, ErrorState, Notice, Skeleton, usePageTitle } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { countLabel, formatTime } from '../lib/format';

type SaveState = 'saved' | 'dirty' | 'saving' | 'error';

function todayIso(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function initialFields(defs: FieldDef[], values: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of defs) {
    const existing = values ? values[f.key] : undefined;
    if (existing !== undefined && existing !== null) {
      out[f.key] = existing;
    } else if (f.defaultValue === 'today') {
      out[f.key] = todayIso();
    } else {
      out[f.key] = f.defaultValue || '';
    }
  }
  return out;
}

function safeFileName(title: string): string {
  const cleaned = title.trim().replace(/[\\/:*?"<>|\n\r]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (cleaned || 'document').slice(0, 120);
}

export function EditorPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useToast();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const [loaded, setLoaded] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [status, setStatus] = useState<DocumentStatus>('DRAFT');
  const [favorite, setFavorite] = useState(false);
  const [manualEdited, setManualEdited] = useState(false);

  const [templateFields, setTemplateFields] = useState<FieldDef[]>([]);
  const [templateTitle, setTemplateTitle] = useState<string | null>(null);
  const [templateCategory, setTemplateCategory] = useState<string | null>(null);
  const [sourceLabel, setSourceLabel] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const fieldsRef = useRef<Record<string, string>>({});
  const fieldsDirtyRef = useRef(false);
  const manualEditedRef = useRef(false);
  manualEditedRef.current = manualEdited;

  const [rebuilding, setRebuilding] = useState(false);
  const [rebuildError, setRebuildError] = useState<string | null>(null);
  const [lastBuiltAt, setLastBuiltAt] = useState<Date | null>(null);
  const [confirmRebuild, setConfirmRebuild] = useState(false);

  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'edit' | 'preview'>('edit');
  const [fieldsOpen, setFieldsOpen] = useState(true);
  const [exporting, setExporting] = useState<'pdf' | 'docx' | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const savedRef = useRef({ title: '', content: '', status: 'DRAFT' as DocumentStatus, favorite: false });
  const latestRef = useRef({ title: '', content: '', status: 'DRAFT' as DocumentStatus, favorite: false });
  latestRef.current = { title, content, status, favorite };
  const fieldsDefsRef = useRef<FieldDef[]>([]);
  fieldsDefsRef.current = templateFields;

  const saveTimer = useRef<number | null>(null);
  const fieldsTimer = useRef<number | null>(null);
  const savingRef = useRef(false);
  const savingPromiseRef = useRef<Promise<boolean> | null>(null);
  const rebuildingRef = useRef(false);
  const loadedRef = useRef(false);
  loadedRef.current = loaded;

  usePageTitle(title.trim() ? title : 'Редактор документа');

  const hasChanges = useCallback((): boolean => {
    const cur = latestRef.current;
    const s = savedRef.current;
    return (
      cur.title !== s.title ||
      cur.content !== s.content ||
      cur.status !== s.status ||
      cur.favorite !== s.favorite ||
      fieldsDirtyRef.current
    );
  }, []);

  const applyLoaded = useCallback((d: UserDocumentDetail) => {
    savedRef.current = { title: d.title, content: d.content, status: d.status, favorite: d.favorite };
    latestRef.current = { title: d.title, content: d.content, status: d.status, favorite: d.favorite };
    setTitle(d.title);
    setContent(d.content);
    setStatus(d.status);
    setFavorite(d.favorite);
    setManualEdited(d.manualEdited);
    manualEditedRef.current = d.manualEdited;
    const defs = d.templateFields || [];
    const init = initialFields(defs, d.fields || {});
    setTemplateFields(defs);
    fieldsDefsRef.current = defs;
    setFields(init);
    fieldsRef.current = init;
    fieldsDirtyRef.current = false;
    setTemplateTitle(d.templateTitle || null);
    setTemplateCategory(d.templateCategory || null);
    setSourceLabel(d.sourceLabel || null);
    setLastBuiltAt(null);
    setRebuildError(null);
    setSaveError(null);
    setSaveState('saved');
    setSavedAt(d.updatedAt ? new Date(d.updatedAt) : new Date());
    loadedRef.current = true;
    setLoaded(true);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    setNotFound(false);
    setLoaded(false);
    loadedRef.current = false;
    api.userDocs
      .get(id)
      .then((d) => {
        if (!cancelled) applyLoaded(d);
      })
      .catch((err) => {
        if (cancelled) return;
        const status = (err as { status?: number })?.status;
        if (status === 404) setNotFound(true);
        else setLoadError(err instanceof Error ? err.message : 'Не удалось загрузить документ');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id, applyLoaded, reloadTick]);

  const saveNow = useCallback(async (): Promise<boolean> => {
    if (!id || !loadedRef.current) return false;
    // Если сохранение уже идёт — дожидаемся его и при необходимости повторяем.
    if (savingRef.current && savingPromiseRef.current) {
      await savingPromiseRef.current;
      if (!hasChanges()) return true;
    }
    if (!hasChanges()) {
      setSaveState('saved');
      return true;
    }

    const snapshot = {
      title: latestRef.current.title,
      content: latestRef.current.content,
      status: latestRef.current.status,
      favorite: latestRef.current.favorite,
      fields: fieldsRef.current,
      fieldsDirty: fieldsDirtyRef.current,
      manualEdited: manualEditedRef.current,
    };

    savingRef.current = true;
    setSaveState('saving');
    setSaveError(null);
    let resolveFn: (v: boolean) => void = () => undefined;
    savingPromiseRef.current = new Promise<boolean>((res) => {
      resolveFn = res;
    });

    try {
      const payload: {
        title?: string;
        content?: string;
        fields?: Record<string, string>;
        status?: DocumentStatus;
        favorite?: boolean;
        manualEdited?: boolean;
      } = {
        title: snapshot.title,
        content: snapshot.content,
        status: snapshot.status,
        favorite: snapshot.favorite,
        manualEdited: snapshot.manualEdited,
      };
      if (snapshot.fieldsDirty) payload.fields = snapshot.fields;

      const updated = await api.userDocs.update(id, payload);

      savedRef.current = {
        title: updated.title,
        content: updated.content,
        status: updated.status,
        favorite: updated.favorite,
      };
      if (snapshot.fieldsDirty && fieldsRef.current === snapshot.fields) {
        fieldsDirtyRef.current = false;
      }
      setSavedAt(new Date());

      const latest = latestRef.current;
      const sameAsSent =
        latest.title === snapshot.title &&
        latest.content === snapshot.content &&
        latest.status === snapshot.status &&
        latest.favorite === snapshot.favorite;

      if (sameAsSent) {
        latestRef.current = {
          title: updated.title,
          content: updated.content,
          status: updated.status,
          favorite: updated.favorite,
        };
        if (updated.title !== latest.title) setTitle(updated.title);
        if (updated.content !== latest.content) setContent(updated.content);
        if (updated.status !== latest.status) setStatus(updated.status);
        if (updated.favorite !== latest.favorite) setFavorite(updated.favorite);
        if (!fieldsDirtyRef.current) setSaveState('saved');
      } else {
        // Пока шло сохранение, пользователь продолжил редактировать — сохраним ещё раз.
        const stillDirty =
          latest.title !== updated.title ||
          latest.content !== updated.content ||
          latest.status !== updated.status ||
          latest.favorite !== updated.favorite ||
          fieldsDirtyRef.current;
        setSaveState(stillDirty ? 'dirty' : 'saved');
      }
      return true;
    } catch (err) {
      setSaveState('error');
      setSaveError(err instanceof Error ? err.message : 'Не удалось сохранить изменения');
      return false;
    } finally {
      savingRef.current = false;
      savingPromiseRef.current = null;
      resolveFn(true);
    }
  }, [id, hasChanges]);

  // Автосохранение заголовка, текста, статуса и избранного
  useEffect(() => {
    if (!loaded) return;
    const s = savedRef.current;
    const dirty = title !== s.title || content !== s.content || status !== s.status || favorite !== s.favorite;
    if (!dirty) {
      if (!savingRef.current && !fieldsDirtyRef.current) {
        setSaveState((prev) => (prev === 'error' ? prev : 'saved'));
      }
      return;
    }
    if (!savingRef.current) setSaveState('dirty');
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      saveTimer.current = null;
      void saveNow();
    }, 900);
    return () => {
      if (saveTimer.current) {
        window.clearTimeout(saveTimer.current);
        saveTimer.current = null;
      }
    };
  }, [title, content, status, favorite, loaded, saveNow]);

  const rebuildNow = useCallback(
    async (fieldsToUse: Record<string, string>): Promise<boolean> => {
      if (!id || !loadedRef.current) return false;
      if (rebuildingRef.current) return false;
      rebuildingRef.current = true;
      setRebuilding(true);
      setRebuildError(null);
      try {
        if (savingPromiseRef.current) await savingPromiseRef.current;
        if (saveTimer.current) {
          window.clearTimeout(saveTimer.current);
          saveTimer.current = null;
        }
        // сначала сохраняем заголовок/статус/избранное, если они изменились
        const cur = latestRef.current;
        const s = savedRef.current;
        if (cur.title !== s.title || cur.status !== s.status || cur.favorite !== s.favorite) {
          await saveNow();
        }
        const titleBefore = latestRef.current.title;
        const statusBefore = latestRef.current.status;
        const favBefore = latestRef.current.favorite;
        const updated = await api.userDocs.rebuild(id, fieldsToUse);
        savedRef.current = {
          title: updated.title,
          content: updated.content,
          status: updated.status,
          favorite: updated.favorite,
        };
        fieldsRef.current = updated.fields || {};
        fieldsDirtyRef.current = false;
        setFields(updated.fields || {});
        setContent(updated.content);
        setManualEdited(false);
        manualEditedRef.current = false;
        if (latestRef.current.title === titleBefore) setTitle(updated.title);
        if (latestRef.current.status === statusBefore) setStatus(updated.status);
        if (latestRef.current.favorite === favBefore) setFavorite(updated.favorite);
        setSavedAt(new Date());
        setLastBuiltAt(new Date());
        setSaveState('saved');
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Не удалось пересобрать документ из шаблона';
        setRebuildError(msg);
        notify(msg, 'error');
        return false;
      } finally {
        rebuildingRef.current = false;
        setRebuilding(false);
      }
    },
    [id, notify, saveNow],
  );

  const flushAll = useCallback(async (): Promise<boolean> => {
    if (!loadedRef.current) return true;
    if (saveTimer.current) {
      window.clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    if (fieldsTimer.current) {
      window.clearTimeout(fieldsTimer.current);
      fieldsTimer.current = null;
    }
    if (fieldsDirtyRef.current && !manualEditedRef.current && fieldsDefsRef.current.length > 0) {
      return rebuildNow(fieldsRef.current);
    }
    return saveNow();
  }, [rebuildNow, saveNow]);

  // Ctrl/Cmd + S
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void flushAll().then((ok) => {
          if (ok) notify('Изменения сохранены', 'success');
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flushAll, notify]);

  // Предупреждение при закрытии вкладки с несохранёнными изменениями
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (loadedRef.current && hasChanges()) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [hasChanges]);

  // Досохраняем при уходе со страницы
  const saveNowRef = useRef(saveNow);
  saveNowRef.current = saveNow;
  const hasChangesRef = useRef(hasChanges);
  hasChangesRef.current = hasChanges;
  useEffect(() => {
    return () => {
      if (saveTimer.current) {
        window.clearTimeout(saveTimer.current);
        saveTimer.current = null;
      }
      if (fieldsTimer.current) {
        window.clearTimeout(fieldsTimer.current);
        fieldsTimer.current = null;
      }
      if (loadedRef.current && hasChangesRef.current()) {
        void saveNowRef.current();
      }
    };
  }, []);

  const onTitleChange = (value: string) => {
    setTitle(value);
    setSaveError(null);
  };

  const onContentChange = (value: string) => {
    setContent(value);
    setSaveError(null);
    if (!manualEditedRef.current) {
      setManualEdited(true);
    }
  };

  const onFieldChange = (key: string, value: string) => {
    const next = { ...fieldsRef.current, [key]: value };
    fieldsRef.current = next;
    setFields(next);
    setRebuildError(null);
    if (manualEditedRef.current) {
      // Текст уже правился вручную: сохраняем только значения анкеты, не трогая текст.
      fieldsDirtyRef.current = true;
      setSaveState((prev) => (prev === 'saving' ? prev : 'dirty'));
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => {
        saveTimer.current = null;
        void saveNow();
      }, 900);
    } else {
      if (fieldsTimer.current) window.clearTimeout(fieldsTimer.current);
      fieldsTimer.current = window.setTimeout(() => {
        fieldsTimer.current = null;
        void rebuildNow(fieldsRef.current);
      }, 900);
    }
  };

  const handleRebuildClick = () => {
    if (rebuilding) return;
    if (manualEditedRef.current) {
      setConfirmRebuild(true);
    } else {
      if (fieldsTimer.current) {
        window.clearTimeout(fieldsTimer.current);
        fieldsTimer.current = null;
      }
      void rebuildNow(fieldsRef.current);
    }
  };

  const confirmRebuildNow = async () => {
    setConfirmRebuild(false);
    if (fieldsTimer.current) {
      window.clearTimeout(fieldsTimer.current);
      fieldsTimer.current = null;
    }
    const ok = await rebuildNow(fieldsRef.current);
    if (ok) notify('Документ пересобран из шаблона', 'success');
  };

  const handleExport = async (format: 'pdf' | 'docx') => {
    if (exporting) return;
    setExporting(format);
    try {
      const ok = await flushAll();
      if (!ok) {
        notify('Не удалось сохранить последние изменения. Проверьте соединение и попробуйте ещё раз.', 'error');
        return;
      }
      await downloadFile(`/user-documents/${id}/export/${format}`, `${safeFileName(title)}.${format}`);
      notify(`Файл ${format.toUpperCase()} сформирован и скачан`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Не удалось сформировать файл', 'error');
    } finally {
      setExporting(null);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      if (fieldsTimer.current) window.clearTimeout(fieldsTimer.current);
      await api.userDocs.remove(id);
      notify('Документ удалён', 'success');
      loadedRef.current = false;
      navigate('/account');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Не удалось удалить документ', 'error');
      setDeleting(false);
      setDeleteOpen(false);
    }
  };

  const handleManualSave = async () => {
    const ok = await flushAll();
    if (ok) notify('Изменения сохранены', 'success');
  };

  const filledCount = useMemo(() => {
    let n = 0;
    for (const f of templateFields) {
      const v = (fields[f.key] || '').trim();
      if (v) n++;
    }
    return n;
  }, [fields, templateFields]);

  const requiredMissing = useMemo(
    () => templateFields.filter((f) => f.required && !(fields[f.key] || '').trim()).length,
    [fields, templateFields],
  );

  const hasTemplate = templateFields.length > 0;

  // Горячие клавиши Esc для модалок
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmRebuild && !rebuilding) setConfirmRebuild(false);
        if (deleteOpen && !deleting) setDeleteOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmRebuild, rebuilding, deleteOpen, deleting]);

  if (loading) {
    return (
      <div className="container page">
        <Skeleton style={{ width: 150, height: 18 }} />
        <div className="skeleton-card" style={{ marginTop: 20 }}>
          <Skeleton style={{ width: '48%', height: 34 }} />
          <Skeleton style={{ width: '100%', height: 16, marginTop: 16 }} />
        </div>
        <div className="editor-layout" style={{ marginTop: 22 }}>
          <div className="skeleton-card">
            <Skeleton style={{ width: '55%', height: 22 }} />
            <Skeleton style={{ width: '100%', height: 40, marginTop: 18 }} />
            <Skeleton style={{ width: '100%', height: 40, marginTop: 12 }} />
            <Skeleton style={{ width: '100%', height: 64, marginTop: 12 }} />
          </div>
          <div className="skeleton-card">
            <Skeleton style={{ width: '35%', height: 22 }} />
            <Skeleton style={{ width: '100%', height: 14, marginTop: 16 }} />
            <Skeleton style={{ width: '95%', height: 14, marginTop: 8 }} />
            <Skeleton style={{ width: '88%', height: 14, marginTop: 8 }} />
          </div>
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="container page">
        <EmptyState
          icon={<FileText size={26} />}
          title="Документ не найден"
          description="Возможно, он был удалён или ссылка неверна. Откройте список своих документов в личном кабинете."
          action={
            <Link to="/account" className="btn btn-primary">
              В личный кабинет
            </Link>
          }
        />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="container page">
        <Link to="/account" className="back-link">
          <ArrowLeft size={16} /> В личный кабинет
        </Link>
        <div style={{ marginTop: 24 }}>
          <ErrorState message={loadError} onRetry={() => setReloadTick((t) => t + 1)} />
        </div>
      </div>
    );
  }

  const saveLabel =
    saveState === 'saving'
      ? 'Сохраняем…'
      : saveState === 'dirty'
        ? 'Есть несохранённые изменения'
        : saveState === 'error'
          ? 'Ошибка сохранения'
          : savedAt
            ? `Сохранено в ${formatTime(savedAt.toISOString())}`
            : 'Сохранено';

  return (
    <div className="container page editor-page">
      <div className="editor-topbar">
        <Link to="/account" className="back-link">
          <ArrowLeft size={16} /> Мои документы
        </Link>
        <div className="editor-topbar-right">
          <span className={`save-indicator save-${saveState}`} role="status" aria-live="polite">
            {saveState === 'saving' ? (
              <LoaderCircle size={15} className="spin" />
            ) : saveState === 'error' ? (
              <AlertTriangle size={15} />
            ) : saveState === 'dirty' ? (
              <PencilLine size={15} />
            ) : (
              <CheckCircle2 size={15} />
            )}
            {saveLabel}
          </span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleManualSave} disabled={saveState === 'saving'}>
            <Save size={15} /> Сохранить
          </button>
        </div>
      </div>

      {saveState === 'error' && saveError && (
        <div className="form-error" role="alert" style={{ marginBottom: 16 }}>
          {saveError}. Проверьте подключение к сети и нажмите «Сохранить».
        </div>
      )}

      <div className="editor-head">
        <div className="editor-title-wrap">
          <input
            type="text"
            className="editor-title-input"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder="Название документа"
            aria-label="Название документа"
            maxLength={300}
          />
          <div className="editor-meta">
            {templateTitle ? (
              <span className="badge badge-soft">
                <Wand2 size={12} /> Шаблон: {templateTitle}
                {templateCategory ? ` · ${templateCategory}` : ''}
              </span>
            ) : (
              <span className="badge badge-soft">
                <FileText size={12} /> Собственный документ
              </span>
            )}
            {sourceLabel && <span className="badge badge-ghost">{sourceLabel}</span>}
            <span className="editor-counter">{countLabel(content.length, 'символ', 'символа', 'символов')}</span>
          </div>
        </div>
        <div className="editor-head-actions">
          <div className="segmented" role="group" aria-label="Статус документа">
            <button
              type="button"
              className={`segmented-btn ${status === 'DRAFT' ? 'is-active' : ''}`}
              onClick={() => setStatus('DRAFT')}
            >
              Черновик
            </button>
            <button
              type="button"
              className={`segmented-btn ${status === 'READY' ? 'is-active is-ready' : ''}`}
              onClick={() => setStatus('READY')}
            >
              <Check size={14} /> Готовый
            </button>
          </div>
          <button
            type="button"
            className={`icon-btn icon-btn-box ${favorite ? 'is-favorite' : ''}`}
            onClick={() => setFavorite((v) => !v)}
            aria-label={favorite ? 'Убрать из избранного' : 'В избранное'}
            title={favorite ? 'Убрать из избранного' : 'В избранное'}
          >
            <Heart size={18} fill={favorite ? 'currentColor' : 'none'} />
          </button>
          <div className="editor-export-group">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => handleExport('pdf')}
              disabled={!!exporting || rebuilding}
            >
              {exporting === 'pdf' ? <LoaderCircle size={15} className="spin" /> : <Download size={15} />}
              PDF
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => handleExport('docx')}
              disabled={!!exporting || rebuilding}
            >
              {exporting === 'docx' ? <LoaderCircle size={15} className="spin" /> : <Download size={15} />}
              DOCX
            </button>
            <button
              type="button"
              className="icon-btn icon-btn-box icon-btn-danger"
              onClick={() => setDeleteOpen(true)}
              aria-label="Удалить документ"
              title="Удалить документ"
            >
              <Trash2 size={17} />
            </button>
          </div>
        </div>
      </div>

      <div className={`editor-layout ${hasTemplate ? '' : 'editor-layout-single'}`}>
        {hasTemplate && (
          <aside className={`editor-fields ${fieldsOpen ? 'is-open' : ''}`} aria-label="Поля шаблона">
            <button
              type="button"
              className="editor-fields-head"
              onClick={() => setFieldsOpen((v) => !v)}
              aria-expanded={fieldsOpen}
            >
              <span className="editor-fields-title">
                <ClipboardList size={18} />
                <span>
                  <strong>Анкета документа</strong>
                  <em>
                    Заполнено {filledCount} из {templateFields.length}
                    {requiredMissing > 0 ? ` · не хватает ${requiredMissing}` : ''}
                  </em>
                </span>
              </span>
              <ChevronDown size={18} className={fieldsOpen ? 'rot-180' : ''} />
            </button>

            {fieldsOpen && (
              <div className="editor-fields-body">
                <div className="fields-progress" aria-hidden="true">
                  <span style={{ width: `${templateFields.length ? Math.round((filledCount / templateFields.length) * 100) : 0}%` }} />
                </div>

                {rebuilding && (
                  <div className="fields-rebuilding">
                    <LoaderCircle size={15} className="spin" /> Пересобираем текст по шаблону…
                  </div>
                )}
                {rebuildError && !rebuilding && (
                  <div className="form-error">
                    {rebuildError}
                    <button type="button" className="link-btn" onClick={handleRebuildClick}>
                      Повторить
                    </button>
                  </div>
                )}

                <div className="editor-fields-list">
                  {templateFields.map((f, idx) => {
                    const value = fields[f.key] ?? '';
                    const missing = f.required && !value.trim();
                    const inputId = `field-${f.key}`;
                    return (
                      <div key={f.key} className={`form-field field-item ${missing ? 'is-missing' : ''}`}>
                        <label htmlFor={inputId}>
                          <span className="field-num">{idx + 1}</span>
                          {f.label}
                          {f.required ? <em className="req-mark"> *</em> : <em className="opt-mark"> необязательно</em>}
                        </label>
                        {f.type === 'textarea' ? (
                          <textarea
                            id={inputId}
                            rows={3}
                            value={value}
                            placeholder={f.placeholder || ''}
                            onChange={(e) => onFieldChange(f.key, e.target.value)}
                          />
                        ) : f.type === 'select' ? (
                          <select id={inputId} value={value} onChange={(e) => onFieldChange(f.key, e.target.value)}>
                            <option value="">— выберите вариант —</option>
                            {(f.options || []).map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : f.type === 'date' ? (
                          <input
                            id={inputId}
                            type="date"
                            value={value}
                            onChange={(e) => onFieldChange(f.key, e.target.value)}
                          />
                        ) : f.type === 'number' ? (
                          <input
                            id={inputId}
                            type="number"
                            inputMode="decimal"
                            value={value}
                            placeholder={f.placeholder || ''}
                            onChange={(e) => onFieldChange(f.key, e.target.value)}
                          />
                        ) : (
                          <input
                            id={inputId}
                            type="text"
                            value={value}
                            placeholder={f.placeholder || ''}
                            onChange={(e) => onFieldChange(f.key, e.target.value)}
                          />
                        )}
                        {f.hint && <em className="field-hint">{f.hint}</em>}
                      </div>
                    );
                  })}
                </div>

                <div className="editor-fields-foot">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm btn-block"
                    onClick={handleRebuildClick}
                    disabled={rebuilding}
                  >
                    <RefreshCw size={15} className={rebuilding ? 'spin' : ''} />
                    {manualEdited ? 'Пересобрать из шаблона' : 'Обновить текст по анкете'}
                  </button>
                  {lastBuiltAt && (
                    <span className="fields-built-at">
                      <CheckCircle2 size={13} /> текст обновлён в {formatTime(lastBuiltAt.toISOString())}
                    </span>
                  )}
                </div>
              </div>
            )}
          </aside>
        )}

        <section className="editor-content-col">
          {manualEdited && hasTemplate && (
            <Notice tone="warn">
              <strong>Текст документа изменён вручную.</strong> Значения анкеты сохраняются отдельно и не меняют текст.
              Чтобы заново собрать документ по шаблону с текущими полями, нажмите{' '}
              <button type="button" className="link-btn link-btn-inline" onClick={handleRebuildClick} disabled={rebuilding}>
                «Пересобрать из шаблона»
              </button>
              . Ручные правки в тексте при этом будут заменены.
            </Notice>
          )}

          {!hasTemplate && sourceLabel && (
            <Notice tone="info">
              <strong>Копия официального акта.</strong> Текст скопирован из документа «{sourceLabel}». Вы можете
              редактировать его, сохранить в личном кабинете и скачать в PDF или DOCX.
            </Notice>
          )}

          <div className="editor-content-head">
            <div className="editor-view-toggle segmented" role="group" aria-label="Режим отображения">
              <button
                type="button"
                className={`segmented-btn ${viewMode === 'edit' ? 'is-active' : ''}`}
                onClick={() => setViewMode('edit')}
              >
                <PencilLine size={14} /> Редактор
              </button>
              <button
                type="button"
                className={`segmented-btn ${viewMode === 'preview' ? 'is-active' : ''}`}
                onClick={() => setViewMode('preview')}
              >
                <Eye size={14} /> Предпросмотр
              </button>
            </div>
            <span className="editor-hint">
              <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>S</kbd> — сохранить сейчас
            </span>
          </div>

          {viewMode === 'edit' ? (
            <div className="editor-textarea-wrap">
              <textarea
                className="editor-textarea"
                value={content}
                onChange={(e) => onContentChange(e.target.value)}
                placeholder={
                  hasTemplate
                    ? 'Текст документа появится здесь после заполнения анкеты. Можно писать и вручную.'
                    : 'Начните вводить текст документа…'
                }
                spellCheck
                aria-label="Текст документа"
              />
            </div>
          ) : (
            <div className="doc-paper editor-paper">
              {content.trim() ? (
                <pre>{content}</pre>
              ) : (
                <p className="editor-paper-empty">Документ пока пуст — заполните анкету или перейдите в режим редактирования.</p>
              )}
            </div>
          )}

          <div className="editor-foot">
            <span>
              {countLabel(content.length, 'символ', 'символа', 'символов')} ·{' '}
              {countLabel(content.trim() ? content.trim().split(/\s+/).filter(Boolean).length : 0, 'слово', 'слова', 'слов')}
            </span>
            <span>Автосохранение через 1 секунду после последнего изменения</span>
          </div>
        </section>
      </div>

      {confirmRebuild && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => !rebuilding && setConfirmRebuild(false)}>
          <div
            className="modal-card"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="rebuild-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="modal-icon modal-icon-warn">
              <RefreshCw size={22} />
            </div>
            <h3 id="rebuild-title">Пересобрать документ из шаблона?</h3>
            <p>
              Текст документа будет заменён новым текстом, собранным по текущим значениям анкеты. Все ручные правки в
              тексте будут потеряны.
            </p>
            <div className="btn-row modal-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setConfirmRebuild(false)} disabled={rebuilding}>
                Отмена
              </button>
              <button type="button" className="btn btn-primary" onClick={confirmRebuildNow} disabled={rebuilding}>
                {rebuilding ? <LoaderCircle size={16} className="spin" /> : <RefreshCw size={16} />}
                Пересобрать
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => !deleting && setDeleteOpen(false)}>
          <div
            className="modal-card"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-doc-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="modal-icon">
              <Trash2 size={22} />
            </div>
            <h3 id="delete-doc-title">Удалить документ?</h3>
            <p>Документ «{title || 'Без названия'}» будет удалён без возможности восстановления.</p>
            <div className="btn-row modal-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setDeleteOpen(false)} disabled={deleting}>
                Отмена
              </button>
              <button type="button" className="btn btn-danger" onClick={handleDelete} disabled={deleting}>
                {deleting && <LoaderCircle size={16} className="spin" />}
                Удалить
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
