import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ClipboardList,
  ExternalLink,
  FileText,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { api, ApiError } from '../api/client';
import type { TemplateDetail } from '../api/types';
import { Reveal } from '../components/Reveal';
import { ErrorState, Notice, Skeleton, usePageTitle } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { countLabel } from '../lib/format';

/** Подсвечивает плейсхолдеры {{KEY}} в предпросмотре текста шаблона. */
function PreviewText({ content }: { content: string }) {
  const nodes = useMemo(() => {
    const parts: { text: string; placeholder: boolean }[] = [];
    const re = /\{\{[A-ZА-ЯЁ0-9_]+\}\}/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(content)) !== null) {
      if (m.index > last) parts.push({ text: content.slice(last, m.index), placeholder: false });
      parts.push({ text: m[0], placeholder: true });
      last = m.index + m[0].length;
    }
    if (last < content.length) parts.push({ text: content.slice(last), placeholder: false });
    return parts;
  }, [content]);

  return (
    <pre className="template-preview">
      {nodes.map((n, i) =>
        n.placeholder ? (
          <mark key={i} className="placeholder-mark">
            {n.text}
          </mark>
        ) : (
          <span key={i}>{n.text}</span>
        ),
      )}
    </pre>
  );
}

export function TemplateDetailPage() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { notify } = useToast();
  const [template, setTemplate] = useState<TemplateDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  usePageTitle(template?.title || 'Шаблон документа');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.templates.get(slug);
      setTemplate(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить шаблон');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    load();
  }, [load, reloadTick]);

  const start = async () => {
    if (!user) {
      navigate(`/login?next=${encodeURIComponent(`/templates/${slug}`)}`);
      return;
    }
    setStarting(true);
    try {
      const created = await api.templates.use(slug);
      notify('Шаблон добавлен в личный кабинет', 'success');
      navigate(`/editor/${created.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        navigate(`/login?next=${encodeURIComponent(`/templates/${slug}`)}`);
      } else {
        notify(err instanceof Error ? err.message : 'Не удалось создать документ', 'error');
      }
    } finally {
      setStarting(false);
    }
  };

  if (loading) {
    return (
      <div className="container page">
        <Skeleton style={{ width: 140, height: 18 }} />
        <div className="skeleton-card" style={{ marginTop: 22 }}>
          <Skeleton style={{ width: '24%', height: 22 }} />
          <Skeleton style={{ width: '78%', height: 34, marginTop: 18 }} />
          <Skeleton style={{ width: '100%', height: 18, marginTop: 20 }} />
          <Skeleton style={{ width: '88%', height: 18, marginTop: 10 }} />
          <Skeleton style={{ width: '60%', height: 18, marginTop: 10 }} />
        </div>
      </div>
    );
  }

  if (error || !template) {
    return (
      <div className="container page">
        <Link to="/templates" className="back-link">
          <ArrowLeft size={16} /> Все шаблоны
        </Link>
        <div style={{ marginTop: 24 }}>
          <ErrorState message={error || 'Шаблон не найден'} onRetry={() => setReloadTick((t) => t + 1)} />
        </div>
      </div>
    );
  }

  const fieldGroups = template.fields.reduce<Record<string, number>>((acc, f) => {
    const g = f.type === 'date' ? 'Даты' : f.type === 'number' ? 'Суммы и числа' : f.type === 'select' ? 'Выбор варианта' : f.type === 'textarea' ? 'Описания' : 'Текстовые поля';
    acc[g] = (acc[g] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="container page template-detail-page">
      <Link to="/templates" className="back-link">
        <ArrowLeft size={16} /> Все шаблоны
      </Link>

      <div className="template-detail-layout">
        <div className="template-detail-main">
          <div className="doc-headline">
            <div className="doc-badges">
              <span className="badge badge-soft">{template.category}</span>
              {template.remoteSynced && (
                <span className="badge badge-green">
                  <RefreshCw size={12} /> CC0 · автообновление
                </span>
              )}
              <span className="badge badge-ghost">Использован {template.useCount} раз</span>
            </div>
            <h1>{template.title}</h1>
            <p className="doc-summary">{template.description}</p>
          </div>

          <div className="template-basis-card">
            <span className="meta-label">
              <ShieldCheck size={14} /> Правовое основание
            </span>
            <p>{template.legalBasis}</p>
            {template.sourceName && (
              <div className="template-source-line">
                <span>
                  Источник: <strong>{template.sourceName}</strong>
                  {template.license ? ` · лицензия ${template.license}` : ''}
                </span>
                {template.sourceUrl && (
                  <a href={template.sourceUrl} target="_blank" rel="noopener noreferrer" className="link-inline">
                    Открыть источник <ExternalLink size={13} />
                  </a>
                )}
              </div>
            )}
          </div>

          <Reveal>
            <section className="template-fields-block">
              <div className="section-head-sm">
                <h2>
                  <ClipboardList size={20} /> Что нужно заполнить
                </h2>
                <p>
                  {countLabel(template.fields.length, 'поле', 'поля', 'полей')} — после заполнения текст документа
                  соберётся автоматически. В редакторе можно дополнить и поправить любые формулировки.
                </p>
              </div>
              <div className="field-type-summary">
                {Object.entries(fieldGroups).map(([group, count]) => (
                  <span key={group} className="badge badge-ghost">
                    {group}: {count}
                  </span>
                ))}
              </div>
              <ol className="template-field-list">
                {template.fields.map((f, i) => (
                  <li key={f.key}>
                    <span className="field-index">{i + 1}</span>
                    <div>
                      <strong>
                        {f.label}
                        {f.required ? <em className="req-mark"> *</em> : <em className="opt-mark"> — необязательно</em>}
                      </strong>
                      {f.hint && <span>{f.hint}</span>}
                      {f.placeholder && !f.hint && <span>Например: {f.placeholder}</span>}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </Reveal>

          <Reveal delay={80}>
            <section className="template-preview-block">
              <div className="section-head-sm">
                <h2>
                  <FileText size={20} /> Предпросмотр шаблона
                </h2>
                <p>
                  Розовым выделены поля, которые подставляются из анкеты. Ниже — исходный текст шаблона до заполнения.
                </p>
              </div>
              <PreviewText content={template.rawContent} />
            </section>
          </Reveal>
        </div>

        <aside className="template-detail-aside">
          <div className="aside-card sticky-card">
            <h3>Создать документ по шаблону</h3>
            <p>
              Документ появится в личном кабинете. Заполните поля, при необходимости отредактируйте текст — изменения
              сохраняются автоматически.
            </p>
            <button type="button" className="btn btn-primary btn-block" onClick={start} disabled={starting}>
              {starting ? <LoaderCircle size={17} className="spin" /> : <Sparkles size={17} />}
              {user ? 'Использовать шаблон' : 'Войти и использовать'}
              {!starting && <ArrowRight size={16} />}
            </button>
            <div className="aside-list">
              <span>
                <ShieldCheck size={15} /> Автосохранение изменений
              </span>
              <span>
                <FileText size={15} /> Экспорт в PDF и DOCX
              </span>
              <span>
                <ClipboardList size={15} /> Подсказки по каждому полю
              </span>
            </div>
            {!user && (
              <Notice tone="info">
                Чтобы сохранять документы, нужен аккаунт.{' '}
                <Link to={`/register?next=${encodeURIComponent(`/templates/${slug}`)}`} className="link-inline">
                  Зарегистрироваться
                </Link>
              </Notice>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
