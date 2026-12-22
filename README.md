# Документ.ru

Веб-сервис для ООО «Госдокрф»: поиск реальных государственных правовых актов, каталог с фильтрами, шаблоны документов с конструктором, редактор с автосохранением, личный кабинет, экспорт в PDF и DOCX, а также бесплатная связь с юристом через встроенный чат.

Сервис не использует демонстрационные или выдуманные данные: каталог наполняется из официального API портала `publication.pravo.gov.ru`, шаблоны — из курируемого каталога и открытого CC0-репозитория.

---

## Возможности

| Раздел | Что реализовано |
|---|---|
| **Главная** | Живая статистика каталога (число документов, шаблонов, источников, время обновления), поиск по каталогу, популярные темы, быстрые переходы |
| **Каталог** (`/catalog`) | Полнотекстовый поиск (PostgreSQL `tsvector` + `LIKE`), фильтры по типу, разделу портала, теме, органу, датам; сортировка; пагинация; фасеты с количеством; живой поиск на официальном портале (`live=true` — добавляет найденные акты в каталог) |
| **Документ** (`/documents/:id`) | Метаданные акта, ссылка на официальный источник, просмотр официального PDF через backend, извлечение полного текста из PDF (PDFBox) и OCR для сканированных копий, копирование акта в личный редактор |
| **Шаблоны** (`/templates`) | 16 шаблонов: 14 курируемых (договоры, заявления, приказы, доверенности, претензии, иски) + 2 синхронизируемых из открытого репозитория `capysta2016/samozanyaty-docs-templates` (CC0 1.0). Категории, поиск, правовое основание и лицензия, подсветка полей, предпросмотр |
| **Редактор** (`/editor/:id`) | Анкета полей шаблона, сборка текста из шаблона (`{{KEY}}`), ручное редактирование, автосохранение с задержкой ~0,9 с, `Ctrl/Cmd+S`, сохранение перед выгрузкой и при уходе со страницы, пересборка из шаблона, смена статуса «Черновик/Готовый», избранное, экспорт PDF/DOCX, удаление |
| **Личный кабинет** (`/account`) | Сводка по документам, вкладки «Все / Черновики / Готовые / Избранные», поиск по своим документам, избранное, экспорт, удаление, смена имени и пароля |
| **Связь с юристом** (`/lawyer`) | Реальные обращения в чате: пользователь создаёт обращение и переписывается со специалистом; ответы приходят только от сотрудника (роли `ADMIN`/`LAWYER`) через панель `/admin`. Автоответов бота, выдаваемых за юриста, нет. Счётчик непрочитанных в шапке, автообновление переписки |
| **Источники** (`/sources`) | Прозрачный список подключённых источников, статус и время последней синхронизации, число документов, лицензии, описание пайплайна |
| **Админ-панель** (`/admin`) | Доступ только для `ADMIN`/`LAWYER`: сводка, запуск синхронизации вручную, журнал синхронизаций, таблица источников, ответы в обращениях, закрытие/открытие обращений |
| **Авторизация** | Регистрация, вход, выход, сессионная cookie `DOCUMENTRU_SESSION` (HttpOnly, SameSite=Lax), BCrypt-хеширование паролей |

---

## Стек

- **Backend:** Java 21 (сборка на JDK 24), Spring Boot 3.5, Spring Data JPA, Spring Security (сессии), PostgreSQL, Apache PDFBox 3.0.8 (извлечение текста и генерация PDF), Apache POI 5.5.1 (DOCX), Lombok.
- **Frontend:** React 19, TypeScript, Vite 8, React Router 7, `lucide-react`; шрифты Manrope (Variable) и Lora (`@fontsource`), подключены локально.
- **Раздача:** backend отдаёт собранный `frontend/dist` и поддерживает SPA-маршрутизацию (клиентские пути возвращают `index.html`, отсутствующие статические файлы — `404`, `/api/**` не перехватывается).
- **Дизайн:** белый, серый, нежно-зелёный и оливковый; адаптивная вёрстка, плавные переходы, анимации появления, поддержка `prefers-reduced-motion`.

---

## Требования

