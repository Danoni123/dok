import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  Database,
  ExternalLink,
  FileText,
  Globe2,
  RefreshCw,
  Server,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react';
import { api } from '../api/client';
import type { PublicStats, SourceDto } from '../api/types';
import { Reveal } from '../components/Reveal';
import { ErrorState, Skeleton, usePageTitle } from '../components/ui';
import { countLabel, formatDateTime, formatRelative, statusLabel } from '../lib/format';

function sourceTypeLabel(type?: string | null): string {
  switch (type) {
    case 'OFFICIAL_API':
      return 'Официальный API';
    case 'OPEN_DATA':
      return 'Открытые данные';
    case 'OPEN_REPOSITORY':
      return 'Открытый репозиторий';
    default:
      return type || 'Источник';
  }
}

export function SourcesPage() {
  usePageTitle('Источники и обновления');
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [sources, setSources] = useState<SourceDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [statsRes, sourcesRes] = await Promise.allSettled([api.public.stats(), api.public.sources()]);
    if (statsRes.status === 'fulfilled') setStats(statsRes.value);
    if (sourcesRes.status === 'fulfilled') setSources(sourcesRes.value);
    if (statsRes.status === 'rejected' && sourcesRes.status === 'rejected') {
      setError('Не удалось получить сведения об источниках');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load, tick]);

  return (
    <div className="container page sources-page">
      <div className="page-head">
        <div>
          <span className="section-kicker">Прозрачность данных</span>
          <h1>Источники и обновления</h1>
          <p className="page-lead">
            «Документ.ru» не использует демонстрационные или выдуманные документы. Каталог формируется из официального
            API государственного портала опубликования правовых актов, а шаблоны — из проверенных форм и открытого
            репозитория с лицензией CC0.
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={() => setTick((t) => t + 1)} disabled={loading}>
          <RefreshCw size={16} className={loading ? 'spin' : ''} /> Обновить данные
        </button>
      </div>

      {error && <ErrorState message={error} onRetry={() => setTick((t) => t + 1)} />}

      <div className="stats-cards">
        {loading && !stats ? (
          [0, 1, 2, 3].map((i) => (
            <div key={i} className="stat-card skeleton-card">
              <Skeleton style={{ width: '55%', height: 30 }} />
              <Skeleton style={{ width: '80%', height: 16, marginTop: 12 }} />
            </div>
          ))
        ) : stats ? (
          <>
            <div className="stat-card">
              <span className="stat-card-icon">
                <Database size={20} />
              </span>
              <strong>{countLabel(stats.documents, 'документ', 'документа', 'документов')}</strong>
              <span>в каталоге официальных актов</span>
            </div>
            <div className="stat-card">
              <span className="stat-card-icon">
                <Clock3 size={20} />
              </span>
              <strong>{countLabel(stats.documentsToday, 'акт', 'акта', 'актов')} сегодня</strong>
              <span>{countLabel(stats.documentsThisMonth, 'акт', 'акта', 'актов')} за текущий месяц</span>
            </div>
            <div className="stat-card">
              <span className="stat-card-icon">
                <FileText size={20} />
              </span>
              <strong>{countLabel(stats.templates, 'шаблон', 'шаблона', 'шаблонов')}</strong>
              <span>использованы {stats.templatesUsed} раз</span>
            </div>
            <div className="stat-card">
              <span className="stat-card-icon">
                <RefreshCw size={20} />
              </span>
              <strong>{stats.lastSyncAt ? formatRelative(stats.lastSyncAt) : '—'}</strong>
              <span>
                последнее обновление ·{' '}
                <em className={`sync-status sync-${(stats.lastSyncStatus || 'none').toLowerCase()}`}>
                  {statusLabel(stats.lastSyncStatus)}
                </em>
              </span>
            </div>
          </>
        ) : null}
      </div>

      <section className="sources-section">
        <Reveal>
          <div className="section-head-sm">
            <h2>
              <Server size={20} /> Подключённые источники
            </h2>
            <p>
              Состояние каждого источника обновляется после каждой синхронизации. Если внешний сервис временно
              недоступен, в каталоге сохраняются ранее загруженные документы.
            </p>
          </div>
        </Reveal>

        {loading && sources.length === 0 && (
          <div className="sources-grid">
            {[0, 1].map((i) => (
              <div key={i} className="skeleton-card">
                <Skeleton style={{ width: '45%', height: 24 }} />
                <Skeleton style={{ width: '100%', height: 16, marginTop: 14 }} />
                <Skeleton style={{ width: '80%', height: 16, marginTop: 8 }} />
                <Skeleton style={{ width: '60%', height: 16, marginTop: 16 }} />
              </div>
            ))}
          </div>
        )}

        {!loading && sources.length === 0 && !error && (
          <div className="notice notice-info">Источники ещё не зарегистрированы.</div>
        )}

        <div className="sources-grid">
          {sources.map((s, i) => {
            const ok = s.lastStatus === 'SUCCESS';
            const warn = s.lastStatus === 'PARTIAL' || s.lastStatus === 'RUNNING';
            return (
              <Reveal key={s.id} delay={i * 70}>
                <article className="source-card">
                  <div className="source-card-head">
                    <div>
                      <span className="badge badge-soft">{sourceTypeLabel(s.type)}</span>
                      <h3>{s.name}</h3>
                    </div>
                    <span
                      className={`source-status ${ok ? 'is-ok' : warn ? 'is-warn' : s.lastStatus ? 'is-err' : 'is-idle'}`}
                      title={statusLabel(s.lastStatus)}
                    >
                      {ok ? <CheckCircle2 size={16} /> : warn ? <RefreshCw size={16} /> : <TriangleAlert size={16} />}
                      {statusLabel(s.lastStatus)}
                    </span>
                  </div>
                  {s.description && <p className="source-desc">{s.description}</p>}
                  <dl className="source-facts">
                    <div>
                      <dt>Документов в каталоге</dt>
                      <dd>{countLabel(s.documentCount, 'документ', 'документа', 'документов')}</dd>
                    </div>
                    <div>
                      <dt>Последняя синхронизация</dt>
                      <dd>{s.lastSyncedAt ? formatDateTime(s.lastSyncedAt) : 'ещё не выполнялась'}</dd>
                    </div>
                    <div>
                      <dt>Лицензия</dt>
                      <dd>{s.license || '—'}</dd>
                    </div>
                  </dl>
                  {s.lastMessage && <p className="source-message">{s.lastMessage}</p>}
                  <div className="source-card-foot">
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
                      <ExternalLink size={15} /> Открыть источник
                    </a>
                    <code>{s.code}</code>
                  </div>
                </article>
              </Reveal>
            );
          })}
        </div>
      </section>

      <section className="sources-section">
        <Reveal>
          <div className="section-head-sm">
            <h2>
              <Globe2 size={20} /> Как устроено наполнение каталога
            </h2>
          </div>
        </Reveal>
        <div className="steps-grid pipeline-grid">
          {[
            {
              icon: Globe2,
              title: 'Запрос к официальному API',
              text: 'Сервис обращается к API publication.pravo.gov.ru и получает акты по разделам: Президент РФ, Правительство РФ, Федеральное Собрание, федеральные органы власти, Конституционный Суд РФ, региональные акты, международные договоры и Совет Безопасности ООН.',
            },
            {
              icon: ShieldCheck,
              title: 'Сохранение метаданных',
              text: 'Каждый документ сохраняется с официальным номером опубликования, типом, органом, датой, номером, ссылкой на источник и темой. Повторная синхронизация обновляет существующие записи без дублей.',
            },
            {
              icon: FileText,
              title: 'Полный текст из официального PDF',
              text: 'Когда вы открываете документ, сервис загружает официальный PDF с портала и извлекает из него текст, а для сканированных копий автоматически запускает распознавание (OCR). Результат кэшируется, чтобы следующие открытия были мгновенными. Оригинал PDF всегда доступен для скачивания.',
            },
            {
              icon: RefreshCw,
              title: 'Автоматическое расписание',
              text: 'Синхронизация запускается при старте сервиса (если база пуста) и далее по расписанию. Время и статус последнего обновления видны на этой странице, а журнал запусков доступен в панели администратора.',
            },
          ].map((step, i) => (
            <Reveal key={step.title} delay={i * 70}>
              <div className="step-card pipeline-card">
                <span className="step-icon">
                  <step.icon size={22} />
                </span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="sources-section">
        <Reveal>
          <div className="section-head-sm">
            <h2>
              <ShieldCheck size={20} /> Принципы работы с данными
            </h2>
          </div>
        </Reveal>
        <div className="principles-grid">
          <div className="principle-card">
            <strong>Только реальные источники</strong>
            <p>Никаких выдуманных документов, фиктивных номеров и тестовых записей в каталоге.</p>
          </div>
          <div className="principle-card">
            <strong>Оригинал всегда рядом</strong>
            <p>У каждого акта есть ссылка на страницу официального портала и оригинальный PDF.</p>
          </div>
          <div className="principle-card">
            <strong>Тексты не искажаются</strong>
            <p>Метаданные и текст документа передаются без изменений. Копия для редактирования создаётся отдельно в личном кабинете.</p>
          </div>
          <div className="principle-card">
            <strong>Прозрачные шаблоны</strong>
            <p>У каждого шаблона указано правовое основание, источник и лицензия. Открытые шаблоны CC0 обновляются автоматически.</p>
          </div>
        </div>
      </section>

      <Reveal>
        <div className="cta-band cta-band-inline">
          <div className="cta-copy">
            <span className="eyebrow eyebrow-light">
              <Database size={15} /> Каталог уже доступен
            </span>
            <h2>Найдите нужный правовой акт прямо сейчас</h2>
            <p>Поиск по названию, номеру, органу и тексту — с фильтрами по типу, разделу, теме и дате.</p>
          </div>
          <div className="cta-actions">
            <Link to="/catalog" className="btn btn-light">
              Открыть каталог <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </Reveal>
    </div>
  );
}
