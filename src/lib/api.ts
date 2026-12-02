import { auth } from './firebase';
import type { RapidApiSearchResult, StreamingSourceDoc } from '../types/streaming';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to access streaming and API features.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export interface MembershipStatusResponse {
  uid: string;
  email: string;
  isAdmin: boolean;
  membership: 'free' | 'premium';
  accountStatus: 'active' | 'suspended';
  subscriptionExpiry: string | null;
}

export async function fetchMembershipStatus(): Promise<MembershipStatusResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/membership/status', { headers });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export interface ApiStatusResponse {
  rapidApiKeyConfigured: boolean;
  rapidApiHostConfigured: boolean;
  rapidApiHost: string | null;
  tmdbConfigured: boolean;
  endpointConfig: {
    searchPath: string;
    detailsPath: string;
    seriesPath: string;
    episodesPath: string;
    sourcesPath: string;
    searchQueryParam: string;
    searchHttpMethod: 'GET' | 'POST';
    searchBodyTemplate: string;
  };
  cacheEntries: number;
  activeRateLimitBuckets: number;
  recentLogs: {
    id: string;
    timestamp: string;
    endpoint: string;
    provider: string;
    status: number;
    latencyMs: number;
    cached: boolean;
    errorMessage?: string;
  }[];
}

export async function fetchApiStatus(): Promise<ApiStatusResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/rapidapi/status', { headers });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export async function syncServerApiConfig(config: {
  rapidApiHost?: string;
  searchPath?: string;
  detailsPath?: string;
  seriesPath?: string;
  episodesPath?: string;
  sourcesPath?: string;
  searchQueryParam?: string;
  searchHttpMethod?: 'GET' | 'POST';
  searchBodyTemplate?: string;
}): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/api-config', {
    method: 'POST',
    headers,
    body: JSON.stringify(config),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `HTTP ${res.status}`);
  }
}

export interface TestRapidApiResponse {
  ok: boolean;
  status?: number;
  latencyMs?: number;
  host?: string;
  endpoint?: string;
  method?: 'GET' | 'POST';
  normalizedPreview?: RapidApiSearchResult[];
  rawSample?: unknown;
  error?: string;
}

export async function testRapidApiEndpoint(params: {
  testPath?: string;
  httpMethod?: 'GET' | 'POST';
  queryParamName?: string;
  queryParamValue?: string;
  bodyTemplate?: string;
}): Promise<TestRapidApiResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/rapidapi/test', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = (await res.json().catch(() => ({}))) as TestRapidApiResponse;
  if (!res.ok && !data.rawSample) {
    throw new Error(data.error || `Test failed (HTTP ${res.status})`);
  }
  return data;
}

export interface SearchApiResponse {
  cached: boolean;
  provider: string;
  endpointUsed: string;
  results: RapidApiSearchResult[];
  rawCount: number;
  metadataOnlyNotice?: string;
}

export async function searchRapidApi(
  query: string,
  provider: 'auto' | 'rapidapi' | 'tmdb' = 'auto',
  type: 'multi' | 'movie' | 'series' = 'multi'
): Promise<SearchApiResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/rapidapi/search', {
    method: 'POST',
    headers,
    body: JSON.stringify({ query, provider, type }),
  });
  const data = (await res.json().catch(() => ({}))) as SearchApiResponse & {
    error?: string;
    code?: string;
  };
  if (!res.ok) {
    const err = new Error(data.error || `Search failed (HTTP ${res.status})`);
    (err as Error & { code?: string }).code = data.code;
    throw err;
  }
  return data;
}

export async function fetchRapidApiEndpoint(
  endpointType: 'details' | 'series' | 'episodes' | 'sources',
  targetId: string,
  params: Record<string, string> = {}
): Promise<{ cached: boolean; data: unknown }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/rapidapi/fetch-endpoint', {
    method: 'POST',
    headers,
    body: JSON.stringify({ endpointType, targetId, params }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    cached: boolean;
    data: unknown;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Endpoint fetch failed (HTTP ${res.status})`);
  }
  return data;
}

export interface AuthorizeStreamResponse {
  authorized: boolean;
  contentId: string;
  contentType: 'movie' | 'episode';
  membershipTier: 'free' | 'premium';
  sources: StreamingSourceDoc[];
}

export async function authorizeStreamPlayback(
  contentId: string,
  contentType: 'movie' | 'episode' = 'movie'
): Promise<AuthorizeStreamResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/stream/authorize', {
    method: 'POST',
    headers,
    body: JSON.stringify({ contentId, contentType }),
  });
  const data = (await res.json().catch(() => ({}))) as AuthorizeStreamResponse & {
    error?: string;
    code?: string;
  };
  if (!res.ok) {
    const err = new Error(data.error || `Playback authorization failed (HTTP ${res.status})`);
    (err as Error & { code?: string }).code = data.code;
    throw err;
  }
  return data;
}
