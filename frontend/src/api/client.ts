import type {
  AdminOverview,
  ChatDetail,
  ChatSummary,
  DocumentDetail,
  DocumentSearchResponse,
  DocumentStatus,
  DocumentTextResponse,
  FacetItem,
  PublicStats,
  RenderResponse,
  SourceDto,
  SyncLogDto,
  TemplateCard,
  TemplateDetail,
  UserDocumentDetail,
  UserDocumentSummary,
  UserDocumentsSummary,
  UserDto,
} from './types';

const API_BASE = '/api';

export class ApiError extends Error {
  status: number;
  fields?: Record<string, string>;

  constructor(message: string, status: number, fields?: Record<string, string>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fields = fields;
  }
}

type QueryValue = string | number | boolean | null | undefined;

function buildQuery(params?: Record<string, QueryValue>): string {
  if (!params) return '';
  const usp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    usp.set(key, String(value));
  }
  const s = usp.toString();
  return s ? `?${s}` : '';
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { credentials: 'include', ...options, headers });
  } catch {
    throw new ApiError('Не удалось связаться с сервером. Проверьте подключение к сети.', 0);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    const payload = (data || {}) as { message?: string; fields?: Record<string, string> };
    const fallback =
      res.status === 401
        ? 'Требуется авторизация'
        : res.status === 403
          ? 'Недостаточно прав'
          : res.status === 404
            ? 'Не найдено'
            : 'Произошла ошибка. Попробуйте ещё раз.';
    throw new ApiError(payload.message || fallback, res.status, payload.fields);
  }
  return data as T;
}

function jsonBody(body: unknown): RequestInit {
  return { body: JSON.stringify(body) };
}

export function filenameFromDisposition(header: string | null, fallback: string): string {
  if (!header) return fallback;
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (utf8) {
    try {
      return decodeURIComponent(utf8[1]);
    } catch {
      /* ignore */
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(header);
  return plain ? plain[1] : fallback;
}

/** Скачивает файл с сервера (с cookie-сессией) и инициирует сохранение в браузере. */
export async function downloadFile(path: string, fallbackName: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { credentials: 'include' });
  } catch {
    throw new ApiError('Не удалось связаться с сервером. Проверьте подключение к сети.', 0);
  }
  if (!res.ok) {
    let message = 'Не удалось сформировать файл';
    try {
      const data = await res.json();
      if (data && data.message) message = data.message;
    } catch {
      /* ignore */
    }
    throw new ApiError(message, res.status);
  }
  const blob = await res.blob();
  const name = filenameFromDisposition(res.headers.get('Content-Disposition'), fallbackName);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export interface DocumentSearchParams {
  q?: string;
  type?: string;
  block?: string;
  topic?: string;
  authority?: string;
  dateFrom?: string;
  dateTo?: string;
  sort?: string;
  page?: number;
  size?: number;
  live?: boolean;
}

export const api = {
  auth: {
    me: () => request<UserDto>('/auth/me'),
    login: (email: string, password: string) =>
      request<UserDto>('/auth/login', { method: 'POST', ...jsonBody({ email, password }) }),
    register: (fullName: string, email: string, password: string, consent: boolean) =>
      request<UserDto>('/auth/register', { method: 'POST', ...jsonBody({ fullName, email, password, consent }) }),
    logout: () => request<{ ok: boolean }>('/auth/logout', { method: 'POST' }),
    updateProfile: (fullName: string) =>
      request<UserDto>('/auth/profile', { method: 'PUT', ...jsonBody({ fullName }) }),
    changePassword: (currentPassword: string, newPassword: string) =>
      request<{ ok: boolean }>('/auth/password', { method: 'POST', ...jsonBody({ currentPassword, newPassword }) }),
  },
  documents: {
    search: (params: DocumentSearchParams) =>
      request<DocumentSearchResponse>(`/documents${buildQuery({ ...params })}`),
    get: (id: string) => request<DocumentDetail>(`/documents/${id}`),
    text: (id: string) => request<DocumentTextResponse>(`/documents/${id}/text`),
    copy: (id: string) => request<UserDocumentDetail>(`/documents/${id}/copy`, { method: 'POST' }),
    pdfUrl: (id: string) => `${API_BASE}/documents/${id}/pdf`,
  },
  templates: {
    list: (params?: { category?: string; q?: string }) => request<TemplateCard[]>(`/templates${buildQuery({ ...params })}`),
    categories: () => request<{ categories: FacetItem[] }>('/templates/categories'),
    get: (slug: string) => request<TemplateDetail>(`/templates/${encodeURIComponent(slug)}`),
    render: (slug: string, fields: Record<string, string>) =>
      request<RenderResponse>(`/templates/${encodeURIComponent(slug)}/render`, {
        method: 'POST',
        ...jsonBody({ fields }),
      }),
    use: (slug: string) =>
      request<UserDocumentDetail>(`/templates/${encodeURIComponent(slug)}/use`, { method: 'POST' }),
  },
  userDocs: {
    list: (params?: { status?: DocumentStatus | ''; favorite?: boolean; q?: string }) =>
      request<UserDocumentSummary[]>(`/user-documents${buildQuery({ ...params })}`),
    summary: () => request<UserDocumentsSummary>('/user-documents/summary'),
    create: (body?: { title?: string; content?: string }) =>
      request<UserDocumentDetail>('/user-documents', { method: 'POST', ...jsonBody(body || {}) }),
    get: (id: string) => request<UserDocumentDetail>(`/user-documents/${id}`),
    update: (
      id: string,
      body: {
        title?: string;
        content?: string;
        fields?: Record<string, string>;
        status?: DocumentStatus;
        favorite?: boolean;
        manualEdited?: boolean;
      },
    ) => request<UserDocumentDetail>(`/user-documents/${id}`, { method: 'PUT', ...jsonBody(body) }),
    rebuild: (id: string, fields: Record<string, string>) =>
      request<UserDocumentDetail>(`/user-documents/${id}/render`, { method: 'POST', ...jsonBody({ fields }) }),
    favorite: (id: string, favorite: boolean) =>
      request<UserDocumentDetail>(`/user-documents/${id}/favorite`, { method: 'PATCH', ...jsonBody({ favorite }) }),
    remove: (id: string) => request<void>(`/user-documents/${id}`, { method: 'DELETE' }),
  },
  chats: {
    list: (params?: { status?: string; q?: string }) => request<ChatSummary[]>(`/chats${buildQuery({ ...params })}`),
    create: (subject: string, message: string) =>
      request<ChatDetail>('/chats', { method: 'POST', ...jsonBody({ subject, message }) }),
    unreadCount: () => request<{ unread: number }>('/chats/unread-count'),
    get: (id: string) => request<ChatDetail>(`/chats/${id}`),
    send: (id: string, body: string) =>
      request<ChatDetail>(`/chats/${id}/messages`, { method: 'POST', ...jsonBody({ body }) }),
    setStatus: (id: string, status: 'OPEN' | 'CLOSED') =>
      request<ChatDetail>(`/chats/${id}/status`, { method: 'PATCH', ...jsonBody({ status }) }),
  },
  public: {
    stats: () => request<PublicStats>('/stats'),
    sources: () => request<SourceDto[]>('/sources'),
  },
  admin: {
    overview: () => request<AdminOverview>('/admin/overview'),
    sync: () => request<{ started: boolean; message: string }>('/admin/sync', { method: 'POST' }),
    logs: () => request<SyncLogDto[]>('/admin/logs'),
    sources: () => request<SourceDto[]>('/admin/sources'),
  },
};
