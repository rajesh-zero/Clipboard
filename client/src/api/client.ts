import type {
  ApiTokenItem,
  AuthConfig,
  ClipItem,
  ClipboardList,
  ListColor,
  PaginationInfo,
  User,
} from '../types';

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, message: string, code = 'API_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;
  const response = await fetch(path, {
    credentials: 'same-origin',
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(init.headers || {}),
    },
    ...init,
  });

  const isJson = response.headers.get('content-type')?.includes('application/json');
  const body = isJson ? await response.json() : null;

  if (!response.ok) {
    throw new ApiError(
      response.status,
      body?.error || 'Request failed',
      body?.code || 'API_ERROR'
    );
  }

  return body as T;
}

export const api = {
  getAuthConfig: () => request<AuthConfig>('/api/auth/config'),

  continueAuth: (email: string, passcode: string) =>
    request<{ user: User; isNewUser: boolean }>('/api/auth/continue', {
      method: 'POST',
      body: JSON.stringify({ email, passcode }),
    }),

  login: (email: string, passcode: string) =>
    request<{ user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, passcode }),
    }),

  register: (email: string, passcode: string, displayName?: string) =>
    request<{ user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, passcode, displayName }),
    }),

  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  getMe: () => request<{ user: User; authMethod: string }>('/api/auth/me'),

  changePasscode: (currentPasscode: string, newPasscode: string) =>
    request<{ user: User }>('/api/auth/passcode', {
      method: 'PUT',
      body: JSON.stringify({ currentPasscode, newPasscode }),
    }),

  updatePreferences: (data: {
    displayName?: string;
    autoParseLinks?: boolean;
    showComposerByDefault?: boolean;
  }) =>
    request<{ user: User }>('/api/auth/preferences', {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  getLists: () => request<{ lists: ClipboardList[]; pinnedCount?: number }>('/api/lists'),

  createList: (name: string, color: ListColor = 'indigo') =>
    request<{ list: ClipboardList }>('/api/lists', {
      method: 'POST',
      body: JSON.stringify({ name, color }),
    }),

  updateList: (
    id: number,
    data: { name?: string; color?: ListColor; isDefault?: boolean }
  ) =>
    request<{ list: ClipboardList }>(`/api/lists/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  deleteList: (id: number) =>
    request<{ deleted: boolean }>(`/api/lists/${id}`, { method: 'DELETE' }),

  getClips: (params: {
    listId?: number | null;
    search?: string;
    clipType?: string;
    pinnedOnly?: boolean;
    page?: number;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params.listId) qs.set('listId', String(params.listId));
    if (params.search) qs.set('search', params.search);
    if (params.clipType) qs.set('clipType', params.clipType);
    if (params.pinnedOnly) qs.set('pinnedOnly', 'true');
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    const query = qs.toString();
    return request<{ clips: ClipItem[]; pagination: PaginationInfo }>(
      `/api/clips${query ? `?${query}` : ''}`
    );
  },

  createClip: (data: {
    listId?: number | null;
    title?: string;
    content: string;
    autoParseLink?: boolean;
    isPinned?: boolean;
  }) =>
    request<{ clip: ClipItem }>('/api/clips', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  createImageClip: (data: {
    file: File;
    listId?: number | null;
    title?: string;
    content?: string;
    isPinned?: boolean;
  }) => {
    const form = new FormData();
    form.append('image', data.file);
    if (data.listId) form.append('listId', String(data.listId));
    if (data.title) form.append('title', data.title);
    if (data.content) form.append('content', data.content);
    if (data.isPinned) form.append('isPinned', 'true');
    return request<{ clip: ClipItem }>('/api/clips/image', {
      method: 'POST',
      body: form,
    });
  },

  parseUrlClip: (data: {
    url: string;
    listId?: number | null;
    title?: string;
    isPinned?: boolean;
  }) =>
    request<{ clip: ClipItem }>('/api/clips/parse-url', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateClip: (
    id: number,
    data: { listId?: number; title?: string | null; content?: string; isPinned?: boolean }
  ) =>
    request<{ clip: ClipItem }>(`/api/clips/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  deleteClip: (id: number) =>
    request<{ deleted: boolean }>(`/api/clips/${id}`, { method: 'DELETE' }),

  getTokens: () => request<{ tokens: ApiTokenItem[] }>('/api/tokens'),

  createToken: (name: string) =>
    request<{ token: ApiTokenItem }>('/api/tokens', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),

  revokeToken: (id: number) =>
    request<{ revoked: boolean }>(`/api/tokens/${id}`, { method: 'DELETE' }),
};