- JDK 24 (для сборки backend; `mvn` использует `JAVA_HOME`). Для запуска достаточно JDK 21+.
- Maven 3.9+.
- Node.js 20+ и npm.
- PostgreSQL 14+ с базой `documentru` (пользователь и пароль — в `.env`).
- Для OCR сканированных PDF: macOS 11+ (системный Vision) и `swiftc` из Xcode Command Line Tools. На других ОС OCR отключается, при этом текстовый слой PDF (PDFBox) продолжает работать.

---

## Быстрый старт

1. Подготовьте базу данных PostgreSQL (пример):

   ```sql
   CREATE ROLE documentru LOGIN PASSWORD '…';
   CREATE DATABASE documentru OWNER documentru;
   ```

2. Создайте `.env` в корне проекта (см. `.env.example`):

   ```dotenv
   POSTGRES_DB=documentru
   POSTGRES_USER=documentru
   POSTGRES_PASSWORD=…
   ADMIN_EMAIL=admin@example.com
   ADMIN_PASSWORD=…
   COOKIE_SECURE=false
   ```

3. Соберите и запустите:

   ```bash
   ./start.sh --build
   ```

   Сервис будет доступен на **http://localhost:8081** (порт задаётся `SERVER_PORT`). Порт `8080` намеренно не используется по умолчанию.

Другие режимы `start.sh`:

| Команда | Назначение |
|---|---|
| `./start.sh` | Собрать отсутствующее (frontend/dist, jar, OCR-утилиту) и запустить |
| `./start.sh --build` | Принудительно пересобрать frontend и backend (`mvn clean package -DskipTests`), затем запустить |
| `./start.sh --no-build` | Запустить уже собранный jar |
| `./start.sh --dev` | Backend на 8081 + Vite dev-сервер на 5173 (proxy `/api` → `127.0.0.1:8081`) |

При первом запуске с пустой базой автоматически выполняется синхронизация каталога с официальным порталом (около 500 документов по 8 разделам) и синхронизация шаблонов CC0. Дальше синхронизация идёт по расписанию (по умолчанию каждые 6 часов) и может запускаться вручную из `/admin`.

### Деплой на Render

В репозитории есть `Dockerfile` и `render.yaml`. Вариант 1 — **Blueprint**: Render Dashboard → **New → Blueprint** → выбрать репозиторий; база и сервис создадутся и свяжутся автоматически, останется задать `ADMIN_EMAIL` и `ADMIN_PASSWORD`.

Вариант 2 — **вручную**: Web Service с `Language: Docker`, `Root Directory` пустой, `Dockerfile Path: ./Dockerfile`, Build Command и Start Command не заполняются. Затем в **Environment** сервиса добавить:

| Ключ | Значение |
|---|---|
| `DATABASE_URL` | Internal Database URL из созданной базы Render (или отдельные `DB_HOST`, `DB_PORT=5432`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `DB_PARAMS=?sslmode=require`) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Учётная запись администратора |
| `COOKIE_SECURE` | `true` |
| `OCR_ENABLED` | `false` (на Linux OCR Apple Vision недоступен) |

`SERVER_PORT` задавать не нужно: Render передаёт порт в `PORT`, а `Dockerfile` подставляет его в `--server.port`. Без `DATABASE_URL` и `DB_HOST` приложение пытается подключиться к `localhost:5432` и завершается с ошибкой `Connection to localhost:5432 refused`.

---

## Переменные окружения

`application.yml` читает `.env` из корня проекта или из каталога `backend/`.

