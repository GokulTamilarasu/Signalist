'use server';

import { connectToDatabase } from '@/database/mongoose';
import { ZerodhaConnection } from '@/database/models/zerodha-connection.model';
import { auth } from '@/lib/better-auth/auth';
import { headers } from 'next/headers';

// Environment variables to configure Zerodha Kite Connect
const KITE_API_KEY = process.env.KITE_API_KEY || '';
const KITE_API_SECRET = process.env.KITE_API_SECRET || '';
const APP_URL = process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || '';

export async function getZerodhaLoginUrl(): Promise<string> {
  if (!KITE_API_KEY || !APP_URL) return '';
  const redirectUri = `${APP_URL}/api/zerodha/callback`;
  return `https://kite.trade/connect/login?v=3&api_key=${encodeURIComponent(KITE_API_KEY)}&redirect_url=${encodeURIComponent(redirectUri)}`;
}

export async function exchangeZerodhaRequestToken(requestToken: string, userId: string) {
  if (!KITE_API_KEY || !KITE_API_SECRET) throw new Error('Kite API credentials not set');

  await connectToDatabase();

  // Exchange request token for access token
  const url = 'https://api.kite.trade/session/token';
  const form = new URLSearchParams();
  form.set('api_key', KITE_API_KEY);
  form.set('request_token', requestToken);
  form.set('checksum', await sha256(`${KITE_API_KEY}${requestToken}${KITE_API_SECRET}`));

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });

  if (!res.ok) {
    throw new Error(`Failed to exchange request token: ${res.status}`);
  }
  const data = await res.json();
  const accessToken = data?.data?.access_token as string | undefined;
  const publicToken = data?.data?.public_token as string | undefined;
  if (!accessToken) throw new Error('No access token returned');

  await ZerodhaConnection.findOneAndUpdate(
    { userId },
    { accessToken, publicToken, broker: 'zerodha' },
    { upsert: true, new: true }
  );

  return true;
}

export async function getZerodhaConnectionForCurrentUser() {
  const session = await auth.api.getSession({ headers: await headers() });
  const userId = session?.user?.id as string | undefined;
  if (!userId) return null;
  await connectToDatabase();
  return ZerodhaConnection.findOne({ userId }).lean();
}

export async function fetchZerodhaHoldings(userId: string) {
  await connectToDatabase();
  const conn = await ZerodhaConnection.findOne({ userId }).lean();
  if (!conn?.accessToken) throw new Error('Zerodha not connected');

  const res = await fetch('https://api.kite.trade/portfolio/holdings', {
    headers: {
      'X-Kite-Version': '3',
      'Authorization': `token ${KITE_API_KEY}:${conn.accessToken}`,
    },
    next: { revalidate: 60 },
  });
  if (!res.ok) throw new Error(`Holdings fetch failed: ${res.status}`);
  const data = await res.json();
  return data?.data ?? [];
}

export async function fetchZerodhaWatchlist(userId: string) {
  await connectToDatabase();
  const conn = await ZerodhaConnection.findOne({ userId }).lean();
  if (!conn?.accessToken) throw new Error('Zerodha not connected');

  // Kite APIs for user-created watchlists are not publicly documented; many apps read instruments added in holdings or custom lists via WebSocket subscriptions.
  // As a placeholder, return holdings' tradingsymbols as watchlist.
  const holdings = await fetchZerodhaHoldings(userId);
  const symbols: string[] = Array.from(new Set((holdings || []).map((h: any) => String(h.tradingsymbol || '').toUpperCase()).filter(Boolean)));
  return symbols;
}

async function sha256(message: string) {
  const encoder = new TextEncoder();
  const data = encoder.encode(message);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}


