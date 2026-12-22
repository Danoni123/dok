import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, Eye, EyeOff, LockKeyhole, Mail, UserPlus, UserRound } from 'lucide-react';
import { ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { usePageTitle } from '../components/ui';

function passwordScore(pw: string): { score: number; label: string } {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-ZА-ЯЁ]/.test(pw) && /[a-zа-яё]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-zА-Яа-яЁё0-9]/.test(pw)) score++;
  if (score <= 1) return { score: 1, label: 'Слабый пароль' };
  if (score === 2) return { score: 2, label: 'Средний пароль' };
  if (score === 3) return { score: 3, label: 'Хороший пароль' };
  return { score: 4, label: 'Надёжный пароль' };
}

export function RegisterPage() {
  usePageTitle('Регистрация');
  const { register } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const next = searchParams.get('next') || '';
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [consent, setConsent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const pwInfo = passwordScore(password);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    const errs: Record<string, string> = {};
    if (fullName.trim().length < 2) errs.fullName = 'Укажите имя и фамилию';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errs.email = 'Введите корректный email';
    if (password.length < 8) errs.password = 'Пароль должен содержать минимум 8 символов';
    if (password !== confirm) errs.confirm = 'Пароли не совпадают';
    if (!consent) errs.consent = 'Необходимо согласие на обработку персональных данных';
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }
    setSubmitting(true);
    try {
      const me = await register(fullName.trim(), email.trim(), password, true);
      notify(`Аккаунт создан. Здравствуйте, ${me.fullName.split(' ')[0]}!`, 'success');
      navigate(next || '/account');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fields && Object.keys(err.fields).length > 0) setFieldErrors(err.fields);
        setError(err.message);
      } else {
        setError('Не удалось завершить регистрацию. Попробуйте ещё раз.');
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
            <UserPlus size={15} /> Новый аккаунт
          </span>
          <h1>Регистрация</h1>
          <p className="auth-lead">Создайте бесплатный аккаунт, чтобы сохранять документы, скачивать их и общаться с юристом.</p>

          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}

          <form className="auth-form" onSubmit={submit} noValidate>
            <label className={`form-field ${fieldErrors.fullName ? 'has-error' : ''}`}>
              <span>Имя и фамилия</span>
              <div className="input-with-icon">
                <UserRound size={17} />
                <input
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Иван Иванов"
                  autoFocus
                />
              </div>
              {fieldErrors.fullName && <em className="field-error">{fieldErrors.fullName}</em>}
            </label>

            <label className={`form-field ${fieldErrors.email ? 'has-error' : ''}`}>
              <span>Email</span>
              <div className="input-with-icon">
                <Mail size={17} />
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                />
              </div>
              {fieldErrors.email && <em className="field-error">{fieldErrors.email}</em>}
            </label>

            <label className={`form-field ${fieldErrors.password ? 'has-error' : ''}`}>
              <span>Пароль</span>
              <div className="input-with-icon">
                <LockKeyhole size={17} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Минимум 8 символов"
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
              {password && (
                <div className={`pw-meter pw-${pwInfo.score}`} aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  <i />
                  <span>{pwInfo.label}</span>
                </div>
              )}
              {fieldErrors.password && <em className="field-error">{fieldErrors.password}</em>}
            </label>

            <label className={`form-field ${fieldErrors.confirm ? 'has-error' : ''}`}>
              <span>Повторите пароль</span>
              <div className="input-with-icon">
                <LockKeyhole size={17} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Ещё раз пароль"
                />
                {confirm && confirm === password && <span className="input-ok"><Check size={16} /></span>}
              </div>
              {fieldErrors.confirm && <em className="field-error">{fieldErrors.confirm}</em>}
            </label>

            <label className={`checkbox-field ${fieldErrors.consent ? 'has-error' : ''}`}>
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span className="checkbox-box">
                <Check size={13} />
              </span>
              <span>
                Я согласен на обработку персональных данных в соответствии с политикой сервиса и принимаю условия
                использования.
              </span>
            </label>
            {fieldErrors.consent && <em className="field-error">{fieldErrors.consent}</em>}

            <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={submitting}>
              <UserPlus size={18} /> {submitting ? 'Создаём аккаунт…' : 'Зарегистрироваться'}
              {!submitting && <ArrowRight size={17} />}
            </button>
          </form>

          <div className="auth-divider">
            <span>Уже есть аккаунт?</span>
          </div>
          <Link to={`/login${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="btn btn-secondary btn-block">
            Войти
          </Link>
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
