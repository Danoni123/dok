import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock3,
  Lock,
  MessageCircle,
  MessagesSquare,
  Plus,
  Scale,
  Send,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react';
import { api, ApiError } from '../api/client';
import type { ChatDetail, ChatSummary } from '../api/types';
import { EmptyState, ErrorState, Skeleton, usePageTitle } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatDateTime, formatRelative, formatTime, initials } from '../lib/format';

function isStaffRole(role?: string | null): boolean {
  return role === 'ADMIN' || role === 'LAWYER';
}

function staffRoleLabel(role?: string | null): string {
  if (role === 'ADMIN') return 'Специалист сервиса';
  if (role === 'LAWYER') return 'Юрист сервиса';
  return 'Пользователь';
}

export function LawyerPage() {
  usePageTitle('Бесплатная связь с юристом');
  const { user, isStaff } = useAuth();
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeId = searchParams.get('chat');

  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [detail, setDetail] = useState<ChatDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [composerOpen, setComposerOpen] = useState(false);
  const [subject, setSubject] = useState('');
  const [firstMessage, setFirstMessage] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [listReload, setListReload] = useState(0);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const activeIdRef = useRef<string | null>(activeId);
  activeIdRef.current = activeId;
  const detailRef = useRef<ChatDetail | null>(null);
  detailRef.current = detail;

  const loadChats = useCallback(async (silent = false) => {
    if (!silent) setListLoading(true);
    try {
      const res = await api.chats.list();
      setChats(res);
      setListError(null);
    } catch (err) {
      if (!silent) setListError(err instanceof Error ? err.message : 'Не удалось загрузить обращения');
    } finally {
      if (!silent) setListLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    loadChats();
  }, [user, loadChats, listReload]);

  const openChat = useCallback(
    async (id: string, silent = false) => {
      if (!silent) {
        setDetailLoading(true);
        setDetailError(null);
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
        if (!silent) {
          // после открытия чата сбрасываем счётчик непрочитанных в списке
          loadChats(true);
        }
      } catch (err) {
        if (!silent) {
          if (err instanceof ApiError && err.status === 404) {
            setDetailError('Обращение не найдено');
            setDetail(null);
          } else {
            setDetailError(err instanceof Error ? err.message : 'Не удалось открыть обращение');
          }
        }
      } finally {
        if (!silent) setDetailLoading(false);
      }
    },
    [loadChats],
  );

  useEffect(() => {
    if (!user) return;
    setSendError(null);
    if (!activeId) {
      setDetail(null);
      setDetailError(null);
      return;
    }
    setComposerOpen(false);
    openChat(activeId);
  }, [activeId, user, openChat]);

  useEffect(() => {
    if (detail?.messages.length) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [detail?.id, detail?.messages.length]);

  // Опрос новых сообщений в открытом чате
  useEffect(() => {
    if (!user || !activeId) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !sending) openChat(activeId, true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [user, activeId, sending, openChat]);

  // Опрос списка обращений
  useEffect(() => {
    if (!user) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') loadChats(true);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [user, loadChats]);

  const selectChat = (id: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (id) next.set('chat', id);
    else next.delete('chat');
    setSearchParams(next, { replace: true });
    if (!id) {
      setComposerOpen(false);
      setCreateError(null);
    }
  };

  const startNew = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('chat');
    setSearchParams(next, { replace: true });
    setComposerOpen(true);
    setCreateError(null);
  };

  const createChat = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    const message = firstMessage.trim();
    if (message.length < 5) {
      setCreateError('Опишите вопрос подробнее — хотя бы несколько слов');
      return;
    }
    setCreating(true);
    try {
      const created = await api.chats.create(subject.trim(), message);
      setComposerOpen(false);
      setSubject('');
      setFirstMessage('');
      notify('Обращение отправлено. Специалист ответит в этом чате.', 'success');
      setDetail(created);
      await loadChats(true);
      selectChat(created.id);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Не удалось отправить обращение');
    } finally {
      setCreating(false);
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
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Не удалось отправить сообщение');
    } finally {
      setSending(false);
    }
  };

  const toggleStatus = async () => {
    if (!detail) return;
    const nextStatus = detail.status === 'OPEN' ? 'CLOSED' : 'OPEN';
    try {
      const updated = await api.chats.setStatus(detail.id, nextStatus);
      setDetail(updated);
      loadChats(true);
      notify(nextStatus === 'CLOSED' ? 'Обращение закрыто' : 'Обращение снова открыто', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Не удалось изменить статус', 'error');
    }
  };

  const activeSummary = chats.find((c) => c.id === activeId);
  const detailTitle = detail?.subject || activeSummary?.subject || 'Обращение';

  return (
    <div className="container page lawyer-page">
      <div className="page-head">
        <div>
          <span className="section-kicker">Поддержка</span>
          <h1>Бесплатная связь с юристом</h1>
          <p className="page-lead">
            Опишите ситуацию своими словами и задайте вопрос. С вами на связи реальный специалист сервиса: он подскажет,
            какой документ нужен, как его заполнить и какие нормы применить. Переписка сохраняется в личном кабинете.
          </p>
        </div>
        {isStaff && (
          <Link to="/admin" className="btn btn-secondary">
            <ShieldCheck size={16} /> Панель специалиста
          </Link>
        )}
      </div>

      <div className="lawyer-info-row">
        <div className="lawyer-info-card">
          <span className="lawyer-info-icon">
            <MessagesSquare size={20} />
          </span>
          <div>
            <strong>Бесплатно и без ограничений</strong>
            <span>Задавайте сколько угодно вопросов в рамках обращения.</span>
          </div>
        </div>
        <div className="lawyer-info-card">
          <span className="lawyer-info-icon">
            <Clock3 size={20} />
          </span>
          <div>
            <strong>Ответ специалиста</strong>
            <span>Обычно в течение рабочего дня. Новые сообщения подгружаются автоматически.</span>
          </div>
        </div>
        <div className="lawyer-info-card">
          <span className="lawyer-info-icon">
            <Lock size={20} />
          </span>
          <div>
            <strong>Конфиденциально</strong>
            <span>Переписка доступна только вам и специалистам сервиса.</span>
          </div>
        </div>
      </div>

      <div className="chat-layout">
        <aside className="chat-sidebar" aria-label="Мои обращения">
          <div className="chat-sidebar-head">
            <h2>
              <MessageCircle size={18} /> Мои обращения
            </h2>
            <button type="button" className="btn btn-primary btn-sm" onClick={startNew}>
              <Plus size={15} /> Новое
            </button>
          </div>

          {listLoading && (
            <div className="chat-list-skeleton">
              {[0, 1, 2].map((i) => (
                <div key={i} className="skeleton-card skeleton-card-sm">
                  <Skeleton style={{ width: '70%', height: 18 }} />
                  <Skeleton style={{ width: '95%', height: 14, marginTop: 10 }} />
                  <Skeleton style={{ width: '40%', height: 12, marginTop: 8 }} />
                </div>
              ))}
            </div>
          )}

          {!listLoading && listError && (
            <ErrorState message={listError} onRetry={() => setListReload((t) => t + 1)} />
          )}

          {!listLoading && !listError && chats.length === 0 && (
            <div className="chat-sidebar-empty">
              <p>Обращений пока нет. Начните первый диалог — это бесплатно.</p>
              <button type="button" className="btn btn-primary btn-sm btn-block" onClick={startNew}>
                <Plus size={15} /> Задать вопрос
              </button>
            </div>
          )}

          {!listLoading && !listError && chats.length > 0 && (
            <ul className="chat-list">
              {chats.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    className={`chat-list-item ${c.id === activeId ? 'is-active' : ''} ${c.unread > 0 && c.id !== activeId ? 'has-unread' : ''}`}
                    onClick={() => selectChat(c.id)}
                  >
                    <div className="chat-list-item-top">
                      <strong>{c.subject || 'Обращение'}</strong>
                      {c.unread > 0 && c.id !== activeId && <span className="unread-dot">{c.unread}</span>}
                    </div>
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
          {!activeId && !composerOpen && (
            <div className="chat-placeholder">
              <EmptyState
                icon={<Scale size={28} />}
                title="Задайте вопрос юристу"
                description="Опишите ситуацию: что произошло, какие документы есть на руках и какой результат вы хотите получить. Чем подробнее описание, тем точнее будет ответ."
                action={
                  <div className="btn-row">
                    <button type="button" className="btn btn-primary" onClick={startNew}>
                      <Plus size={16} /> Новое обращение
                    </button>
                    {chats.length > 0 && (
                      <button type="button" className="btn btn-secondary" onClick={() => selectChat(chats[0].id)}>
                        Открыть последнее обращение
                      </button>
                    )}
                  </div>
                }
              />
            </div>
          )}

          {composerOpen && (
            <div className="chat-composer-card">
              <div className="chat-composer-head">
                <div>
                  <h2>Новое обращение к юристу</h2>
                  <p>Сообщение получит специалист сервиса. Ответ появится в этом же чате.</p>
                </div>
                <button type="button" className="icon-btn" onClick={() => selectChat(null)} aria-label="Закрыть форму">
                  <X size={18} />
                </button>
              </div>
              <form className="auth-form" onSubmit={createChat}>
                <label className="form-field">
                  <span>Тема обращения (необязательно)</span>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Например: увольнение по собственному желанию"
                    maxLength={250}
                  />
                </label>
                <label className="form-field">
                  <span>Ваш вопрос</span>
                  <textarea
                    rows={6}
                    value={firstMessage}
                    onChange={(e) => setFirstMessage(e.target.value)}
                    placeholder="Опишите ситуацию и задайте вопрос…"
                    maxLength={6000}
                    autoFocus
                  />
                  <em className="field-hint">{firstMessage.length} / 6000 символов</em>
                </label>
                {createError && (
                  <div className="form-error" role="alert">
                    {createError}
                  </div>
                )}
                <div className="btn-row">
                  <button type="submit" className="btn btn-primary" disabled={creating}>
                    <Send size={16} /> {creating ? 'Отправляем…' : 'Отправить обращение'}
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => selectChat(null)}>
                    Отмена
                  </button>
                </div>
              </form>
            </div>
          )}

          {activeId && !composerOpen && (
            <>
              <div className="chat-thread-head">
                <div className="chat-thread-title">
                  <span className="avatar avatar-soft">{initials(detailTitle)}</span>
                  <div>
                    <h2>{detailTitle}</h2>
                    <span>
                      {detail ? (
                        <>
                          {isStaff ? `${detail.userName} · ${detail.userEmail}` : 'Специалист сервиса'}
                          {' · '}создано {formatDateTime(detail.createdAt)}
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
                    {isStaff && (
                      <button type="button" className="btn btn-secondary btn-sm" onClick={toggleStatus}>
                        {detail.status === 'OPEN' ? (
                          <>
                            <CheckCircle2 size={15} /> Закрыть обращение
                          </>
                        ) : (
                          <>
                            <ArrowLeft size={15} /> Открыть снова
                          </>
                        )}
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="chat-messages">
                {detailLoading && !detail && (
                  <div className="chat-messages-loading">
                    <Skeleton style={{ width: '62%', height: 58 }} />
                    <Skeleton style={{ width: '48%', height: 58, marginLeft: 'auto' }} />
                    <Skeleton style={{ width: '70%', height: 58 }} />
                  </div>
                )}
                {detailError && !detailLoading && (
                  <ErrorState message={detailError} onRetry={() => activeId && openChat(activeId)} />
                )}
                {detail && detail.messages.length === 0 && (
                  <div className="chat-messages-empty">В этом обращении пока нет сообщений.</div>
                )}
                {detail?.messages.map((m) => {
                  const mine = isStaff ? isStaffRole(m.senderRole) : !isStaffRole(m.senderRole);
                  return (
                    <div key={m.id} className={`chat-bubble-row ${mine ? 'is-mine' : ''}`}>
                      {!mine && (
                        <span className={`avatar avatar-xs ${isStaffRole(m.senderRole) ? 'avatar-accent' : 'avatar-soft'}`}>
                          {isStaffRole(m.senderRole) ? <ShieldCheck size={14} /> : <UserRound size={14} />}
                        </span>
                      )}
                      <div className="chat-bubble">
                        <div className="chat-bubble-meta">
                          <strong>{isStaffRole(m.senderRole) ? staffRoleLabel(m.senderRole) : m.senderName}</strong>
                          <time title={formatDateTime(m.createdAt)}>{formatTime(m.createdAt)}</time>
                        </div>
                        <p>{m.body}</p>
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {detail?.status === 'CLOSED' && !isStaff ? (
                <div className="chat-closed-note">
                  <Lock size={16} />
                  <span>Обращение закрыто специалистом. Если вопрос остался — создайте новое обращение.</span>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={startNew}>
                    <Plus size={15} /> Новое обращение
                  </button>
                </div>
              ) : (
                <form className="chat-reply" onSubmit={sendReply}>
                  <textarea
                    rows={2}
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    placeholder={isStaff ? 'Ответ пользователю…' : 'Напишите сообщение…'}
                    maxLength={6000}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        if (reply.trim() && !sending) {
                          (e.currentTarget.form as HTMLFormElement | null)?.requestSubmit();
                        }
                      }
                    }}
                    aria-label="Текст сообщения"
                  />
                  <button type="submit" className="btn btn-primary" disabled={sending || !reply.trim()}>
                    <Send size={16} /> {sending ? 'Отправляем…' : 'Отправить'}
                  </button>
                </form>
              )}
              {sendError && (
                <div className="form-error chat-send-error" role="alert">
                  {sendError}
                </div>
              )}
              <p className="chat-reply-hint">Enter — отправить, Shift+Enter — новая строка.</p>
            </>
          )}
        </section>
      </div>

      <div className="notice notice-info lawyer-disclaimer">
        <Scale size={17} />
        <span>
          Ответы специалистов сервиса носят информационно-справочный характер и не заменяют очную юридическую консультацию
          по сложным спорам. Для работы с официальными актами используйте <Link to="/catalog" className="link-inline">каталог документов</Link>.
        </span>
      </div>
    </div>
  );
}
