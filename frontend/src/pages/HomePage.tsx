import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpenText,
  CalendarClock,
  Download,
  FileText,
  Landmark,
  MessageCircle,
  RefreshCw,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { api } from '../api/client';
import type { DocumentCard as DocCardType, FacetItem, PublicStats, TemplateCard as TemplateCardType } from '../api/types';
import { DocumentCard, TemplateCard } from '../components/cards';
import { Reveal } from '../components/Reveal';
import { Skeleton } from '../components/ui';
import { countLabel, formatRelative } from '../lib/format';

const QUICK_TOPICS = [
  'Налоги и сборы',
  'Труд и занятость',
  'Жильё и ЖКХ',
  'Семья и дети',
  'Бизнес и закупки',
  'Цифровые технологии',
];

export function HomePage() {
  useEffect(() => {
    document.title = 'Документ.ru — правовые документы и шаблоны онлайн';
  }, []);
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [latest, setLatest] = useState<DocCardType[]>([]);
  const [templates, setTemplates] = useState<TemplateCardType[]>([]);
  const [topics, setTopics] = useState<FacetItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [statsRes, docsRes, templatesRes] = await Promise.allSettled([
        api.public.stats(),
        api.documents.search({ size: 6 }),
        api.templates.list(),
      ]);
      if (cancelled) return;
      let anyOk = false;
      if (statsRes.status === 'fulfilled') {
        setStats(statsRes.value);
        anyOk = true;
      }
      if (docsRes.status === 'fulfilled') {
        setLatest(docsRes.value.content);
        setTopics(docsRes.value.facets.topics);
        anyOk = true;
      }
      if (templatesRes.status === 'fulfilled') {
        setTemplates(templatesRes.value);
        anyOk = true;
      }
      setFailed(!anyOk);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const query = q.trim();
    navigate(query ? `/catalog?q=${encodeURIComponent(query)}` : '/catalog');
  };

  const topicSet = new Set(topics.map((t) => t.value));
  const quickTopics = QUICK_TOPICS.filter((t) => topicSet.size === 0 || topicSet.has(t));
  const popularTemplates = templates.slice(0, 4);

  return (
    <>
      {/* ================= HERO ================= */}
      <section className="hero">
        <div className="hero-glow hero-glow-1" aria-hidden="true" />
        <div className="hero-glow hero-glow-2" aria-hidden="true" />
        <div className="container hero-grid">
          <div className="hero-copy">
            <Reveal>
              <span className="eyebrow">
                <ShieldCheck size={15} /> Официальные источники · реальные данные
              </span>
            </Reveal>
            <Reveal delay={80}>
              <h1>
                Правовые документы <em>без лишних</em> сложностей
              </h1>
            </Reveal>
            <Reveal delay={160}>
              <p className="hero-lead">
                Ищите действующие акты на официальном портале, заполняйте проверенные шаблоны, скачивайте готовые
                документы в PDF и DOCX — и задавайте вопросы юристу бесплатно.
              </p>
            </Reveal>
            <Reveal delay={220}>
              <form className="hero-search" onSubmit={submitSearch} role="search">
                <Search size={20} aria-hidden="true" />
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Например: самозанятые, ипотека, УСН, отпуск…"
                  aria-label="Поиск по каталогу документов"
                />
                <button type="submit" className="btn btn-primary">
                  Найти документ
                </button>
              </form>
            </Reveal>
            {quickTopics.length > 0 && (
              <Reveal delay={280}>
                <div className="hero-topics">
                  <span>Популярные темы:</span>
                  {quickTopics.map((t) => (
                    <Link key={t} to={`/catalog?topic=${encodeURIComponent(t)}`} className="chip">
                      {t}
                    </Link>
                  ))}
                </div>
              </Reveal>
            )}
          </div>

          <Reveal delay={180} className="hero-visual">
            <div className="paper-scene" aria-hidden="true">
              <div className="paper-sheet paper-back" />
              <div className="paper-sheet paper-front">
                <div className="paper-stamp">
                  <ShieldCheck size={14} /> Официальный источник
                </div>
                <div className="paper-title">ДОГОВОР ОКАЗАНИЯ УСЛУГ</div>
                <div className="paper-subtitle">№ 01/2026 · г. Москва</div>
                <div className="paper-line w-100" />
                <div className="paper-line w-92" />
                <div className="paper-line w-96" />
                <div className="paper-line w-70" />
                <div className="paper-gap" />
                <div className="paper-line w-100" />
                <div className="paper-line w-88" />
                <div className="paper-line w-94" />
                <div className="paper-line w-60" />
                <div className="paper-sign">
                  <span>Исполнитель</span>
                  <i />
                  <span>Заказчик</span>
                </div>
              </div>
              <div className="float-chip float-chip-1">
                <FileText size={15} /> 16 шаблонов
              </div>
              <div className="float-chip float-chip-2">
                <Download size={15} /> PDF и DOCX
              </div>
              <div className="float-chip float-chip-3">
                <Scale size={15} /> помощь юриста
              </div>
            </div>
          </Reveal>
        </div>

        <div className="container">
          <Reveal delay={120}>
            <div className="stats-strip">
              <div className="stat-item">
                <span className="stat-value">{stats ? countLabel(stats.documents, 'документ', 'документа', 'документов') : '—'}</span>
                <span className="stat-label">
                  <Landmark size={14} /> в каталоге официальных актов
                </span>
              </div>
              <div className="stat-item">
                <span className="stat-value">{stats ? `${stats.templates} шаблонов` : '—'}</span>
                <span className="stat-label">
                  <FileText size={14} /> с подсказками и автопроверкой полей
                </span>
              </div>
              <div className="stat-item">
                <span className="stat-value">{stats ? countLabel(stats.sources, 'источник', 'источника', 'источников') : '—'}</span>
                <span className="stat-label">
                  <ShieldCheck size={14} /> подключено и обновляется автоматически
                </span>
              </div>
              <div className="stat-item">
                <span className="stat-value stat-value-sm">
                  {stats?.lastSyncAt ? formatRelative(stats.lastSyncAt) : '—'}
                </span>
                <span className="stat-label">
                  <RefreshCw size={14} /> последнее обновление каталога
                </span>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {failed && (
        <div className="container">
          <div className="notice notice-warn">
            Не удалось получить данные с сервера. Проверьте, что backend запущен, и обновите страницу.
          </div>
        </div>
      )}

      {/* ================= FEATURES ================= */}
      <section className="section">
        <div className="container">
          <Reveal>
            <div className="section-head">
              <span className="section-kicker">Возможности</span>
              <h2>Всё для документа — в одном рабочем пространстве</h2>
              <p>
                Сервис объединяет официальный каталог правовых актов, редактор шаблонов с автосохранением и прямую связь
                с юристом.
              </p>
            </div>
          </Reveal>
          <div className="feature-grid">
            <Reveal delay={0}>
              <Link to="/catalog" className="feature-card">
                <span className="feature-icon">
                  <BookOpenText size={22} />
                </span>
                <h3>Официальный каталог</h3>
                <p>
                  Законы, указы, постановления, приказы и судебные акты с портала publication.pravo.gov.ru. Поиск по
                  тексту, фильтры по типу, органу и дате, полный текст из официального PDF.
                </p>
                <span className="feature-link">
                  Перейти в каталог <ArrowRight size={16} />
                </span>
              </Link>
            </Reveal>
            <Reveal delay={80}>
              <Link to="/templates" className="feature-card">
                <span className="feature-icon">
                  <Sparkles size={22} />
                </span>
                <h3>Конструктор документов</h3>
                <p>
                  Договоры, заявления, приказы, доверенности и иски. Заполните поля — текст соберётся сам. Ручные правки
                  сохраняются автоматически.
                </p>
                <span className="feature-link">
                  Выбрать шаблон <ArrowRight size={16} />
                </span>
              </Link>
            </Reveal>
            <Reveal delay={160}>
              <Link to="/account" className="feature-card">
                <span className="feature-icon">
                  <Download size={22} />
                </span>
                <h3>Экспорт PDF и DOCX</h3>
                <p>
                  Готовый документ — в аккуратном оформлении: шрифты PT Sans или Times New Roman, поля, колонтитулы и
                  нумерация страниц. Скачивание в один клик.
                </p>
                <span className="feature-link">
                  Личный кабинет <ArrowRight size={16} />
                </span>
              </Link>
            </Reveal>
            <Reveal delay={240}>
              <Link to="/lawyer" className="feature-card">
                <span className="feature-icon">
                  <Scale size={22} />
                </span>
                <h3>Бесплатная связь с юристом</h3>
                <p>
                  Опишите ситуацию в чате — с вами на связи реальный специалист сервиса. История обращений сохраняется в
                  личном кабинете.
                </p>
                <span className="feature-link">
                  Задать вопрос <ArrowRight size={16} />
                </span>
              </Link>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ================= LATEST DOCUMENTS ================= */}
      <section className="section section-soft">
        <div className="container">
          <Reveal>
            <div className="section-head section-head-row">
              <div>
                <span className="section-kicker">Каталог</span>
                <h2>Последние официальные акты</h2>
                <p>Документы, недавно опубликованные на официальном портале и уже доступные в каталоге.</p>
              </div>
              <Link to="/catalog" className="btn btn-secondary">
                Весь каталог <ArrowRight size={16} />
              </Link>
            </div>
          </Reveal>
          {loading ? (
            <div className="docs-grid">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="skeleton-card">
                  <Skeleton style={{ width: '30%', height: 22 }} />
                  <Skeleton style={{ width: '90%', height: 24, marginTop: 16 }} />
                  <Skeleton style={{ width: '70%', height: 24, marginTop: 8 }} />
                  <Skeleton style={{ width: '100%', height: 16, marginTop: 18 }} />
                  <Skeleton style={{ width: '85%', height: 16, marginTop: 8 }} />
                </div>
              ))}
            </div>
          ) : latest.length > 0 ? (
            <div className="docs-grid">
              {latest.map((doc, i) => (
                <Reveal key={doc.id} delay={i * 60}>
                  <DocumentCard doc={doc} />
                </Reveal>
              ))}
            </div>
          ) : (
            <div className="notice notice-info">
              Каталог наполняется: первая синхронизация с официальным порталом занимает около минуты. Загляните через
              пару минут или запустите поиск по официальному порталу в каталоге.
            </div>
          )}
          <Reveal>
            <div className="section-foot">
              <CalendarClock size={16} />
              {stats?.lastSyncStatus && (
                <span>
                  Статус последней синхронизации: <strong>{stats.lastSyncStatus === 'SUCCESS' ? 'успешно' : stats.lastSyncStatus === 'PARTIAL' ? 'частично' : stats.lastSyncStatus === 'FAILED' ? 'ошибка' : stats.lastSyncStatus}</strong>
                  {stats.lastSyncAt ? ` · ${formatRelative(stats.lastSyncAt)}` : ''}
                </span>
              )}
            </div>
          </Reveal>
        </div>
      </section>

      {/* ================= TEMPLATES ================= */}
      <section className="section">
        <div className="container">
          <Reveal>
            <div className="section-head section-head-row">
              <div>
                <span className="section-kicker">Шаблоны</span>
                <h2>Популярные шаблоны документов</h2>
                <p>Составлены по нормам ГК, ТК, НК, ГПК и УПК РФ. Два шаблона синхронизируются с открытым CC0-репозиторием.</p>
              </div>
              <Link to="/templates" className="btn btn-secondary">
                Все шаблоны <ArrowRight size={16} />
              </Link>
            </div>
          </Reveal>
          {loading ? (
            <div className="templates-grid">
              {[0, 1, 2].map((i) => (
                <div key={i} className="skeleton-card">
                  <Skeleton style={{ width: '35%', height: 22 }} />
                  <Skeleton style={{ width: '85%', height: 24, marginTop: 16 }} />
                  <Skeleton style={{ width: '100%', height: 16, marginTop: 18 }} />
                  <Skeleton style={{ width: '92%', height: 16, marginTop: 8 }} />
                  <Skeleton style={{ width: '55%', height: 16, marginTop: 8 }} />
                </div>
              ))}
            </div>
          ) : (
            <div className="templates-grid templates-grid-2">
              {(popularTemplates.length > 0 ? popularTemplates : []).map((t, i) => (
                <Reveal key={t.slug} delay={i * 70}>
                  <TemplateCard template={t} />
                </Reveal>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ================= HOW IT WORKS ================= */}
      <section className="section section-soft">
        <div className="container">
          <Reveal>
            <div className="section-head">
              <span className="section-kicker">Как это работает</span>
              <h2>От вопроса до готового документа — три шага</h2>
            </div>
          </Reveal>
          <div className="steps-grid">
            {[
              {
                icon: BookOpenText,
                title: 'Найдите основу',
                text: 'Выберите шаблон в каталоге или найдите официальный акт и скопируйте его для редактирования.',
              },
              {
                icon: FileText,
                title: 'Заполните и отредактируйте',
                text: 'Ответьте на вопросы анкеты — документ соберётся автоматически. Текст можно править вручную, изменения сохраняются сами.',
              },
              {
                icon: Download,
                title: 'Скачайте или уточните',
                text: 'Экспортируйте документ в PDF или DOCX. Если остались вопросы — напишите юристу в чат бесплатно.',
              },
            ].map((step, i) => (
              <Reveal key={step.title} delay={i * 90}>
                <div className="step-card">
                  <span className="step-number">0{i + 1}</span>
                  <span className="step-icon">
                    <step.icon size={22} />
                  </span>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ================= CTA ================= */}
      <section className="section">
        <div className="container">
          <Reveal>
            <div className="cta-band">
              <div className="cta-glow" aria-hidden="true" />
              <div className="cta-copy">
                <span className="eyebrow eyebrow-light">
                  <MessageCircle size={15} /> Бесплатная помощь
                </span>
                <h2>Не уверены, какой документ нужен и как его заполнить?</h2>
                <p>
                  Напишите юристу сервиса. Опишите ситуацию своими словами, при необходимости приложите детали — специалист
                  подскажет порядок действий и поможет с формулировками.
                </p>
              </div>
              <div className="cta-actions">
                <Link to="/lawyer" className="btn btn-light">
                  Задать вопрос юристу <ArrowRight size={16} />
                </Link>
                <Link to="/templates" className="btn btn-outline-light">
                  Смотреть шаблоны
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
