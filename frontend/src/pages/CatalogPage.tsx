import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CalendarRange,
  ChevronDown,
  Filter,
  Globe2,
  Info,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import type { DocumentSearchResponse, FacetItem } from '../api/types';
import { DocumentCard } from '../components/cards';
import { EmptyState, ErrorState, Pagination, Skeleton, usePageTitle } from '../components/ui';
import { countLabel } from '../lib/format';

const SORT_OPTIONS = [
  { value: 'newest', label: 'Сначала новые' },
  { value: 'oldest', label: 'Сначала старые' },
  { value: 'title', label: 'По алфавиту' },
];

const PAGE_SIZE = 10;

export function CatalogPage() {
  usePageTitle('Каталог правовых актов');
  const [searchParams, setSearchParams] = useSearchParams();
  const queryString = searchParams.toString();

  const qParam = searchParams.get('q') || '';
  const typeParam = searchParams.get('type') || '';
  const blockParam = searchParams.get('block') || '';
  const topicParam = searchParams.get('topic') || '';
  const authorityParam = searchParams.get('authority') || '';
  const dateFromParam = searchParams.get('dateFrom') || '';
  const dateToParam = searchParams.get('dateTo') || '';
  const sortParam = searchParams.get('sort') || 'newest';
  const pageParam = Math.max(0, Number(searchParams.get('page') || '0') || 0);
  const liveParam = searchParams.get('live') === '1';

  const [input, setInput] = useState(qParam);
  const [liveMode, setLiveMode] = useState(false);
  const [data, setData] = useState<DocumentSearchResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [allAuthorities, setAllAuthorities] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const resultsRef = useRef<HTMLDivElement>(null);
  const lastLiveApplied = useRef('');

  useEffect(() => {
    setInput(qParam);
  }, [qParam]);

  const updateParams = (patch: Record<string, string | null>, resetPage = true) => {
    const next = new URLSearchParams(queryString);
    for (const [key, value] of Object.entries(patch)) {
      if (value === null || value === '') next.delete(key);
      else next.set(key, value);
    }
    if (resetPage) next.delete('page');
    setSearchParams(next);
  };

  const clearAll = () => {
    setInput('');
    setLiveMode(false);
    setSearchParams(new URLSearchParams());
  };

  useEffect(() => {
    let cancelled = false;
    const sp = new URLSearchParams(queryString);
    const q = sp.get('q') || undefined;
    const liveRequested = sp.get('live') === '1' && pageParam === 0 && !!q && q.length >= 3;

    // Повторно не запускаем live-поиск при возврате на первую страницу того же запроса
    const liveKey = liveRequested ? `${q}|${queryString}` : '';
    const allowLive = liveRequested && lastLiveApplied.current !== liveKey;

    setLoading(true);
    setError(null);
    (async () => {
      try {
        const res = await api.documents.search({
          q,
          type: sp.get('type') || undefined,
          block: sp.get('block') || undefined,
          topic: sp.get('topic') || undefined,
          authority: sp.get('authority') || undefined,
          dateFrom: sp.get('dateFrom') || undefined,
          dateTo: sp.get('dateTo') || undefined,
          sort: sp.get('sort') || 'newest',
          page: pageParam,
          size: PAGE_SIZE,
          live: allowLive,
        });
        if (cancelled) return;
        if (allowLive) {
          lastLiveApplied.current = liveKey;
        }
        setData(res);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Не удалось выполнить поиск');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryString, reloadTick]);

  const applySearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = input.trim();
    lastLiveApplied.current = '';
    const next = new URLSearchParams(queryString);
    if (q) next.set('q', q);
    else next.delete('q');
    if (liveMode && q.length >= 3) next.set('live', '1');
    else next.delete('live');
    next.delete('page');
    const nextString = next.toString();
    setSearchParams(next);
    if (nextString === queryString) {
      setReloadTick((t) => t + 1);
    }
    window.setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };

  const toggleLiveMode = (checked: boolean) => {
    setLiveMode(checked);
    if (!checked) {
      updateParams({ live: null }, false);
    } else if (qParam.length >= 3) {
      updateParams({ live: '1' });
      window.setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    }
  };

  const activeFilters = useMemo(() => {
    const items: { key: string; label: string; value: string; clear: Record<string, string | null> }[] = [];
    if (qParam) items.push({ key: 'q', label: `Поиск: «${qParam}»`, value: qParam, clear: { q: null, live: null } });
    if (typeParam) items.push({ key: 'type', label: `Тип: ${typeParam}`, value: typeParam, clear: { type: null } });
    if (blockParam) {
      const label = data?.facets.blocks.find((b) => b.value === blockParam)?.label || blockParam;
      items.push({ key: 'block', label: `Раздел: ${label}`, value: blockParam, clear: { block: null } });
    }
    if (topicParam) items.push({ key: 'topic', label: `Тема: ${topicParam}`, value: topicParam, clear: { topic: null } });
    if (authorityParam) items.push({ key: 'authority', label: `Орган: ${authorityParam}`, value: authorityParam, clear: { authority: null } });
    if (dateFromParam) items.push({ key: 'dateFrom', label: `с ${dateFromParam.split('-').reverse().join('.')}`, value: dateFromParam, clear: { dateFrom: null } });
    if (dateToParam) items.push({ key: 'dateTo', label: `по ${dateToParam.split('-').reverse().join('.')}`, value: dateToParam, clear: { dateTo: null } });
    return items;
  }, [qParam, typeParam, blockParam, topicParam, authorityParam, dateFromParam, dateToParam, data]);

  const facets = data?.facets;
  const filterCount = activeFilters.filter((f) => f.key !== 'q').length;

  const renderFacetList = (
    title: string,
    items: FacetItem[],
    selected: string,
    onSelect: (value: string | null) => void,
    allLabel: string,
    collapsible = false,
  ) => {
    if (!items || items.length === 0) return null;
    const visible = collapsible && !allAuthorities ? items.slice(0, 8) : items;
    return (
      <div className="filter-group">
        <h4>{title}</h4>
        <div className="filter-options">
          <button
            type="button"
            className={`filter-option ${selected === '' ? 'is-active' : ''}`}
            onClick={() => onSelect(null)}
          >
            <span>{allLabel}</span>
          </button>
          {visible.map((item) => (
            <button
              key={item.value}
              type="button"
              className={`filter-option ${selected === item.value ? 'is-active' : ''}`}
              onClick={() => onSelect(selected === item.value ? null : item.value)}
              title={item.label}
            >
              <span>{item.label}</span>
              <em>{item.count}</em>
            </button>
          ))}
        </div>
        {collapsible && items.length > 8 && (
          <button type="button" className="filter-more" onClick={() => setAllAuthorities((v) => !v)}>
            {allAuthorities ? 'Свернуть список' : `Показать все (${items.length})`}
            <ChevronDown size={14} className={allAuthorities ? 'rot-180' : ''} />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="container page catalog-page">
      <div className="page-head">
        <div>
          <span className="section-kicker">Официальные акты</span>
          <h1>Каталог правовых актов</h1>
          <p className="page-lead">
            Действующие законы, указы, постановления, приказы и судебные решения с официального портала
            publication.pravo.gov.ru. Каталог обновляется автоматически.
          </p>
        </div>
      </div>

      <form className="catalog-search" onSubmit={applySearch} role="search">
        <div className="search-field">
          <Search size={19} aria-hidden="true" />
          <input
            type="search"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Поиск по названию, номеру, органу или тексту документа…"
            aria-label="Поисковый запрос"
          />
          {input && (
            <button
              type="button"
              className="search-clear"
              aria-label="Очистить запрос"
              onClick={() => {
                setInput('');
                if (qParam || liveParam) updateParams({ q: null, live: null });
              }}
            >
              <X size={16} />
            </button>
          )}
        </div>
        <button type="submit" className="btn btn-primary">
          Найти
        </button>
        <label className={`live-toggle ${liveMode ? 'is-on' : ''}`} title="Найти документ на официальном портале и добавить его в каталог">
          <input type="checkbox" checked={liveMode} onChange={(e) => toggleLiveMode(e.target.checked)} />
          <span className="live-toggle-track">
            <Globe2 size={14} />
          </span>
          <span className="live-toggle-text">
            <strong>Искать на официальном портале</strong>
            <small>для запросов от 3 символов</small>
          </span>
        </label>
      </form>

      <div className="catalog-toolbar-mobile">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setFiltersOpen((v) => !v)}
          aria-expanded={filtersOpen}
        >
          <SlidersHorizontal size={16} /> Фильтры{filterCount > 0 ? ` · ${filterCount}` : ''}
        </button>
        <select
          className="select select-sm"
          value={sortParam}
          onChange={(e) => updateParams({ sort: e.target.value === 'newest' ? null : e.target.value })}
          aria-label="Сортировка"
        >
          {SORT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      <div className="catalog-layout">
        <aside className={`catalog-sidebar ${filtersOpen ? 'is-open' : ''}`} aria-label="Фильтры каталога">
          <div className="sidebar-head">
            <span>
              <Filter size={15} /> Фильтры
            </span>
            {(filterCount > 0 || qParam) && (
              <button type="button" className="link-btn" onClick={clearAll}>
                <RotateCcw size={13} /> Сбросить
              </button>
            )}
          </div>

          {renderFacetList('Тип документа', facets?.types || [], typeParam, (v) => updateParams({ type: v }), 'Все типы')}
          {renderFacetList('Раздел официального портала', facets?.blocks || [], blockParam, (v) => updateParams({ block: v }), 'Все разделы')}

          {facets && facets.topics.length > 0 && (
            <div className="filter-group">
              <h4>Тематика</h4>
              <div className="filter-chips">
                {facets.topics.slice(0, 14).map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    className={`chip chip-btn ${topicParam === t.value ? 'is-active' : ''}`}
                    onClick={() => updateParams({ topic: topicParam === t.value ? null : t.value })}
                  >
                    {t.value} <em>{t.count}</em>
                  </button>
                ))}
              </div>
            </div>
          )}

          {renderFacetList('Принявший орган', facets?.authorities || [], authorityParam, (v) => updateParams({ authority: v }), 'Любой орган', true)}

          <div className="filter-group">
            <h4>
              <CalendarRange size={14} /> Дата документа
            </h4>
            <div className="date-range">
              <label>
                <span>с</span>
                <input
                  type="date"
                  value={dateFromParam}
                  max={dateToParam || undefined}
                  onChange={(e) => updateParams({ dateFrom: e.target.value || null })}
                />
              </label>
              <label>
                <span>по</span>
                <input
                  type="date"
                  value={dateToParam}
                  min={dateFromParam || undefined}
                  onChange={(e) => updateParams({ dateTo: e.target.value || null })}
                />
              </label>
            </div>
          </div>

          <div className="sidebar-note">
            <Info size={15} />
            <span>Данные загружаются из официального API publication.pravo.gov.ru. Полный текст открывается из официального PDF.</span>
          </div>
        </aside>

        <section className="catalog-results" ref={resultsRef}>
          {data?.liveSearchMessage && (
            <div className={`notice ${data.liveSearchUsed ? 'notice-success' : 'notice-info'} live-notice`}>
              <Globe2 size={16} />
              <span>{data.liveSearchMessage}</span>
            </div>
          )}

          {activeFilters.length > 0 && (
            <div className="active-filters">
              {activeFilters.map((f) => (
                <button key={f.key} type="button" className="chip chip-active" onClick={() => updateParams(f.clear)}>
                  {f.label} <X size={13} />
                </button>
              ))}
              <button type="button" className="link-btn" onClick={clearAll}>
                Сбросить всё
              </button>
            </div>
          )}

          <div className="results-head">
            <div className="results-count">
              {loading && !data ? (
                <Skeleton style={{ width: 180, height: 22 }} />
              ) : data ? (
                <>
                  <strong>{countLabel(data.totalElements, 'документ', 'документа', 'документов')}</strong>
                  <span>
                    {data.totalPages > 1 ? ` · страница ${data.page + 1} из ${data.totalPages}` : ''}
                  </span>
                </>
              ) : null}
            </div>
            <div className="results-sort">
              <label htmlFor="sort-select">Сортировка:</label>
              <select
                id="sort-select"
                className="select select-sm"
                value={sortParam}
                onChange={(e) => updateParams({ sort: e.target.value === 'newest' ? null : e.target.value })}
              >
                {SORT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && <ErrorState message={error} onRetry={() => setReloadTick((t) => t + 1)} />}

          {!error && loading && !data && (
            <div className="docs-list">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="skeleton-card">
                  <Skeleton style={{ width: '28%', height: 22 }} />
                  <Skeleton style={{ width: '88%', height: 26, marginTop: 16 }} />
                  <Skeleton style={{ width: '62%', height: 26, marginTop: 8 }} />
                  <Skeleton style={{ width: '100%', height: 16, marginTop: 18 }} />
                  <Skeleton style={{ width: '50%', height: 16, marginTop: 14 }} />
                </div>
              ))}
            </div>
          )}

          {!error && data && data.content.length === 0 && (
            <EmptyState
              icon={<Search size={26} />}
              title="По вашему запросу ничего не найдено"
              description={
                qParam
                  ? 'Попробуйте изменить формулировку, снять часть фильтров или включить поиск на официальном портале.'
                  : 'Попробуйте снять часть фильтров или изменить параметры поиска.'
              }
              action={
                <div className="btn-row">
                  <button type="button" className="btn btn-secondary" onClick={clearAll}>
                    Сбросить фильтры
                  </button>
                  {qParam.length >= 3 && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        setLiveMode(true);
                        lastLiveApplied.current = '';
                        updateParams({ live: '1' });
                      }}
                    >
                      <Globe2 size={16} /> Искать на официальном портале
                    </button>
                  )}
                </div>
              }
            />
          )}

          {!error && data && data.content.length > 0 && (
            <div className={`docs-list ${loading ? 'is-refreshing' : ''}`} aria-busy={loading}>
              {data.content.map((doc) => (
                <DocumentCard key={doc.id} doc={doc} />
              ))}
            </div>
          )}

          {!error && data && data.totalPages > 1 && (
            <Pagination
              page={data.page}
              totalPages={data.totalPages}
              onChange={(p) => {
                updateParams({ page: p === 0 ? null : String(p) }, false);
                window.setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 40);
              }}
            />
          )}

          <div className="catalog-foot-note">
            <Link to="/sources" className="link-inline">
              Как формируется каталог и когда обновляются данные
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
