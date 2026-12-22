import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpenText,
  ChevronDown,
  ExternalLink,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Scale,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { initials, roleLabel } from '../lib/format';
import { Logo } from './Logo';

const NAV_ITEMS = [
  { to: '/catalog', label: 'Каталог', icon: BookOpenText },
  { to: '/templates', label: 'Шаблоны', icon: FileText },
  { to: '/lawyer', label: 'Юрист', icon: Scale },
  { to: '/sources', label: 'Источники', icon: ShieldCheck },
];

function Header() {
  const { user, loading, isStaff, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const location = useLocation();
  const navigate = useNavigate();
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMobileOpen(false);
    setUserOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!user) {
      setUnread(0);
      return;
    }
    let cancelled = false;
    const load = async () => {
      try {
        const res = await api.chats.unreadCount();
        if (!cancelled) setUnread(res.unread);
      } catch {
        /* игнорируем сетевые сбои индикатора */
      }
    };
    load();
    const timer = window.setInterval(load, 20000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [user, location.pathname]);

  useEffect(() => {
    if (!userOpen) return;
    const onDown = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setUserOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [userOpen]);

  useEffect(() => {
    document.body.classList.toggle('no-scroll', mobileOpen);
    return () => document.body.classList.remove('no-scroll');
  }, [mobileOpen]);

  const handleLogout = async () => {
    await logout();
    setUserOpen(false);
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Logo />

        <nav className="main-nav" aria-label="Основная навигация">
          {NAV_ITEMS.map(({ to, label }) => (
            <NavLink key={to} to={to} className={({ isActive }) => `nav-link ${isActive ? 'is-active' : ''}`}>
              {label}
              {to === '/lawyer' && unread > 0 && <span className="nav-badge">{unread > 99 ? '99+' : unread}</span>}
            </NavLink>
          ))}
        </nav>

        <div className="header-actions">
          {loading ? (
            <span className="skeleton skeleton-pill" aria-hidden="true" />
          ) : user ? (
            <div className="user-menu" ref={userMenuRef}>
              <button
                type="button"
                className="user-chip"
                onClick={() => setUserOpen((v) => !v)}
                aria-expanded={userOpen}
                aria-haspopup="menu"
              >
                <span className="avatar">{initials(user.fullName)}</span>
                <span className="user-chip-name">{user.fullName.split(' ')[0]}</span>
                <ChevronDown size={15} className={userOpen ? 'rot-180' : ''} />
              </button>
              {userOpen && (
                <div className="user-dropdown" role="menu">
                  <div className="user-dropdown-head">
                    <strong>{user.fullName}</strong>
                    <span>{user.email}</span>
                    <em>{roleLabel(user.role)}</em>
                  </div>
                  <Link to="/account" className="dropdown-item" role="menuitem">
                    <UserIcon size={16} /> Личный кабинет
                  </Link>
                  {isStaff && (
                    <Link to="/admin" className="dropdown-item" role="menuitem">
                      <LayoutDashboard size={16} /> {user.role === 'ADMIN' ? 'Панель управления' : 'Панель юриста'}
                    </Link>
                  )}
                  <Link to="/lawyer" className="dropdown-item" role="menuitem">
                    <MessageCircle size={16} /> Связь с юристом
                    {unread > 0 && <span className="dropdown-badge">{unread}</span>}
                  </Link>
                  <button type="button" className="dropdown-item dropdown-item-danger" role="menuitem" onClick={handleLogout}>
                    <LogOut size={16} /> Выйти
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <Link to="/login" className="btn btn-ghost btn-sm header-login">
                Войти
              </Link>
              <Link to="/templates" className="btn btn-primary btn-sm header-cta">
                Создать документ
              </Link>
            </>
          )}
          <button
            type="button"
            className="burger"
            aria-label={mobileOpen ? 'Закрыть меню' : 'Открыть меню'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
          >
            {mobileOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="mobile-menu">
          <nav className="mobile-nav" aria-label="Мобильная навигация">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} className={({ isActive }) => `mobile-nav-link ${isActive ? 'is-active' : ''}`}>
                <Icon size={18} />
                {label}
                {to === '/lawyer' && unread > 0 && <span className="nav-badge">{unread}</span>}
              </NavLink>
            ))}
          </nav>
          <div className="mobile-menu-actions">
            {user ? (
              <>
                <div className="mobile-user">
                  <span className="avatar">{initials(user.fullName)}</span>
                  <div>
                    <strong>{user.fullName}</strong>
                    <span>{user.email}</span>
                  </div>
                </div>
                <Link to="/account" className="btn btn-secondary btn-block">
                  Личный кабинет
                </Link>
                {isStaff && (
                  <Link to="/admin" className="btn btn-secondary btn-block">
                    {user.role === 'ADMIN' ? 'Панель управления' : 'Панель юриста'}
                  </Link>
                )}
                <button type="button" className="btn btn-ghost btn-block" onClick={handleLogout}>
                  Выйти
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn-secondary btn-block">
                  Войти
                </Link>
                <Link to="/register" className="btn btn-primary btn-block">
                  Зарегистрироваться
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

function Footer() {
  const { user, isStaff } = useAuth();
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-brand">
          <Logo />
          <p>
            Платформа поиска официальных правовых актов, составления документов по проверенным шаблонам и бесплатной
            связи с юристом.
          </p>
          <span className="footer-operator">Оператор сервиса — ООО «Госдокрф»</span>
        </div>
        <div className="footer-col">
          <h4>Сервис</h4>
          <Link to="/catalog">Каталог документов</Link>
          <Link to="/templates">Шаблоны документов</Link>
          <Link to="/lawyer">Связь с юристом</Link>
          <Link to="/sources">Источники и обновления</Link>
          {user ? (
            <>
              <Link to="/account">Личный кабинет</Link>
              {isStaff && <Link to="/admin">{user.role === 'ADMIN' ? 'Панель управления' : 'Панель юриста'}</Link>}
            </>
          ) : (
            <>
              <Link to="/login">Вход в кабинет</Link>
              <Link to="/register">Регистрация</Link>
            </>
          )}
        </div>
        <div className="footer-col">
          <h4>Официальные источники</h4>
          <a href="http://publication.pravo.gov.ru" target="_blank" rel="noopener noreferrer">
            publication.pravo.gov.ru <ExternalLink size={12} />
          </a>
          <a
            href="https://github.com/capysta2016/samozanyaty-docs-templates"
            target="_blank"
            rel="noopener noreferrer"
          >
            Репозиторий шаблонов (CC0) <ExternalLink size={12} />
          </a>
          <a href="https://www.consultant.ru/document/cons_doc_LAW_5142/" target="_blank" rel="noopener noreferrer">
            Гражданский кодекс РФ <ExternalLink size={12} />
          </a>
          <a href="https://www.consultant.ru/document/cons_doc_LAW_34683/" target="_blank" rel="noopener noreferrer">
            Трудовой кодекс РФ <ExternalLink size={12} />
          </a>
        </div>
      </div>
      <div className="container footer-bottom">
        <span>© 2026 Документ.ru · ООО «Госдокрф». Все права защищены.</span>
        <span>
          Материалы сервиса носят информационно-справочный характер и не являются юридической консультацией. Тексты
          нормативных актов публикуются с официального портала.
        </span>
      </div>
    </footer>
  );
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
}

export function Layout() {
  const location = useLocation();
  return (
    <div className="app-shell">
      <ScrollToTop />
      <Header />
      <main className="app-main">
        <div key={location.pathname} className="page-enter">
          <Outlet />
        </div>
      </main>
      <Footer />
    </div>
  );
}
