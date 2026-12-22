const MONTHS_GEN = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];

export function plural(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return many;
  if (last > 1 && last < 5) return few;
  if (last === 1) return one;
  return many;
}

export function countLabel(n: number, one: string, few: string, many: string): string {
  return `${formatNumber(n)} ${plural(n, one, few, many)}`;
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('ru-RU').format(n);
}

/** Дата в формате ДД.ММ.ГГГГ (для ISO-строки LocalDate). */
export function formatDate(value?: string | null): string {
  if (!value) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (m) return `${m[3]}.${m[2]}.${m[1]}`;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('ru-RU');
}

/** Длинная дата: 22 декабря 2026 г. */
export function formatLongDate(value?: string | null): string {
  if (!value) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (m) {
    const day = Number(m[3]);
    const month = MONTHS_GEN[Number(m[2]) - 1];
    return `${day} ${month} ${m[1]} г.`;
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return `${d.getDate()} ${MONTHS_GEN[d.getMonth()]} ${d.getFullYear()} г.`;
}

/** Дата и время: 22.12.2026, 14:05 */
export function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  const date = d.toLocaleDateString('ru-RU');
  const time = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  return `${date}, ${time}`;
}

export function formatTime(value?: string | null): string {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

/** Относительное время: «сегодня, 14:05», «вчера, 09:30», иначе дата. */
export function formatRelative(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const t = d.getTime();
  const time = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  if (t >= startOfToday) return `сегодня, ${time}`;
  if (t >= startOfToday - 86400000) return `вчера, ${time}`;
  if (d.getFullYear() === now.getFullYear()) {
    return `${d.getDate()} ${MONTHS_GEN[d.getMonth()]}, ${time}`;
  }
  return d.toLocaleDateString('ru-RU');
}

export function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

export function formatDuration(ms?: number | null): string {
  if (ms === undefined || ms === null || ms < 0) return '—';
  if (ms < 1000) return `${ms} мс`;
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1).replace('.', ',')} с`;
  const m = Math.floor(s / 60);
  const rest = Math.round(s % 60);
  return `${m} мин ${rest} с`;
}

export function initials(name?: string | null): string {
  if (!name) return 'П';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'П';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0].slice(0, 1) + parts[1].slice(0, 1)).toUpperCase();
}

export function roleLabel(role?: string | null): string {
  if (role === 'ADMIN') return 'Администратор';
  if (role === 'LAWYER') return 'Юрист';
  return 'Пользователь';
}

export function statusLabel(status?: string | null): string {
  if (status === 'SUCCESS') return 'Успешно';
  if (status === 'PARTIAL') return 'Частично';
  if (status === 'FAILED') return 'Ошибка';
  if (status === 'RUNNING') return 'Выполняется';
  return 'Нет данных';
}

export function triggerLabel(trigger?: string | null): string {
  if (trigger === 'startup') return 'Запуск сервиса';
  if (trigger === 'schedule') return 'По расписанию';
  if (trigger === 'manual') return 'Вручную';
  return trigger || '—';
}

export function blockLabel(block?: string | null): string {
  const map: Record<string, string> = {
    president: 'Президент РФ',
    government: 'Правительство РФ',
    assembly: 'Федеральное Собрание',
    federal_authorities: 'Федеральные органы власти',
    court: 'Конституционный Суд РФ',
    subjects: 'Региональные акты',
    international: 'Международные договоры',
    un_securitycouncil: 'Совет Безопасности ООН',
    live: 'Официальный портал',
  };
  return block ? map[block] || block : '—';
}

export function fieldTypeLabel(type?: string | null): string {
  switch (type) {
    case 'textarea':
      return 'Многострочный текст';
    case 'date':
      return 'Дата';
    case 'number':
      return 'Число';
    case 'select':
      return 'Выбор из списка';
    default:
      return 'Текст';
  }
}