| Переменная | По умолчанию | Назначение |
|---|---|---|
| `DATABASE_URL` | — | Альтернатива `DB_*`: одна строка подключения `postgresql://user:pass@host:port/db` (например, Internal Database URL из Render). Используется, только если не задан `DB_HOST` |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | `documentru` | Параметры подключения к PostgreSQL |
| `DB_HOST`, `DB_PORT` | `localhost`, `5432` | Хост и порт БД |
| `SERVER_PORT` | `8081` | Порт backend |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | — | Учётная запись администратора: создаётся или обновляется при старте |
| `COOKIE_SECURE` | `false` | Установить `true` при работе за HTTPS |
| `SYNC_INTERVAL_MS` | `21600000` | Интервал плановой синхронизации (6 ч) |
| `SYNC_INITIAL_DELAY_MS` | `20000` | Задержка первой синхронизации после старта |
| `PRAVO_API_BASE` | `http://publication.pravo.gov.ru` | Базовый адрес официального портала |
| `FRONTEND_DIST` | `../frontend/dist` | Каталог со сборкой frontend (относительно `backend/`) |
| `OCR_ENABLED` | `true` | Включить OCR сканированных PDF |
| `OCR_BINARY` | — | Путь к готовой OCR-утилите (по умолчанию ищется `backend/tools/ocr`, затем компилируется из `resources/ocr/ocr.swift`) |
| `OCR_MAX_PAGES` | `8` | Максимум страниц, распознаваемых для одного документа |
| `OCR_TIMEOUT_SECONDS` | `180` | Таймаут OCR на документ |

---

## Источники данных

### 1. Официальное опубликование правовых актов

- Базовый URL: `http://publication.pravo.gov.ru/api` (используется HTTP/1.1 — HTTPS на портале нестабилен).
- При синхронизации обходятся 8 разделов: `president`, `government`, `assembly`, `federal_authorities`, `court`, `subjects`, `international`, `un_securitycouncil`.
- Сохраняются официальные метаданные: номер опубликования, тип, заголовок, орган, номер, даты, ссылка на источник и PDF, число страниц, размер, регистрация в Минюсте, темы.
- Повторная синхронизация обновляет записи по номеру опубликования (без дублей).
- **Живой поиск**: при включённом переключателе в каталоге (запрос от 3 символов) сервис дополнительно запрашивает официальный портал по названию и сохраняет найденные документы в каталог.
- **Полный текст**: при открытии текста документа сервис скачивает официальный PDF, извлекает текстовый слой через PDFBox; если слой отсутствует (сканированная копия), запускается OCR (macOS Vision) для первых `OCR_MAX_PAGES` страниц. Результат кэшируется в `legal_documents.full_text`.
- **PDF** документа проксируется через `/api/documents/{id}/pdf` и всегда доступен для скачивания.

### 2. Шаблоны

- `backend/src/main/resources/templates/catalog.json` — 14 курируемых шаблонов с полями, правовым основанием и подсказками.
- Репозиторий `capysta2016/samozanyaty-docs-templates` (CC0 1.0): `contracts/uslug.md` и `acts/vypolnennyh-rabot.md`. Содержимое синхронизируется с GitHub Raw при старте и по расписанию; поля шаблонов выводятся из плейсхолдеров `{{KEY}}`.
- Формат шаблонов: обычный текст с плейсхолдерами `{{KEY}}`; поля описаны в JSON (`text`, `textarea`, `date`, `number`, `select`; для дат поддерживается `defaultValue: "today"` и вывод в формате `dd.MM.yyyy`).

---

## Как устроен проект

```
.
├── start.sh                     # сборка и запуск
├── .env.example                 # шаблон настроек
├── backend/
│   ├── pom.xml
│   ├── tools/ocr                # собранная OCR-утилита (macOS arm64); при отсутствии собирается из исходника
│   └── src/main/
│       ├── java/ru/gosdokrf/documentru/
│       │   ├── config/          # SecurityConfig, WebConfig (SPA), DataInitializer, SpaController
│       │   ├── model/           # JPA-сущности
│       │   ├── repo/            # репозитории Spring Data
│       │   ├── service/         # Auth, Document, Ingestion, Ocr, Export, Template, UserDocument, Chat, Stats
│       │   └── web/             # REST-контроллеры и обработка ошибок
│       └── resources/
│           ├── application.yml
│           ├── fonts/           # PT Sans (OFL) для PDF
│           ├── ocr/ocr.swift    # исходник OCR-утилиты (PDFKit + Vision)
│           └── templates/catalog.json
└── frontend/
    ├── vite.config.ts           # proxy /api → 127.0.0.1:8081
    └── src/
        ├── api/                 # типы DTO и fetch-клиент
        ├── components/          # Layout, карточки, UI-примитивы
        ├── context/             # AuthContext, ToastContext
        ├── lib/                 # форматирование дат, чисел, подписей
        ├── pages/               # 14 страниц
        └── styles/              # дизайн-система по разделам
```

