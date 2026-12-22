import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Landmark,
  LoaderCircle,
  RefreshCw,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import { api, ApiError } from '../api/client';
import type { DocumentDetail, DocumentTextResponse } from '../api/types';
import { ErrorState, Notice, Skeleton, usePageTitle } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { blockLabel, formatBytes, formatDate, countLabel } from '../lib/format';

export function DocumentPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { notify } = useToast();
  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState<DocumentTextResponse | null>(null);
  const [textLoading, setTextLoading] = useState(false);
  const [textError, setTextError] = useState<string | null>(null);
  const [copying, setCopying] = useState(false);

  usePageTitle(doc ? doc.docType + (doc.number ? ` № ${doc.number}` : '') : 'Документ');

  const loadDoc = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const d = await api.documents.get(id);
      setDoc(d);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить документ');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDoc();
  }, [loadDoc]);

  const loadText = useCallback(
    async (silent = false) => {
      setTextLoading(true);
      setTextError(null);
      try {
        const res = await api.documents.text(id);
        setText(res);
        if (!res.extracted && res.message) setTextError(res.message);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Не удалось получить текст документа';
        if (!silent) setTextError(msg);
      } finally {
        setTextLoading(false);
      }
    },
    [id],
  );

  useEffect(() => {
    if (doc?.hasFullText && !text) {
      loadText(true);
    }
  }, [doc, text, loadText]);

  const handleCopy = async () => {
    if (!user) {
      notify('Войдите, чтобы скопировать документ для редактирования', 'info');
      navigate(`/login?next=${encodeURIComponent(`/documents/${id}`)}`);
      return;
    }
    setCopying(true);
    try {
      const created = await api.documents.copy(id);
      notify('Документ скопирован в личный кабинет — можно редактировать', 'success');
      navigate(`/editor/${created.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        navigate(`/login?next=${encodeURIComponent(`/documents/${id}`)}`);
      } else {
        notify(err instanceof Error ? err.message : 'Не удалось скопировать документ', 'error');
      }
    } finally {
      setCopying(false);
    }
  };

  if (loading) {
    return (
      <div className="container page">
        <Skeleton style={{ width: 120, height: 18 }} />
        <div className="skeleton-card" style={{ marginTop: 22 }}>
          <Skeleton style={{ width: '32%', height: 22 }} />
          <Skeleton style={{ width: '92%', height: 30, marginTop: 18 }} />
          <Skeleton style={{ width: '70%', height: 30, marginTop: 10 }} />
          <Skeleton style={{ width: '100%', height: 16, marginTop: 24 }} />
          <Skeleton style={{ width: '86%', height: 16, marginTop: 8 }} />
          <Skeleton style={{ width: '60%', height: 16, marginTop: 8 }} />
        </div>
      </div>
    );
  }

  if (error || !doc) {
    return (
      <div className="container page">
        <Link to="/catalog" className="back-link">
          <ArrowLeft size={16} /> В каталог
        </Link>
        <div style={{ marginTop: 24 }}>
          <ErrorState message={error || 'Документ не найден'} onRetry={loadDoc} />
        </div>
      </div>
    );
  }

  const meta = [
    { label: 'Принявший орган', value: doc.authority || '—', icon: Landmark },
    { label: 'Номер документа', value: doc.number || '—', icon: FileText },
    { label: 'Дата документа', value: formatDate(doc.documentDate), icon: CalendarDays },
    { label: 'Дата опубликования', value: formatDate(doc.publishDate), icon: CalendarDays },
    { label: 'Раздел портала', value: blockLabel(doc.block), icon: BookOpen },
    { label: 'Страниц в оригинале', value: doc.pagesCount ? String(doc.pagesCount) : '—', icon: FileText },
    { label: 'Размер PDF', value: formatBytes(doc.pdfSize), icon: Download },
    {
      label: 'Регистрация в Минюсте России',
      value: doc.jdRegNumber ? `№ ${doc.jdRegNumber}${doc.jdRegDate ? ` от ${formatDate(doc.jdRegDate)}` : ''}` : '—',
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="container page document-page">
      <Link to="/catalog" className="back-link">
        <ArrowLeft size={16} /> В каталог
      </Link>

      <div className="doc-layout">
        <div className="doc-main">
          <div className="doc-headline">
            <div className="doc-badges">
              <span className="badge badge-olive">{doc.docType}</span>
              <span className="badge badge-ghost">{blockLabel(doc.block)}</span>
              <span className="badge badge-soft">
                <ShieldCheck size={12} /> {doc.sourceName}
              </span>
            </div>
            <h1>{doc.title}</h1>
            {doc.summary && <p className="doc-summary">{doc.summary}</p>}
            {doc.topics.length > 0 && (
              <div className="doc-topics">
                {doc.topics.map((t) => (
                  <Link key={t} to={`/catalog?topic=${encodeURIComponent(t)}`} className="chip chip-sm">
                    {t}
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="doc-actions">
            <a
              className="btn btn-primary"
              href={`${api.documents.pdfUrl(doc.id)}`}
              download={`document-${doc.eoNumber || doc.id}.pdf`}
            >
              <Download size={17} /> Скачать официальный PDF
            </a>
            <a
              className="btn btn-secondary"
              href={api.documents.pdfUrl(doc.id)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink size={16} /> Открыть PDF
            </a>
            <button type="button" className="btn btn-secondary" onClick={handleCopy} disabled={copying}>
              {copying ? <LoaderCircle size={16} className="spin" /> : <Copy size={16} />}
              Копировать для редактирования
            </button>
          </div>
          <p className="doc-actions-hint">
            Копия откроется в редакторе: можно дополнить текст, сохранить в личном кабинете и скачать в PDF или DOCX.
            {!user && ' Для копирования потребуется войти.'}
          </p>

          <section className="doc-meta-grid">
            {meta.map((m) => (
              <div key={m.label} className="meta-item">
                <span className="meta-icon">
                  <m.icon size={16} />
                </span>
                <div>
                  <span className="meta-label">{m.label}</span>
                  <span className="meta-value">{m.value}</span>
                </div>
              </div>
            ))}
          </section>

          <section className="doc-text-section">
            <div className="doc-text-head">
              <div>
                <h2>
                  <Scale size={20} /> Текст документа
                </h2>
                <p>
                  Полный текст извлекается из официального PDF-файла портала publication.pravo.gov.ru (сканированные
                  копии распознаются автоматически) и кэшируется для быстрого просмотра.
                </p>
              </div>
              <div className="doc-text-actions">
                {text?.extracted && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => loadText()} disabled={textLoading}>
                    {textLoading ? <LoaderCircle size={15} className="spin" /> : <RefreshCw size={15} />}
                    Обновить
                  </button>
                )}
              </div>
            </div>

            {!text && !textLoading && !textError && (
              <div className="text-cta">
                <div className="text-cta-icon">
                  <FileText size={26} />
                </div>
                <div>
                  <strong>Загрузить полный текст из официального PDF</strong>
                  <span>Обычно занимает несколько секунд, для сканированных копий — до полуминуты. Если распознать текст не удастся, мы сообщим об этом.</span>
                </div>
                <button type="button" className="btn btn-primary" onClick={() => loadText()}>
                  <Download size={16} /> Загрузить текст
                </button>
              </div>
            )}

            {textLoading && (
              <div className="text-loading">
                <LoaderCircle size={20} className="spin" />
                <span>Загружаем официальный PDF и извлекаем текст…</span>
              </div>
            )}

            {textError && !textLoading && (
              <Notice tone="warn">
                <strong>Текст недоступен для автоматического извлечения.</strong> {textError}{' '}
                <a href={api.documents.pdfUrl(doc.id)} target="_blank" rel="noopener noreferrer" className="link-inline">
                  Открыть официальный PDF
                </a>
              </Notice>
            )}

            {text?.extracted && text.text && !textLoading && (
              <>
                <div className="text-meta">
                  <span>{countLabel(text.characters, 'символ', 'символа', 'символов')}</span>
                  <span>·</span>
                  <span>источник: официальный PDF</span>
                </div>
                <div className="doc-paper">
                  <pre>{text.text}</pre>
                </div>
              </>
            )}
          </section>
        </div>

        <aside className="doc-aside">
          <div className="aside-card">
            <h3>Официальный источник</h3>
            <p>
              Документ опубликован на государственном портале «Официальное опубликование правовых актов». Мы не изменяем
              текст и метаданные акта.
            </p>
            {doc.eoNumber && (
              <div className="kv">
                <span>Номер опубликования</span>
                <strong>{doc.eoNumber}</strong>
              </div>
            )}
            {doc.sourceUrl && (
              <a href={doc.sourceUrl} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm btn-block">
                <ExternalLink size={15} /> Страница на портале
              </a>
            )}
            {doc.officialPdfUrl && (
              <a href={doc.officialPdfUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm btn-block">
                <FileText size={15} /> Оригинал PDF на портале
              </a>
            )}
          </div>

          <div className="aside-card aside-card-soft">
            <h3>Нужно составить свой документ?</h3>
            <p>
              В каталоге шаблонов — договоры, заявления, приказы, доверенности, претензии и иски с подсказками и
              автосохранением.
            </p>
            <Link to="/templates" className="btn btn-primary btn-sm btn-block">
              Открыть шаблоны
            </Link>
            <Link to="/lawyer" className="btn btn-ghost btn-sm btn-block">
              Спросить юриста
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
