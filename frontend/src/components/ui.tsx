import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, LoaderCircle, SearchX } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = `${title} — Документ.ru`;
  }, [title]);
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="spinner-wrap" role="status" aria-live="polite">
      <LoaderCircle className="spin" size={22} />
      {label && <span>{label}</span>}
    </div>
  );
}

export function PageLoader({ label = 'Загрузка данных…' }: { label?: string }) {
  return (
    <div className="container page-loader">
      <Spinner label={label} />
    </div>
  );
}

export function Skeleton({ className = '', style }: { className?: string; style?: React.CSSProperties }) {
  return <span className={`skeleton ${className}`.trim()} style={style} aria-hidden="true" />;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon">{icon || <SearchX size={26} />}</div>
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action && <div className="empty-action">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="error-state" role="alert">
      <strong>Не удалось загрузить данные</strong>
      <span>{message}</span>
      {onRetry && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
          Повторить
        </button>
      )}
    </div>
  );
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'success'; children: ReactNode }) {
  return <div className={`notice notice-${tone}`}>{children}</div>;
}

export function Pagination({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;
  const pages: (number | '…')[] = [];
  const push = (p: number | '…') => {
    if (pages[pages.length - 1] !== p) pages.push(p);
  };
  const start = Math.max(0, page - 2);
  const end = Math.min(totalPages - 1, page + 2);
  if (start > 0) {
    push(0);
    if (start > 1) push('…');
  }
  for (let i = start; i <= end; i++) push(i);
  if (end < totalPages - 1) {
    if (end < totalPages - 2) push('…');
    push(totalPages - 1);
  }

  return (
    <nav className="pagination" aria-label="Постраничная навигация">
      <button
        type="button"
        className="page-btn page-btn-arrow"
        onClick={() => onChange(page - 1)}
        disabled={page <= 0}
        aria-label="Предыдущая страница"
      >
        <ChevronLeft size={17} />
      </button>
      {pages.map((p, idx) =>
        p === '…' ? (
          <span key={`gap-${idx}`} className="page-gap">
            …
          </span>
        ) : (
          <button
            key={p}
            type="button"
            className={`page-btn ${p === page ? 'is-active' : ''}`}
            onClick={() => onChange(p)}
            aria-current={p === page ? 'page' : undefined}
          >
            {p + 1}
          </button>
        ),
      )}
      <button
        type="button"
        className="page-btn page-btn-arrow"
        onClick={() => onChange(page + 1)}
        disabled={page >= totalPages - 1}
        aria-label="Следующая страница"
      >
        <ChevronRight size={17} />
      </button>
    </nav>
  );
}

export function ProtectedRoute({ children, staff = false }: { children: ReactNode; staff?: boolean }) {
  const { user, loading, isStaff } = useAuth();
  if (loading) return <PageLoader label="Проверяем доступ…" />;
  if (!user) {
    const next = encodeURIComponent(window.location.pathname + window.location.search);
    return (
      <div className="container auth-gate">
        <EmptyState
          icon={<LoaderCircle size={26} />}
          title="Требуется вход в личный кабинет"
          description="Войдите или зарегистрируйтесь, чтобы открыть этот раздел."
          action={
            <div className="btn-row">
              <Link to={`/login?next=${next}`} className="btn btn-primary">
                Войти
              </Link>
              <Link to={`/register?next=${next}`} className="btn btn-secondary">
                Зарегистрироваться
              </Link>
            </div>
          }
        />
      </div>
    );
  }
  if (staff && !isStaff) {
    return (
      <div className="container auth-gate">
        <EmptyState
          title="Недостаточно прав"
          description="Раздел доступен администраторам и юристам сервиса."
          action={
            <Link to="/account" className="btn btn-secondary">
              В личный кабинет
            </Link>
          }
        />
      </div>
    );
  }
  return <>{children}</>;
}
