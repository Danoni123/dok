export type Role = 'USER' | 'LAWYER' | 'ADMIN';
export type DocumentStatus = 'DRAFT' | 'READY';
export type SyncStatus = 'RUNNING' | 'SUCCESS' | 'PARTIAL' | 'FAILED';
export type FieldType = 'text' | 'textarea' | 'date' | 'number' | 'select';

export interface UserDto {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  createdAt: string;
}

export interface FacetItem {
  value: string;
  label: string;
  count: number;
}

export interface Facets {
  types: FacetItem[];
  blocks: FacetItem[];
  topics: FacetItem[];
  authorities: FacetItem[];
}

export interface DocumentCard {
  id: string;
  eoNumber?: string | null;
  docType: string;
  title: string;
  summary?: string | null;
  authority?: string | null;
  number?: string | null;
  documentDate?: string | null;
  publishDate?: string | null;
  block?: string | null;
  topics: string[];
  pagesCount?: number | null;
  sourceCode: string;
  sourceName: string;
  hasFullText: boolean;
}

export interface DocumentDetail {
  id: string;
  eoNumber?: string | null;
  docType: string;
  title: string;
  summary?: string | null;
  authority?: string | null;
  number?: string | null;
  documentDate?: string | null;
  publishDate?: string | null;
  block?: string | null;
  topics: string[];
  pagesCount?: number | null;
  pdfSize?: number | null;
  jdRegNumber?: string | null;
  jdRegDate?: string | null;
  sourceCode: string;
  sourceName: string;
  sourceUrl?: string | null;
  officialPdfUrl?: string | null;
  pdfProxyUrl: string;
  hasFullText: boolean;
  fullTextLoadedAt?: string | null;
  createdAt?: string | null;
}

export interface DocumentSearchResponse {
  content: DocumentCard[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  facets: Facets;
  liveSearchUsed: boolean;
  liveSearchMessage?: string | null;
}

export interface DocumentTextResponse {
  id: string;
  text: string;
  characters: number;
  extracted: boolean;
  message?: string | null;
}

export interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  placeholder?: string | null;
  required: boolean;
  options?: string[] | null;
  hint?: string | null;
  defaultValue?: string | null;
}

export interface TemplateCard {
  id: string;
  slug: string;
  title: string;
  category: string;
  description: string;
  legalBasis: string;
  sourceName?: string | null;
  sourceUrl?: string | null;
  license?: string | null;
  useCount: number;
  fieldCount: number;
  remoteSynced: boolean;
  updatedAt: string;
}

export interface TemplateDetail {
  id: string;
  slug: string;
  title: string;
  category: string;
  description: string;
  legalBasis: string;
  sourceName?: string | null;
  sourceUrl?: string | null;
  license?: string | null;
  useCount: number;
  remoteSynced: boolean;
  updatedAt: string;
  fields: FieldDef[];
  rawContent: string;
  previewContent: string;
  instructions?: string | null;
}

export interface RenderResponse {
  content: string;
  missingFields: string[];
  filledFields: number;
  totalFields: number;
}

export interface UserDocumentSummary {
  id: string;
  title: string;
  status: DocumentStatus;
  favorite: boolean;
  templateSlug?: string | null;
  templateTitle?: string | null;
  sourceDocumentId?: string | null;
  sourceLabel?: string | null;
  excerpt?: string | null;
  characters: number;
  createdAt: string;
  updatedAt: string;
}

export interface UserDocumentDetail {
  id: string;
  title: string;
  content: string;
  status: DocumentStatus;
  favorite: boolean;
  manualEdited: boolean;
  templateSlug?: string | null;
  templateTitle?: string | null;
  templateCategory?: string | null;
  sourceDocumentId?: string | null;
  sourceLabel?: string | null;
  fields: Record<string, string>;
  templateFields: FieldDef[];
  templateRawContent?: string | null;
  characters: number;
  createdAt: string;
  updatedAt: string;
}

export interface UserDocumentsSummary {
  total: number;
  drafts: number;
  ready: number;
  favorites: number;
}

export interface ChatMessageDto {
  id: string;
  senderRole: string;
  senderName: string;
  body: string;
  createdAt: string;
}

export interface ChatSummary {
  id: string;
  subject: string;
  status: 'OPEN' | 'CLOSED';
  userName: string;
  userEmail: string;
  own: boolean;
  lastMessage?: string | null;
  lastMessageAt?: string | null;
  createdAt: string;
  unread: number;
}

export interface ChatDetail {
  id: string;
  subject: string;
  status: 'OPEN' | 'CLOSED';
  userId: string;
  userName: string;
  userEmail: string;
  createdAt: string;
  lastMessageAt?: string | null;
  messages: ChatMessageDto[];
}

export interface SourceDto {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  url: string;
  type: string;
  license?: string | null;
  lastSyncedAt?: string | null;
  lastStatus?: string | null;
  lastMessage?: string | null;
  documentCount: number;
}

export interface SyncLogDto {
  id: string;
  sourceCode: string;
  triggerType?: string | null;
  startedAt: string;
  finishedAt?: string | null;
  status: SyncStatus;
  insertedCount: number;
  updatedCount: number;
  message?: string | null;
  durationMs: number;
}

export interface PublicStats {
  documents: number;
  templates: number;
  sources: number;
  documentsToday: number;
  documentsThisMonth: number;
  templatesUsed: number;
  lastSyncAt?: string | null;
  lastSyncStatus?: string | null;
}

export interface AdminOverview {
  stats: PublicStats;
  users: number;
  chatsOpen: number;
  chatsTotal: number;
  unreadMessages: number;
  syncRunning: boolean;
  syncLogs: SyncLogDto[];
  sources: SourceDto[];
}
