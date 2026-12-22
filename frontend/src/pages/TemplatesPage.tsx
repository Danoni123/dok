import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FileText, RefreshCw, Search, ShieldCheck, Sparkles, X } from 'lucide-react';
import { api } from '../api/client';
import type { FacetItem, TemplateCard as TemplateCardType } from '../api/types';
import { TemplateCard } from '../components/cards';
import { Reveal } from '../components/Reveal';
import { EmptyState, ErrorState, Skeleton, usePageTitle } from '../components/ui';
import { countLabel } from '../lib/format';

export function TemplatesPage() {
  usePageTitle('Шаблоны документов');
  const [searchParams, setSearchParams] = useSearchParams();
  const categoryParam = searchParams.get('category') || '';
  const [templates, setTemplates] = useState<TemplateCardType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api.templates
      .list()
      .then((res) => {
        if (!cancelled) setTemplates(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Не удалось загрузить шаблоны');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const categories = useMemo<FacetItem[]>(() => {
    const map = new Map<string, number>();
    for (const t of templates) {
      map.set(t.category, (map.get(t.category) || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([value, count]) => ({ value, label: value, count }))
      .sort((a, b) => a.label.localeCompare(b.label, 'ru'));
  }, [templates]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return templates.filter((t) => {
      if (categoryParam && t.category !== categoryParam) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.legalBasis.toLowerCase().includes(q)
      );
    });
  }, [templates, categoryParam, query]);

  const setCategory = (value: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set('category', value);
    else next.delete('category');
    setSearchParams(next);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setQuery(input);
  };

  const remoteCount = templates.filter((t) => t.remoteSynced).length;

  return (
    <div className="container page templates-page">
      <div className="page-head">
        <div>
          <span className="section-kicker">Конструктор документов</span>
          <h1>Шаблоны документов</h1>
          <p className="page-lead">
            Готовые формы договоров, заявлений, приказов, доверенностей и исков. Заполните анкету — текст соберётся
            автоматически, а результат можно отредактировать вручную и скачать в PDF или DOCX.
          </p>
        </div>
      </div>

      <Reveal>
        <div className="templates-info-strip">
          <div>
            <Sparkles size={18} />
            <span>
              <strong>{templates.length || '—'}</strong> шаблонов с подсказками по заполнению
            </span>
          </div>
          <div>
            <RefreshCw size={18} />
            <span>
              <strong>{remoteCount}</strong> синхронизируются с открытым репозиторием (CC0)
            </span>
          </div>
          <div>
            <ShieldCheck size={18} />
            <span>Составлены по действующим нормам ГК, ТК, НК, ГПК и УПК РФ</span>
          </div>
        </div>
      </Reveal>

      <div className="templates-toolbar">
        <form className="search-field search-field-inline" onSubmit={submit} role="search">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (e.target.value === '') setQuery('');
            }}
            placeholder="Поиск шаблона: договор, заявление, приказ…"
            aria-label="Поиск по шаблонам"
          />
          {input && (
            <button
              type="button"
              className="search-clear"
              aria-label="Очистить поиск"
              onClick={() => {
                setInput('');
                setQuery('');
              }}
            >
              <X size={16} />
            </button>
          )}
        </form>
        <div className="chip-row" role="tablist" aria-label="Категории шаблонов">
          <button
            type="button"
            className={`chip chip-btn ${categoryParam === '' ? 'is-active' : ''}`}
            onClick={() => setCategory(null)}
          >
            Все <em>{templates.length}</em>
          </button>
          {categories.map((c) => (
            <button
              key={c.value}
              type="button"
              className={`chip chip-btn ${categoryParam === c.value ? 'is-active' : ''}`}
              onClick={() => setCategory(categoryParam === c.value ? null : c.value)}
            >
              {c.label} <em>{c.count}</em>
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="templates-grid">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="skeleton-card">
              <Skeleton style={{ width: '32%', height: 22 }} />
              <Skeleton style={{ width: '82%', height: 24, marginTop: 16 }} />
              <Skeleton style={{ width: '100%', height: 16, marginTop: 18 }} />
              <Skeleton style={{ width: '90%', height: 16, marginTop: 8 }} />
              <Skeleton style={{ width: '55%', height: 16, marginTop: 8 }} />
              <Skeleton style={{ width: '100%', height: 36, marginTop: 22 }} />
            </div>
          ))}
        </div>
      )}

      {!loading && error && <ErrorState message={error} onRetry={() => setReloadTick((t) => t + 1)} />}

      {!loading && !error && filtered.length === 0 && (
        <EmptyState
          icon={<FileText size={26} />}
          title="Шаблоны не найдены"
          description="Попробуйте изменить запрос или выбрать другую категорию."
          action={
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setInput('');
                setQuery('');
                setCategory(null);
              }}
            >
              Показать все шаблоны
            </button>
          }
        />
      )}

      {!loading && !error && filtered.length > 0 && (
        <>
          <p className="results-caption">Найдено: {countLabel(filtered.length, 'шаблон', 'шаблона', 'шаблонов')}</p>
          <div className="templates-grid">
            {filtered.map((t, i) => (
              <Reveal key={t.slug} delay={Math.min(i * 50, 300)}>
                <TemplateCard template={t} />
              </Reveal>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
