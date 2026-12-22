import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Download,
  FileCheck2,
  FilePlus2,
  FileText,
  Heart,
  LoaderCircle,
  LogOut,
  PencilLine,
  Plus,
  Search,
  Settings2,
  Star,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { api, downloadFile } from '../api/client';
import type { DocumentStatus, UserDocumentSummary, UserDocumentsSummary } from '../api/types';
import { EmptyState, ErrorState, Skeleton, usePageTitle } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { countLabel, formatDateTime, formatRelative, initials, roleLabel } from '../lib/format';

type TabKey = 'all' | 'draft' | 'ready' | 'favorite';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'all', label: 'Все документы' },
  { key: 'draft', label: 'Черновики' },
  { key: 'ready', label: 'Готовые' },
  { key: 'favorite', label: 'Избранные' },
];

function ConfirmDialog({
  title,
  description,
  confirmLabel,
  busy,
  onConfirm,
  onCancel,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onCancel]);

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={() => !busy && onCancel()}>
      <div
        className="modal-card"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="modal-icon">
          <Trash2 size={22} />
        </div>
        <h3 id="confirm-title">{title}</h3>
        <p>{description}</p>
        <div className="btn-row modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={busy}>
            Отмена
          </button>
          <button type="button" className="btn btn-danger" onClick={onConfirm} disabled={busy}>
            {busy && <LoaderCircle size={16} className="spin" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function AccountPage() {
  usePageTitle('Личный кабинет');
  const { user, logout, setUser } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<TabKey>('all');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [docs, setDocs] = useState<UserDocumentSummary[]>([]);
  const [summary, setSummary] = useState<UserDocumentsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [creating, setCreating] = useState(false);
  const [exporting, setExporting] = useState<Record<string, 'pdf' | 'docx' | null>>({});
  const [favoriteBusy, setFavoriteBusy] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserDocumentSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Настройки профиля
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    setFullName(user?.fullName || '');
  }, [user?.fullName]);

  const loadSummary = useCallback(async () => {
    try {
      const s = await api.userDocs.summary();
      setSummary(s);
    } catch {
      /* сводка не критична */
    }
  }, []);

  const loadDocs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params: { status?: DocumentStatus | ''; favorite?: boolean; q?: string } = {};
      if (tab === 'draft') params.status = 'DRAFT';
      if (tab === 'ready') params.status = 'READY';
      if (tab === 'favorite') params.favorite = true;
      if (searchQuery.trim()) params.q = searchQuery.trim();
      const res = await api.userDocs.list(params);
      setDocs(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить документы');
    } finally {
      setLoading(false);
    }
  }, [tab, searchQuery]);

  useEffect(() => {
    loadDocs();
  }, [loadDocs, reloadTick]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary, reloadTick]);

  const refreshAll = () => setReloadTick((t) => t + 1);

  const createBlank = async () => {
    setCreating(true);
    try {
      const created = await api.userDocs.create({ title: 'Новый документ', content: '' });
      navigate(`/editor/${created.id}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Не удалось создать документ', 'error');
    } finally {
      setCreating(false);
    }
  };

  const exportDoc = async (doc: UserDocumentSummary, format: 'pdf' | 'docx') => {
    setExporting((prev) => ({ ...prev, [doc.id]: format }));
    try {
      await downloadFile(
        `/user-documents/${doc.id}/export/${format}`,
        `${doc.title.replace(/[\\/:*?"<>|]+/g, '_')}.${format}`,
      );
      notify(`Файл ${format.toUpperCase()} сформирован и скачан`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Не удалось сформировать файл', 'error');
    } finally {
      setExporting((prev) => ({ ...prev, [doc.id]: null }));
    }
  };

  const toggleFavorite = async (doc: UserDocumentSummary) => {
    setFavoriteBusy(doc.id);
    try {
      const updated = await api.userDocs.favorite(doc.id, !doc.favorite);
      setDocs((prev) =>
        tab === 'favorite' && !updated.favorite
          ? prev.filter((d) => d.id !== doc.id)
          : prev.map((d) => (d.id === doc.id ? { ...d, favorite: updated.favorite } : d)),
      );
      loadSummary();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Не удалось изменить избранное', 'error');
    } finally {
      setFavoriteBusy(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.userDocs.remove(deleteTarget.id);
      notify('Документ удалён', 'success');
      setDeleteTarget(null);
      refreshAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Не удалось удалить документ', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const submitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = fullName.trim();
    if (name.length < 2) {
      notify('Укажите имя и фамилию', 'error');
      return;
    }
    setSavingProfile(true);
    try {
      const updated = await api.auth.updateProfile(name);
      setUser(updated);
      notify('Имя профиля обновлено', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Не удалось сохранить профиль', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const submitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || !newPassword) {
      notify('Заполните оба поля пароля', 'error');
      return;
    }
    if (newPassword.length < 8) {
      notify('Новый пароль должен содержать минимум 8 символов', 'error');
      return;
    }
    setSavingPassword(true);
    try {
      await api.auth.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      notify('Пароль изменён', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Не удалось изменить пароль', 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const counts = useMemo(() => {
    const s = summary || { total: 0, drafts: 0, ready: 0, favorites: 0 };
    return {
      all: s.total,
      draft: s.drafts,
      ready: s.ready,
      favorite: s.favorites,
    };
  }, [summary]);

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchQuery(searchInput.trim());
  };

  if (!user) return null;

  return (
    <div className="container page account-page">
      <div className="account-hero">
        <div className="account-hero-user">
          <span className="avatar avatar-lg">{initials(user.fullName)}</span>
          <div>
            <span className="section-kicker">Личный кабинет</span>
            <h1>{user.fullName}</h1>
            <p>
              {user.email} · {roleLabel(user.role)}
              {user.role !== 'USER' ? ` · ${initials(user.fullName)}` : ''}
            </p>
          </div>
        </div>
        <div className="account-hero-actions">
          <button type="button" className="btn btn-light" onClick={createBlank} disabled={creating}>
            {creating ? <LoaderCircle size={17} className="spin" /> : <FilePlus2 size={17} />}
            Новый документ
          </button>
          <Link to="/templates" className="btn btn-outline-light">
            <FileText size={16} /> Из шаблона
          </Link>
          {user.role !== 'USER' && (
            <Link to="/admin" className="btn btn-outline-light">
              <Settings2 size={16} /> Панель управления
            </Link>
          )}
        </div>
      </div>

      <div className="account-grid">
        <section className="account-main">
          <div className="account-summary-row">
            <button
              type="button"
              className={`summary-mini-card ${tab === 'all' ? 'is-active' : ''}`}
              onClick={() => setTab('all')}
            >
              <span className="summary-mini-icon summary-mini-all">
                <FileText size={19} />
              </span>
              <strong>{summary ? counts.all : '—'}</strong>
              <span>всего документов</span>
            </button>
            <button
              type="button"
              className={`summary-mini-card ${tab === 'draft' ? 'is-active' : ''}`}
              onClick={() => setTab('draft')}
            >
              <span className="summary-mini-icon summary-mini-draft">
                <PencilLine size={19} />
              </span>
              <strong>{summary ? counts.draft : '—'}</strong>
              <span>черновиков</span>
            </button>
            <button
              type="button"
              className={`summary-mini-card ${tab === 'ready' ? 'is-active' : ''}`}
              onClick={() => setTab('ready')}
            >
              <span className="summary-mini-icon summary-mini-ready">
                <FileCheck2 size={19} />
              </span>
              <strong>{summary ? counts.ready : '—'}</strong>
              <span>готовых</span>
            </button>
            <button
              type="button"
              className={`summary-mini-card ${tab === 'favorite' ? 'is-active' : ''}`}
              onClick={() => setTab('favorite')}
            >
              <span className="summary-mini-icon summary-mini-fav">
                <Heart size={19} />
              </span>
              <strong>{summary ? counts.favorite : '—'}</strong>
              <span>в избранном</span>
            </button>
          </div>

          <div className="account-toolbar">
            <div className="tabs" role="tablist" aria-label="Фильтр документов">
              {TABS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.key}
                  className={`tab-btn ${tab === t.key ? 'is-active' : ''}`}
                  onClick={() => setTab(t.key)}
                >
                  {t.label}
                  <em>{summary ? counts[t.key] : ''}</em>
                </button>
              ))}
            </div>
            <form className="search-field search-field-sm account-search" onSubmit={submitSearch} role="search">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  if (e.target.value === '') setSearchQuery('');
                }}
                placeholder="Поиск по моим документам…"
                aria-label="Поиск по моим документам"
              />
              {searchInput && (
                <button
                  type="button"
                  className="search-clear"
                  aria-label="Очистить поиск"
                  onClick={() => {
                    setSearchInput('');
                    setSearchQuery('');
                  }}
                >
                  <X size={15} />
                </button>
              )}
            </form>
          </div>

          {error && <ErrorState message={error} onRetry={refreshAll} />}

          {loading && docs.length === 0 && (
            <div className="account-docs">
              {[0, 1, 2].map((i) => (
                <div key={i} className="skeleton-card skeleton-card-sm">
                  <Skeleton style={{ width: '45%', height: 22 }} />
                  <Skeleton style={{ width: '85%', height: 15, marginTop: 12 }} />
                  <Skeleton style={{ width: '35%', height: 13, marginTop: 10 }} />
                </div>
              ))}
            </div>
          )}

          {!error && !loading && docs.length === 0 && (
            <EmptyState
              icon={<FileText size={26} />}
              title={searchQuery ? 'По вашему запросу ничего не найдено' : tab === 'all' ? 'У вас пока нет документов' : 'В этой категории документов нет'}
              description={
                searchQuery
                  ? 'Попробуйте изменить запрос или выбрать другую вкладку.'
                  : 'Начните с шаблона или создайте пустой документ — он появится здесь и будет доступен с любого устройства.'
              }
              action={
                searchQuery ? (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setSearchInput('');
                      setSearchQuery('');
                    }}
                  >
                    Сбросить поиск
                  </button>
                ) : (
                  <div className="btn-row">
                    <Link to="/templates" className="btn btn-primary">
                      Выбрать шаблон
                    </Link>
                    <button type="button" className="btn btn-secondary" onClick={createBlank} disabled={creating}>
                      <Plus size={16} /> Пустой документ
                    </button>
                  </div>
                )
              }
            />
          )}

          {!error && docs.length > 0 && (
            <div className={`account-docs ${loading ? 'is-refreshing' : ''}`} aria-busy={loading}>
              {docs.map((doc) => {
                const isExporting = exporting[doc.id];
                return (
                  <article key={doc.id} className="account-doc-card">
                    <div className="account-doc-main">
                      <div className="account-doc-badges">
                        <span className={`badge ${doc.status === 'READY' ? 'badge-green' : 'badge-warn'}`}>
                          {doc.status === 'READY' ? 'Готовый' : 'Черновик'}
                        </span>
                        {doc.templateTitle && <span className="badge badge-soft">Шаблон: {doc.templateTitle}</span>}
                        {doc.sourceLabel && <span className="badge badge-ghost">{doc.sourceLabel}</span>}
                      </div>
                      <h3>
                        <Link to={`/editor/${doc.id}`}>{doc.title}</Link>
                      </h3>
                      {doc.excerpt && <p className="account-doc-excerpt">{doc.excerpt}</p>}
                      <div className="account-doc-meta">
                        <span>Изменён {formatRelative(doc.updatedAt)}</span>
                        <span>·</span>
                        <span>{countLabel(doc.characters, 'символ', 'символа', 'символов')}</span>
                        <span>·</span>
                        <span title={formatDateTime(doc.createdAt)}>создан {formatDateTime(doc.createdAt)}</span>
                      </div>
                    </div>
                    <div className="account-doc-actions">
                      <Link to={`/editor/${doc.id}`} className="btn btn-primary btn-sm">
                        <PencilLine size={15} /> Редактировать
                      </Link>
                      <div className="doc-action-group">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => exportDoc(doc, 'pdf')}
                          disabled={!!isExporting}
                          title="Скачать PDF"
                        >
                          {isExporting === 'pdf' ? <LoaderCircle size={15} className="spin" /> : <Download size={15} />}
                          PDF
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => exportDoc(doc, 'docx')}
                          disabled={!!isExporting}
                          title="Скачать DOCX"
                        >
                          {isExporting === 'docx' ? <LoaderCircle size={15} className="spin" /> : <Download size={15} />}
                          DOCX
                        </button>
                      </div>
                      <div className="account-doc-icon-actions">
                        <button
                          type="button"
                          className={`icon-btn ${doc.favorite ? 'is-favorite' : ''}`}
                          onClick={() => toggleFavorite(doc)}
                          disabled={favoriteBusy === doc.id}
                          aria-label={doc.favorite ? 'Убрать из избранного' : 'В избранное'}
                          title={doc.favorite ? 'Убрать из избранного' : 'В избранное'}
                        >
                          <Star size={17} fill={doc.favorite ? 'currentColor' : 'none'} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn icon-btn-danger"
                          onClick={() => setDeleteTarget(doc)}
                          aria-label={`Удалить документ «${doc.title}»`}
                          title="Удалить"
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <aside className="account-aside">
          <div className="aside-card profile-card">
            <h3>
              <UserRound size={18} /> Профиль
            </h3>
            <form className="stack-form" onSubmit={submitProfile}>
              <label className="form-field">
                <span>Имя и фамилия</span>
                <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={120} />
              </label>
              <label className="form-field">
                <span>Email</span>
                <input type="email" value={user.email} disabled />
              </label>
              <button type="submit" className="btn btn-secondary btn-sm btn-block" disabled={savingProfile || fullName.trim() === user.fullName}>
                {savingProfile && <LoaderCircle size={15} className="spin" />}
                Сохранить имя
              </button>
            </form>
          </div>

          <div className="aside-card profile-card">
            <h3>Смена пароля</h3>
            <form className="stack-form" onSubmit={submitPassword}>
              <label className="form-field">
                <span>Текущий пароль</span>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
              </label>
              <label className="form-field">
                <span>Новый пароль</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Минимум 8 символов"
                />
              </label>
              <button type="submit" className="btn btn-secondary btn-sm btn-block" disabled={savingPassword}>
                {savingPassword && <LoaderCircle size={15} className="spin" />}
                Изменить пароль
              </button>
            </form>
          </div>

          <div className="aside-card aside-card-soft">
            <h3>Нужна помощь с документом?</h3>
            <p>Юрист сервиса бесплатно подскажет, какой шаблон выбрать и как заполнить поля.</p>
            <Link to="/lawyer" className="btn btn-primary btn-sm btn-block">
              Написать юристу
            </Link>
          </div>

          <button type="button" className="btn btn-ghost btn-block" onClick={handleLogout}>
            <LogOut size={16} /> Выйти из аккаунта
          </button>
        </aside>
      </div>

      {deleteTarget && (
        <ConfirmDialog
          title="Удалить документ?"
          description={`Документ «${deleteTarget.title}» будет удалён без возможности восстановления.`}
          confirmLabel="Удалить"
          busy={deleting}
          onConfirm={confirmDelete}
          onCancel={() => !deleting && setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
