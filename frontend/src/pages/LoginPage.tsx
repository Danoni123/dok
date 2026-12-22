import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, LockKeyhole, LogIn, Mail, ShieldCheck } from 'lucide-react';
import { ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { usePageTitle } from '../components/ui';

export function LoginPage() {
  usePageTitle('Вход');
  const { login } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const next = searchParams.get('next') || '';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Заполните email и пароль');
      return;
    }
    setSubmitting(true);
    try {
      const me = await login(email.trim(), password);
      notify(`Добро пожаловать, ${me.fullName.split(' ')[0]}!`, 'success');
      const isStaff = me.role === 'ADMIN' || me.role === 'LAWYER';
      navigate(next || (isStaff ? '/admin' : '/account'));
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.status === 401 ? 'Неверный email или пароль' : err.message);
      } else {
        setError('Не удалось выполнить вход. Попробуйте ещё раз.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-glow" aria-hidden="true" />
      <div className="container auth-wrap">
        <div className="auth-card">
          <span className="eyebrow">
            <LockKeyhole size={15} /> Личный кабинет
          </span>
          <h1>Вход в аккаунт</h1>
          <p className="auth-lead">Черновики, сохранённые документы, экспорт и переписка с юристом — в одном месте.</p>

          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}

          <form className="auth-form" onSubmit={submit} noValidate>
            <label className="form-field">
              <span>Email</span>
              <div className="input-with-icon">
                <Mail size={17} />
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  autoFocus
                />
              </div>
            </label>
            <label className="form-field">
              <span>Пароль</span>
              <div className="input-with-icon">
                <LockKeyhole size={17} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Ваш пароль"
                />
                <button
                  type="button"
                  className="input-icon-btn"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </label>
            <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={submitting}>
              <LogIn size={18} /> {submitting ? 'Входим…' : 'Войти'}
              {!submitting && <ArrowRight size={17} />}
            </button>
          </form>

          <div className="auth-divider">
            <span>Нет аккаунта?</span>
          </div>
          <Link
            to={`/register${next ? `?next=${encodeURIComponent(next)}` : ''}`}
            className="btn btn-secondary btn-block"
          >
            Зарегистрироваться бесплатно
          </Link>

          <p className="auth-note">
            <ShieldCheck size={14} /> Пароль передаётся по защищённому соединению и хранится в виде хеша. Данные
            используются только для работы сервиса.
          </p>
        </div>

        <div className="auth-side">
          <h2>Что доступно в личном кабинете</h2>
          <ul>
            <li>
              <strong>Черновики и готовые документы</strong>
              <span>Шаблоны, копии официальных актов и собственные тексты с автосохранением.</span>
            </li>
            <li>
              <strong>Экспорт в PDF и DOCX</strong>
              <span>Аккуратное оформление на A4, поля, колонтитулы и нумерация страниц.</span>
            </li>
            <li>
              <strong>Бесплатная связь с юристом</strong>
              <span>Задайте вопрос в чате — специалист сервиса ответит и поможет с документом.</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
