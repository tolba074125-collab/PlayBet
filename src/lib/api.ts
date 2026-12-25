import { handleLocalApi } from './localBackend';
import { getReceiptDataUrl, getSessionUserId, setSessionUserId } from './localStore';

let inMemoryToken: string | null = getSessionUserId();

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
  setSessionUserId(token);
}

export function getAuthToken(): string | null {
  return inMemoryToken || getSessionUserId();
}

export function resolveReceiptUrl(screenshotFile: string | undefined): string | null {
  return getReceiptDataUrl(screenshotFile);
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  return handleLocalApi<T>(path, options, getAuthToken());
}

export function formatEgp(amount: number): string {
  return new Intl.NumberFormat('en-EG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}