### Экспорт документов

- **PDF** — PDFBox, шрифты PT Sans (Regular/Bold/Italic) с кириллицей, A4, автоматический перенос строк и разбиение на страницы, нижний колонтитул с нумерацией.
- **DOCX** — Apache POI (XWPF), A4, поля страницы, Times New Roman 12 pt, нижний колонтитул с полем `PAGE`.

---

## Основные эндпоинты API

Публичные:

- `GET /api/health`, `GET /api/stats`, `GET /api/sources`
- `GET /api/documents` — поиск и фильтры (`q`, `type`, `block`, `topic`, `authority`, `dateFrom`, `dateTo`, `sort`, `page`, `size`, `live`)
- `GET /api/documents/{id}`, `/text`, `/pdf`
- `GET /api/templates`, `/categories`, `/{slug}`, `POST /api/templates/{slug}/render`
- `POST /api/auth/register`, `/login`, `/logout`, `GET /api/auth/me`, `PUT /api/auth/profile`, `POST /api/auth/password`

Требуют входа:

- `POST /api/documents/{id}/copy` — копия официального акта в личный кабинет
- `POST /api/templates/{slug}/use` — создать документ по шаблону
- `GET/POST /api/user-documents`, `GET/PUT/DELETE /api/user-documents/{id}`, `POST /{id}/render`, `PATCH /{id}/favorite`, `GET /{id}/export/{pdf|docx}`
- `GET/POST /api/chats`, `GET /api/chats/unread-count`, `GET /api/chats/{id}`, `POST /api/chats/{id}/messages`, `PATCH /api/chats/{id}/status`

Только `ADMIN`/`LAWYER`:

- `GET /api/admin/overview`, `POST /api/admin/sync`, `GET /api/admin/logs`, `GET /api/admin/sources`

---

## Безопасность и доступ

- Сессионная аутентификация: cookie `DOCUMENTRU_SESSION` (HttpOnly, SameSite=Lax, `Secure` при `COOKIE_SECURE=true`), CSRF-токены не требуются для same-site JSON-запросов.
- Пароли хранятся только в виде BCrypt-хешей; минимальная длина пароля — 8 символов.
- Администратор создаётся/обновляется при старте из `ADMIN_EMAIL` и `ADMIN_PASSWORD`.
- Пользователь видит и редактирует только свои документы и свои обращения; обращения доступны сотрудникам в `/admin`; закрытое обращение автоматически открывается при новом сообщении пользователя.
- Ошибки API возвращаются в едином JSON-формате `{"message": "…"}` без стектрейсов.

---

## Разработка

```bash
# терминал 1: backend на 8081
./start.sh --no-build

# терминал 2: Vite dev-сервер на 5173 с proxy /api → 127.0.0.1:8081
cd frontend && npm run dev
```

или одной командой: `./start.sh --dev`.

Пересборка backend вручную:

```bash
cd backend
JAVA_HOME=/Library/Java/JavaVirtualMachines/jdk-24.jdk/Contents/Home mvn -q clean package -DskipTests
```

> Важно: для сборки нужен именно JDK 24 и обязательно `clean package` (инкрементальная сборка может дать повреждённый jar, а на JDK 27 Lombok падает с `ExceptionInInitializerError: EndPosTable`).

Пересборка OCR-утилиты (если `backend/tools/ocr` отсутствует или нужна другая архитектура):

```bash
swiftc -O backend/src/main/resources/ocr/ocr.swift -o backend/tools/ocr
```

---

## Примечания

- Тексты нормативных актов публикуются без изменений; копия для редактирования создаётся отдельно в личном кабинете пользователя и не является официальным документом.
- Материалы сервиса носят информационно-справочный характер и не являются юридической консультацией.
- Живой поиск и загрузка текста зависят от доступности `publication.pravo.gov.ru`; при недоступности портала уже загруженные документы остаются в каталоге, а пользователь видит понятное сообщение об ошибке.
