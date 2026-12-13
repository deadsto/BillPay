import { getItem } from './storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

// Expo Go reaches the API through Metro's LAN host. For web, use the current
// hostname so a phone opening the site over Wi-Fi calls the same computer.
const metroHost = Constants.expoConfig?.hostUri?.split(':')[0];
const browserHost = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.hostname : undefined;
const localApiUrl = Platform.OS === 'web'
  ? `http://${browserHost || '127.0.0.1'}:8002`
  : metroHost ? `http://${metroHost}:8002` : 'http://127.0.0.1:8000';
const configuredApiUrl = process.env.EXPO_PUBLIC_API_URL;
// Docker/dev builds commonly configure a loopback URL. Rewrite that loopback
// hostname to the site host so mobile browsers reach the PC running Docker.
function browserReachableApiUrl(value: string | undefined): string {
  if (!value || Platform.OS !== 'web' || !browserHost) return value || localApiUrl;
  try {
    const url = new URL(value);
    if (['localhost', '127.0.0.1', '0.0.0.0'].includes(url.hostname)) url.hostname = browserHost;
    return url.toString().replace(/\/$/, '');
  } catch {
    return value;
  }
}
export const API_URL = browserReachableApiUrl(configuredApiUrl);
export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = await getItem('billpay.token');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers },
    });
  } catch (error: any) {
    if (error?.name === 'AbortError') throw new Error('BillPay server did not respond within 8 seconds. Check that the backend is running.');
    throw new Error(`Cannot reach the BillPay server at ${API_URL}. Check the backend and your network connection.`);
  } finally {
    clearTimeout(timeout);
  }
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try { const body = await response.json(); message = body.detail || message; } catch {}
    throw new Error(message);
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}

export type Bill = { id: number; user_id: number; bill_name: string; bill_type: string; provider?: string | null; amount: number; due_date: string; recurrence?: 'none' | 'monthly' | 'quarterly' | 'yearly'; recurrence_source_id?: number | null; is_paid: boolean; created_at?: string | null };
export type Payment = { id: number; user_id: number; bill_id: number; amount: number; payment_method: string; transaction_id?: string | null; payment_status: string; payment_date?: string | null };
export type Subscription = { id: number; user_id: number; service_name: string; category?: string | null; amount: number; billing_cycle: 'monthly' | 'quarterly' | 'yearly'; next_billing_date: string; is_active: boolean; created_at?: string | null };
export type Goal = { id: number; user_id: number; goal_name: string; target_amount: number; saved_amount: number; target_date?: string | null; status: string; created_at?: string | null };
export type UserProfile = { id: number; full_name: string; email: string; is_active: boolean };
export type DashboardData = {
  upcoming_bills_total: number;
  monthly_subscription_total: number;
  monthly_expenses: number;
  paid_bills: number;
  unpaid_bills: number;
  savings_progress: number;
  upcoming_bills: Bill[];
};
export type SubscriptionOverview = { items: Subscription[]; monthly_total: number; yearly_total: number; review_ids: number[] };
export type NotificationItem = { id: number; user_id: number; title: string; message: string; type: string; notification_type: string; category: 'bill' | 'payment' | 'subscription' | 'savings'; related_entity_id: number | null; is_read: boolean; created_at: string; date: string; scheduled_at?: string | null; sent_at?: string | null };
export type NotificationPreferences = { bill_reminders: boolean; subscription_alerts: boolean; payment_updates: boolean; savings_milestones: boolean; email_enabled: boolean; push_enabled: boolean; timezone: string; updated_at?: string };
export type PaymentSummary = { count: number; successful_amount: number; pending_count: number; failed_count: number };
export type ChatMessage = { id: string; role: 'user' | 'assistant'; content: string };
