import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Clock3,
  Database,
  FileText,
  Inbox,
  LoaderCircle,
  MessageCircle,
  RefreshCw,
  Send,
  Server,
  ShieldCheck,
  TriangleAlert,
  UserRound,
  Users,
} from 'lucide-react';
import { api } from '../api/client';
import type { AdminOverview, ChatDetail, ChatSummary } from '../api/types';
import { EmptyState, ErrorState, Skeleton, usePageTitle } from '../components/ui';
import { useToast } from '../context/ToastContext';
import {
  countLabel,
  formatDateTime,
  formatDuration,
  formatRelative,
  formatTime,
  initials,
  statusLabel,
  triggerLabel,
} from '../lib/format';

type AdminTab = 'chats' | 'sync';

export function AdminPage() {
  usePageTitle('Панель управления');
  const { notify } = useToast();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [tab, setTab] = useState<AdminTab>('chats');
  const [startingSync, setStartingSync] = useState(false);
  const startingRef = useRef(false);

  // Чаты staff
  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [chatsLoading, setChatsLoading] = useState(true);
  const [chatsError, setChatsError] = useState<string | null>(null);
  const [chatFilter, setChatFilter] = useState<'all' | 'open' | 'closed'>('open');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ChatDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const activeIdRef = useRef<string | null>(activeId);
  activeIdRef.current = activeId;
  const detailRef = useRef<ChatDetail | null>(null);
  detailRef.current = detail;
  const sendingRef = useRef(false);
  sendingRef.current = sending;

  const loadOverview = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.admin.overview();
      setOverview(res);
      setError(null);
    } catch (err) {
      if (!silent) setError(err instanceof Error ? err.message : 'Не удалось загрузить сводку');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview, tick]);

  // Автообновление сводки, пока идёт синхронизация
  useEffect(() => {
    if (!overview?.syncRunning) return;
    const timer = window.setInterval(() => loadOverview(true), 5000);
    return () => window.clearInterval(timer);
  }, [overview?.syncRunning, loadOverview]);

  const loadChats = useCallback(async (silent = false) => {
    if (!silent) setChatsLoading(true);
    try {
      const res = await api.chats.list();
      setChats(res);
      setChatsError(null);
    } catch (err) {
      if (!silent) setChatsError(err instanceof Error ? err.message : 'Не удалось загрузить обращения');
    } finally {
      if (!silent) setChatsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadChats();
  }, [loadChats, tick]);

  const openChat = useCallback(
    async (id: string, silent = false) => {
      if (!silent) {
        setDetailLoading(true);
        setDetailError(null);
        setSendError(null);
      }
      try {
        const res = await api.chats.get(id);
        if (activeIdRef.current !== id) return;
        const prev = detailRef.current;
        const changed =
          !prev ||
          prev.id !== res.id ||
          prev.messages.length !== res.messages.length ||
          prev.status !== res.status ||
          prev.lastMessageAt !== res.lastMessageAt;
        if (changed) setDetail(res);
      } catch (err) {
        if (!silent) setDetailError(err instanceof Error ? err.message : 'Не удалось открыть обращение');
      } finally {
        if (!silent) setDetailLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    setReply('');
    setSendError(null);
    if (!activeId) {
      setDetail(null);
      return;
    }
    openChat(activeId);
  }, [activeId, openChat]);

  useEffect(() => {
    if (detail?.messages.length) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [detail?.id, detail?.messages.length]);

  useEffect(() => {
    if (!activeId) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !sendingRef.current) {
        openChat(activeId, true);
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [activeId, openChat]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadChats(true);
        loadOverview(true);
      }
    }, 15000);
    return () => window.clearInterval(timer);
  }, [loadChats, loadOverview]);

  const startSync = async () => {
    if (startingRef.current) return;
    startingRef.current = true;
    setStartingSync(true);
    try {
      const res = await api.admin.sync();
      notify(res.message || 'Синхронизация запущена', 'success');
      await loadOverview(true);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Не удалось запустить синхронизацию', 'error');
    } finally {
      startingRef.current = false;
      setStartingSync(false);
    }
  };

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId) return;
    const body = reply.trim();
    if (!body) return;
    setSendError(null);
    setSending(true);
    try {
      const updated = await api.chats.send(activeId, body);
      setDetail(updated);
      setReply('');
      loadChats(true);
      loadOverview(true);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Не удалось отправить сообщение');
    } finally {
      setSending(false);
    }
  };

  const toggleStatus = async () => {
    if (!detail || statusBusy) return;
    setStatusBusy(true);
    try {
      const nextStatus = detail.status === 'OPEN' ? 'CLOSED' : 'OPEN';
      const updated = await api.chats.setStatus(detail.id, nextStatus);
      setDetail(updated);
      loadChats(true);
      loadOverview(true);
      notify(nextStatus === 'CLOSED' ? 'Обращение закрыто' : 'Обращение открыто снова', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Не удалось изменить статус', 'error');
    } finally {
      setStatusBusy(false);
    }
  };

  const stats = overview?.stats;
  const filteredChats = chats.filter((c) => (chatFilter === 'all' ? true : chatFilter === 'open' ? c.status === 'OPEN' : c.status === 'CLOSED'));
  const activeSummary = chats.find((c) => c.id === activeId);
  const detailTitle = detail?.subject || activeSummary?.subject || 'Обращение';

  return (
    <div className="container page admin-page">
      <div className="page-head admin-head">
        <div>
          <span className="section-kicker">Служебный раздел</span>
          <h1>Панель управления</h1>
          <p className="page-lead">
            Сводка по каталогу, обращения пользователей к юристу и журнал синхронизаций с официальными источниками.
          </p>
        </div>
        <div className="btn-row">
          <button type="button" className="btn btn-secondary" onClick={() => setTick((t) => t + 1)} disabled={loading}>
            <RefreshCw size={16} className={loading ? 'spin' : ''} /> Обновить
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={startSync}
            disabled={startingSync || overview?.syncRunning}
          >
            {startingSync || overview?.syncRunning ? (
              <LoaderCircle size={16} className="spin" />
            ) : (
              <RefreshCw size={16} />
            )}
            {overview?.syncRunning ? 'Синхронизация идёт…' : 'Запустить синхронизацию'}
          </button>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={() => setTick((t) => t + 1)} />}

      <div className="stats-cards admin-stats">
        {loading && !overview ? (
          [0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="stat-card skeleton-card">
              <Skeleton style={{ width: '50%', height: 28 }} />
              <Skeleton style={{ width: '75%', height: 15, marginTop: 12 }} />
            </div>
          ))
        ) : overview && stats ? (
          <>
            <div className="stat-card">
              <span className="stat-card-icon">
                <Database size={20} />
              </span>
              <strong>{countLabel(stats.documents, 'документ', 'документа', 'документов')}</strong>
              <span>в каталоге · +{stats.documentsToday} сегодня</span>
            </div>
            <div className="stat-card">
              <span className="stat-card-icon">
                <FileText size={20} />
              </span>
              <strong>{stats.templates}</strong>
              <span>шаблонов · использованы {stats.templatesUsed} раз</span>
            </div>
            <div className="stat-card">
              <span className="stat-card-icon">
                <Users size={20} />
              </span>
              <strong>{countLabel(overview.users, 'пользователь', 'пользователя', 'пользователей')}</strong>
              <span>зарегистрировано в сервисе</span>
            </div>
            <div className="stat-card">
              <span className="stat-card-icon">
                <MessageCircle size={20} />
              </span>
              <strong>{overview.chatsOpen}</strong>
              <span>открытых обращений из {overview.chatsTotal}</span>
            </div>
            <div className={`stat-card ${overview.unreadMessages > 0 ? 'stat-card-accent' : ''}`}>
              <span className="stat-card-icon">
                <Inbox size={20} />
              </span>
              <strong>{overview.unreadMessages}</strong>
              <span>непрочитанных сообщений от пользователей</span>
            </div>
            <div className="stat-card">
              <span className="stat-card-icon">
                <RefreshCw size={20} className={overview.syncRunning ? 'spin' : ''} />
              </span>
              <strong>{overview.syncRunning ? 'Идёт синхронизация' : stats.lastSyncAt ? formatRelative(stats.lastSyncAt) : '—'}</strong>
              <span>
                последний запуск · <em className={`sync-status sync-${(stats.lastSyncStatus || 'none').toLowerCase()}`}>{statusLabel(stats.lastSyncStatus)}</em>
              </span>
            </div>
          </>
        ) : null}
      </div>

      <div className="admin-tabs tabs" role="tablist" aria-label="Разделы панели">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'chats'}
          className={`tab-btn ${tab === 'chats' ? 'is-active' : ''}`}
          onClick={() => setTab('chats')}
        >
          <MessageCircle size={16} /> Обращения пользователей
          {overview && overview.chatsOpen > 0 && <em>{overview.chatsOpen}</em>}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'sync'}
          className={`tab-btn ${tab === 'sync' ? 'is-active' : ''}`}
          onClick={() => setTab('sync')}
        >
          <Server size={16} /> Источники и синхронизация
        </button>
      </div>

      {tab === 'chats' && (
        <div className="chat-layout admin-chat-layout">
          <aside className="chat-sidebar" aria-label="Обращения пользователей">
            <div className="chat-sidebar-head">
              <h2>
                <Inbox size={18} /> Обращения
              </h2>
            </div>
            <div className="chip-row admin-chat-filters">
              {(
                [
                  { key: 'open', label: 'Открытые' },
                  { key: 'all', label: 'Все' },
                  { key: 'closed', label: 'Закрытые' },
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  className={`chip chip-btn ${chatFilter === f.key ? 'is-active' : ''}`}
                  onClick={() => setChatFilter(f.key)}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {chatsLoading && chats.length === 0 && (
              <div className="chat-list-skeleton">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="skeleton-card skeleton-card-sm">
                    <Skeleton style={{ width: '65%', height: 18 }} />
                    <Skeleton style={{ width: '95%', height: 14, marginTop: 10 }} />
                    <Skeleton style={{ width: '40%', height: 12, marginTop: 8 }} />
                  </div>
                ))}
              </div>
            )}
            {!chatsLoading && chatsError && <ErrorState message={chatsError} onRetry={() => setTick((t) => t + 1)} />}
            {!chatsLoading && !chatsError && filteredChats.length === 0 && (
              <div className="chat-sidebar-empty">
                <p>{chatFilter === 'open' ? 'Открытых обращений нет.' : 'Обращений пока нет.'}</p>
              </div>
            )}
            {!chatsLoading && !chatsError && filteredChats.length > 0 && (
              <ul className="chat-list">
                {filteredChats.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      className={`chat-list-item ${c.id === activeId ? 'is-active' : ''} ${c.unread > 0 && c.id !== activeId ? 'has-unread' : ''}`}
                      onClick={() => setActiveId(c.id)}
                    >
                      <div className="chat-list-item-top">
                        <strong>{c.subject || 'Обращение'}</strong>
                        {c.unread > 0 && c.id !== activeId && <span className="unread-dot">{c.unread}</span>}
                      </div>
                      <span className="chat-list-user">
                        <UserRound size={12} /> {c.userName} · {c.userEmail}
                      </span>
                      <span className="chat-list-preview">{c.lastMessage || 'Нет сообщений'}</span>
                      <div className="chat-list-meta">
                        <span className={`status-pill status-${c.status === 'OPEN' ? 'open' : 'closed'}`}>
                          {c.status === 'OPEN' ? 'Открыто' : 'Закрыто'}
                        </span>
                        <time>{formatRelative(c.lastMessageAt || c.createdAt)}</time>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>

          <section className="chat-main" aria-live="polite">
            {!activeId && (
              <div className="chat-placeholder">
                <EmptyState
                  icon={<Inbox size={28} />}
                  title="Выберите обращение"
                  description="Слева — список обращений пользователей. Откройте обращение, чтобы прочитать переписку и ответить."
                />
              </div>
            )}

            {activeId && (
              <>
                <div className="chat-thread-head">
                  <div className="chat-thread-title">
                    <span className="avatar avatar-soft">{initials(detailTitle)}</span>
                    <div>
                      <h2>{detailTitle}</h2>
                      <span>
                        {detail ? (
                          <>
                            {detail.userName} · {detail.userEmail} · создано {formatDateTime(detail.createdAt)}
                          </>
                        ) : (
                          'Загрузка…'
                        )}
                      </span>
                    </div>
                  </div>
                  {detail && (
                    <div className="chat-thread-actions">
                      <span className={`status-pill status-${detail.status === 'OPEN' ? 'open' : 'closed'}`}>
                        {detail.status === 'OPEN' ? 'Открыто' : 'Закрыто'}
                      </span>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={toggleStatus} disabled={statusBusy}>
                        {statusBusy ? (
                          <LoaderCircle size={15} className="spin" />
                        ) : detail.status === 'OPEN' ? (
                          <CheckCircle2 size={15} />
                        ) : (
                          <RefreshCw size={15} />
                        )}
                        {detail.status === 'OPEN' ? 'Закрыть обращение' : 'Открыть снова'}
                      </button>
                    </div>
                  )}
                </div>

                <div className="chat-messages">
                  {detailLoading && !detail && (
                    <div className="chat-messages-loading">
                      <Skeleton style={{ width: '62%', height: 58 }} />
                      <Skeleton style={{ width: '48%', height: 58, marginLeft: 'auto' }} />
                    </div>
                  )}
                  {detailError && !detailLoading && (
                    <ErrorState message={detailError} onRetry={() => activeId && openChat(activeId)} />
                  )}
                  {detail?.messages.map((m) => {
                    const staff = m.senderRole === 'ADMIN' || m.senderRole === 'LAWYER';
                    return (
                      <div key={m.id} className={`chat-bubble-row ${staff ? 'is-mine' : ''}`}>
                        {!staff && (
                          <span className="avatar avatar-xs avatar-soft">
                            <UserRound size={14} />
                          </span>
                        )}
                        <div className="chat-bubble">
                          <div className="chat-bubble-meta">
                            <strong>{staff ? (m.senderRole === 'ADMIN' ? 'Специалист сервиса' : 'Юрист сервиса') : m.senderName}</strong>
                            <time title={formatDateTime(m.createdAt)}>{formatTime(m.createdAt)}</time>
                          </div>
                          <p>{m.body}</p>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>

                <form className="chat-reply" onSubmit={sendReply}>
                  <textarea
                    rows={2}
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    placeholder="Ответ пользователю…"
                    maxLength={6000}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        if (reply.trim() && !sending) {
                          (e.currentTarget.form as HTMLFormElement | null)?.requestSubmit();
                        }
                      }
                    }}
                    aria-label="Текст ответа"
                  />
                  <button type="submit" className="btn btn-primary" disabled={sending || !reply.trim()}>
                    <Send size={16} /> {sending ? 'Отправляем…' : 'Ответить'}
                  </button>
                </form>
                {sendError && (
                  <div className="form-error chat-send-error" role="alert">
                    {sendError}
                  </div>
                )}
                <p className="chat-reply-hint">
                  Ответ появится у пользователя в разделе «Юрист». Enter — отправить, Shift+Enter — новая строка.
                </p>
              </>
            )}
          </section>
        </div>
      )}

      {tab === 'sync' && (
        <div className="admin-sync">
          <section className="admin-panel">
            <div className="section-head-sm">
              <h2>
                <Server size={20} /> Источники
              </h2>
              <p>Состояние подключённых источников данных и количество загруженных из них документов.</p>
            </div>
            {overview && overview.sources.length > 0 ? (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Код</th>
                      <th>Источник</th>
                      <th>Тип</th>
                      <th>Документов</th>
                      <th>Последний статус</th>
                      <th>Обновлён</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.sources.map((s) => (
                      <tr key={s.id}>
                        <td>
                          <code>{s.code}</code>
                        </td>
                        <td>
                          <strong>{s.name}</strong>
                          {s.lastMessage && <span className="table-sub">{s.lastMessage}</span>}
                        </td>
                        <td>{s.type}</td>
                        <td>{countLabel(s.documentCount, 'документ', 'документа', 'документов')}</td>
                        <td>
                          <span className={`sync-pill sync-${(s.lastStatus || 'none').toLowerCase()}`}>
                            {s.lastStatus === 'SUCCESS' ? (
                              <CheckCircle2 size={13} />
                            ) : s.lastStatus === 'FAILED' ? (
                              <TriangleAlert size={13} />
                            ) : (
                              <Clock3 size={13} />
                            )}
                            {statusLabel(s.lastStatus)}
                          </span>
                        </td>
                        <td>{s.lastSyncedAt ? formatDateTime(s.lastSyncedAt) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="notice notice-info">Источники ещё не зарегистрированы.</div>
            )}
          </section>

          <section className="admin-panel">
            <div className="section-head-sm">
              <h2>
                <RefreshCw size={20} /> Журнал синхронизаций
              </h2>
              <p>Последние запуски обновления каталога: что и сколько было загружено.</p>
            </div>
            {overview && overview.syncLogs.length > 0 ? (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Запуск</th>
                      <th>Триггер</th>
                      <th>Статус</th>
                      <th>Добавлено</th>
                      <th>Обновлено</th>
                      <th>Длительность</th>
                      <th>Сообщение</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.syncLogs.map((l) => (
                      <tr key={l.id}>
                        <td>{formatDateTime(l.startedAt)}</td>
                        <td>{triggerLabel(l.triggerType)}</td>
                        <td>
                          <span className={`sync-pill sync-${l.status.toLowerCase()}`}>
                            {l.status === 'RUNNING' ? <LoaderCircle size={13} className="spin" /> : null}
                            {statusLabel(l.status)}
                          </span>
                        </td>
                        <td>{l.insertedCount}</td>
                        <td>{l.updatedCount}</td>
                        <td>{formatDuration(l.durationMs)}</td>
                        <td className="table-message">{l.message || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="notice notice-info">Журнал пока пуст — синхронизация ещё не запускалась.</div>
            )}
          </section>

          <div className="notice notice-info">
            <ShieldCheck size={17} />
            <span>
              Синхронизация выполняется в фоне и не блокирует работу сервиса. Повторный запуск во время активной
              синхронизации невозможен. <Link to="/sources" className="link-inline">Публичная страница источников</Link>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
