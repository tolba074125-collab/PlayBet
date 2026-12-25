import { getReceiptPreview } from './gameRuntime';
import { handleSupabaseApi } from './supabaseBackend';

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export function resolveReceiptUrl(screenshotFile: string | undefined): string | null {
  return getReceiptPreview(screenshotFile);
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  return handleSupabaseApi<T>(path, options);
}

export function formatEgp(amount: number): string {
  return new Intl.NumberFormat('en-EG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}
