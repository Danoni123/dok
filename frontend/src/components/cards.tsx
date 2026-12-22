import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarDays, FileCheck2, FileText, Landmark, Layers, RefreshCw } from 'lucide-react';
import type { DocumentCard as DocCardType, TemplateCard as TemplateCardType } from '../api/types';
import { blockLabel, countLabel, formatDate } from '../lib/format';

export function DocumentCard({ doc }: { doc: DocCardType }) {
  return (
    <article className="doc-card">
      <div className="doc-card-top">
        <span className="badge badge-olive">{doc.docType}</span>
        <span className="badge badge-ghost">{blockLabel(doc.block)}</span>
        {doc.hasFullText && (
          <span className="badge badge-green" title="Полный текст уже загружен из официального PDF">
            <FileCheck2 size={12} /> полный текст
          </span>
        )}
      </div>
      <h3 className="doc-card-title">
        <Link to={`/documents/${doc.id}`}>{doc.title}</Link>
      </h3>
      {doc.summary && <p className="doc-card-summary">{doc.summary}</p>}
      <div className="doc-card-meta">
        {doc.number && (
          <span>
            <Layers size={14} /> № {doc.number}
          </span>
        )}
        <span>
          <Landmark size={14} /> {doc.authority || 'Официальный опубликователь'}
        </span>
        <span>
          <CalendarDays size={14} /> {formatDate(doc.documentDate || doc.publishDate)}
        </span>
        {doc.pagesCount ? <span>{countLabel(doc.pagesCount, 'страница', 'страницы', 'страниц')}</span> : null}
      </div>
      {doc.topics.length > 0 && (
        <div className="doc-card-topics">
          {doc.topics.slice(0, 3).map((t) => (
            <Link key={t} to={`/catalog?topic=${encodeURIComponent(t)}`} className="chip chip-sm">
              {t}
            </Link>
          ))}
        </div>
      )}
      <Link to={`/documents/${doc.id}`} className="doc-card-link" aria-label={`Открыть документ: ${doc.title}`}>
        Открыть документ <ArrowUpRight size={16} />
      </Link>
    </article>
  );
}

export function TemplateCard({ template }: { template: TemplateCardType }) {
  return (
    <article className="template-card">
      <div className="template-card-top">
        <span className="badge badge-soft">{template.category}</span>
        {template.remoteSynced && (
          <span className="badge badge-green" title="Содержимое автоматически синхронизируется с открытым репозиторием (CC0)">
            <RefreshCw size={12} /> CC0 · автообновление
          </span>
        )}
      </div>
      <h3 className="template-card-title">
        <Link to={`/templates/${template.slug}`}>{template.title}</Link>
      </h3>
      <p className="template-card-desc">{template.description}</p>
      <p className="template-card-basis">{template.legalBasis}</p>
      <div className="template-card-foot">
        <div className="template-card-info">
          <span>
            <FileText size={14} /> {countLabel(template.fieldCount, 'поле', 'поля', 'полей')}
          </span>
          <span>Использован {template.useCount} раз</span>
        </div>
        <Link to={`/templates/${template.slug}`} className="btn btn-secondary btn-sm">
          Открыть
        </Link>
      </div>
    </article>
  );
}
