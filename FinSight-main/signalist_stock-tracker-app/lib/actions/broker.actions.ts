'use server';

import { connectToDatabase } from '@/database/mongoose';
import { BrokerConnection } from '@/database/models/broker-connection.model';
import { auth } from '@/lib/better-auth/auth';
import { headers } from 'next/headers';

// Environment variables for different brokers
const KITE_API_KEY = process.env.KITE_API_KEY || '';
const KITE_API_SECRET = process.env.KITE_API_SECRET || '';
const UPSTOX_API_KEY = process.env.UPSTOX_API_KEY || '';
const UPSTOX_API_SECRET = process.env.UPSTOX_API_SECRET || '';
const GROWW_API_KEY = process.env.GROWW_API_KEY || '';
const GROWW_API_SECRET = process.env.GROWW_API_SECRET || '';
const APP_URL = process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || '';

export type BrokerType = 'zerodha' | 'upstox' | 'groww';

export async function getBrokerLoginUrl(broker: BrokerType): Promise<string> {
  if (!APP_URL) return '';
  
  const redirectUri = `${APP_URL}/api/broker/${broker}/callback`;
  
  switch (broker) {
    case 'zerodha':
      if (!KITE_API_KEY) return '';
      return `https://kite.trade/connect/login?v=3&api_key=${encodeURIComponent(KITE_API_KEY)}&redirect_url=${encodeURIComponent(redirectUri)}`;
    
    case 'upstox':
      if (!UPSTOX_API_KEY) return '';
      return `https://api.upstox.com/v2/login/authorization/dialog?response_type=code&client_id=${encodeURIComponent(UPSTOX_API_KEY)}&redirect_uri=${encodeURIComponent(redirectUri)}`;
    
    case 'groww':
      if (!GROWW_API_KEY) return '';
      // Groww uses OAuth2 with different endpoints
      return `https://groww.in/oauth/authorize?client_id=${encodeURIComponent(GROWW_API_KEY)}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=read`;
    
    default:
      return '';
  }
}

export async function exchangeBrokerToken(broker: BrokerType, authCode: string, userId: string) {
  await connectToDatabase();
  
  let accessToken = '';
  let refreshToken = '';
  let publicToken = '';
  
  switch (broker) {
    case 'zerodha':
      if (!KITE_API_KEY || !KITE_API_SECRET) throw new Error('Kite API credentials not set');
      
      const kiteUrl = 'https://api.kite.trade/session/token';
      const kiteForm = new URLSearchParams();
      kiteForm.set('api_key', KITE_API_KEY);
      kiteForm.set('request_token', authCode);
      kiteForm.set('checksum', await sha256(`${KITE_API_KEY}${authCode}${KITE_API_SECRET}`));
      
      const kiteRes = await fetch(kiteUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: kiteForm.toString(),
      });
      
      if (!kiteRes.ok) throw new Error(`Kite token exchange failed: ${kiteRes.status}`);
      const kiteData = await kiteRes.json();
      accessToken = kiteData?.data?.access_token || '';
      publicToken = kiteData?.data?.public_token || '';
      break;
    
    case 'upstox':
      if (!UPSTOX_API_KEY || !UPSTOX_API_SECRET) throw new Error('Upstox API credentials not set');
      
      const upstoxUrl = 'https://api.upstox.com/v2/login/authorization/token';
      const upstoxForm = new URLSearchParams();
      upstoxForm.set('code', authCode);
      upstoxForm.set('client_id', UPSTOX_API_KEY);
      upstoxForm.set('client_secret', UPSTOX_API_SECRET);
      upstoxForm.set('redirect_uri', `${APP_URL}/api/broker/upstox/callback`);
      upstoxForm.set('grant_type', 'authorization_code');
      
      const upstoxRes = await fetch(upstoxUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: upstoxForm.toString(),
      });
      
      if (!upstoxRes.ok) throw new Error(`Upstox token exchange failed: ${upstoxRes.status}`);
      const upstoxData = await upstoxRes.json();
      accessToken = upstoxData?.access_token || '';
      refreshToken = upstoxData?.refresh_token || '';
      break;
    
    case 'groww':
      if (!GROWW_API_KEY || !GROWW_API_SECRET) throw new Error('Groww API credentials not set');
      
      const growwUrl = 'https://groww.in/oauth/token';
      const growwForm = new URLSearchParams();
      growwForm.set('code', authCode);
      growwForm.set('client_id', GROWW_API_KEY);
      growwForm.set('client_secret', GROWW_API_SECRET);
      growwForm.set('redirect_uri', `${APP_URL}/api/broker/groww/callback`);
      growwForm.set('grant_type', 'authorization_code');
      
      const growwRes = await fetch(growwUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: growwForm.toString(),
      });
      
      if (!growwRes.ok) throw new Error(`Groww token exchange failed: ${growwRes.status}`);
      const growwData = await growwRes.json();
      accessToken = growwData?.access_token || '';
      refreshToken = growwData?.refresh_token || '';
      break;
  }
  
  if (!accessToken) throw new Error('No access token returned');
  
  await BrokerConnection.findOneAndUpdate(
    { userId, broker },
    { 
      accessToken, 
      refreshToken, 
      publicToken, 
      lastLoginAt: new Date(),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) // 24 hours
    },
    { upsert: true, new: true }
  );
  
  return true;
}

export async function getBrokerConnectionForCurrentUser(broker?: BrokerType) {
  const session = await auth.api.getSession({ headers: await headers() });
  const userId = session?.user?.id as string | undefined;
  if (!userId) return null;
  
  await connectToDatabase();
  
  if (broker) {
    return BrokerConnection.findOne({ userId, broker }).lean();
  } else {
    return BrokerConnection.find({ userId }).lean();
  }
}

export async function fetchBrokerHoldings(broker: BrokerType, userId: string) {
  await connectToDatabase();
  const conn = await BrokerConnection.findOne({ userId, broker }).lean();
  if (!conn?.accessToken) throw new Error(`${broker} not connected`);
  
  switch (broker) {
    case 'zerodha':
      const kiteRes = await fetch('https://api.kite.trade/portfolio/holdings', {
        headers: {
          'X-Kite-Version': '3',
          'Authorization': `token ${KITE_API_KEY}:${conn.accessToken}`,
        },
        next: { revalidate: 60 },
      });
      if (!kiteRes.ok) throw new Error(`Kite holdings fetch failed: ${kiteRes.status}`);
      const kiteData = await kiteRes.json();
      return kiteData?.data ?? [];
    
    case 'upstox':
      const upstoxRes = await fetch('https://api.upstox.com/v2/portfolio/short-term-positions', {
        headers: {
          'Authorization': `Bearer ${conn.accessToken}`,
        },
        next: { revalidate: 60 },
      });
      if (!upstoxRes.ok) throw new Error(`Upstox holdings fetch failed: ${upstoxRes.status}`);
      const upstoxData = await upstoxRes.json();
      return upstoxData?.data ?? [];
    
    case 'groww':
      const growwRes = await fetch('https://groww.in/v1/api/portfolio/holdings', {
        headers: {
          'Authorization': `Bearer ${conn.accessToken}`,
        },
        next: { revalidate: 60 },
      });
      if (!growwRes.ok) throw new Error(`Groww holdings fetch failed: ${growwRes.status}`);
      const growwData = await growwRes.json();
      return growwData?.data ?? [];
    
    default:
      return [];
  }
}

export async function fetchBrokerWatchlist(broker: BrokerType, userId: string) {
  await connectToDatabase();
  const conn = await BrokerConnection.findOne({ userId, broker }).lean();
  if (!conn?.accessToken) throw new Error(`${broker} not connected`);
  
  // For now, derive watchlist from holdings since most brokers don't expose watchlist APIs
  const holdings = await fetchBrokerHoldings(broker, userId);
  const symbols: string[] = Array.from(new Set(
    (holdings || []).map((h: any) => {
      const symbol = h.tradingsymbol || h.symbol || h.instrument_key || '';
      return String(symbol).toUpperCase();
    }).filter(Boolean)
  ));
  
  return symbols;
}

export async function storeBrokerCredentials(broker: BrokerType, userId: string, credentials: { username: string; password: string }) {
  await connectToDatabase();
  
  // In production, encrypt these credentials
  const encryptedCredentials = {
    username: credentials.username,
    password: credentials.password, // TODO: encrypt
  };
  
  await BrokerConnection.findOneAndUpdate(
    { userId, broker },
    { 
      credentials: encryptedCredentials,
      isCredentialsStored: true,
    },
    { upsert: true, new: true }
  );
  
  return true;
}

export async function autoLoginWithCredentials(broker: BrokerType, userId: string, credentials: { username: string; password: string }) {
  await connectToDatabase();
  
  // This would typically involve:
  // 1. Opening the broker's login page in a controlled browser
  // 2. Filling in credentials automatically
  // 3. Handling TOTP/OTP verification
  // 4. Extracting session tokens
  
  // For now, we'll simulate this process
  // In a real implementation, you might use:
  // - Puppeteer for browser automation
  // - Selenium for web scraping
  // - Broker-specific APIs if available
  
  try {
    // Simulate login process
    console.log(`Auto-logging into ${broker} with credentials for user ${userId}`);
    
    // Here you would implement the actual auto-login logic
    // For demonstration, we'll just return success
    return { success: true, message: 'Auto-login initiated' };
  } catch (error) {
    console.error(`Auto-login failed for ${broker}:`, error);
    throw new Error(`Auto-login failed: ${error}`);
  }
}

export async function loginWithStoredCredentials(broker: BrokerType, userId: string, otp: string) {
  await connectToDatabase();
  const conn = await BrokerConnection.findOne({ userId, broker }).lean();
  if (!conn?.credentials || !conn.isCredentialsStored) {
    throw new Error('No stored credentials found');
  }
  
  // TODO: Implement actual login with stored credentials + OTP
  // This would involve:
  // 1. Decrypt stored credentials
  // 2. Use them to login to broker
  // 3. Verify OTP
  // 4. Get new access token
  // 5. Update connection
  
  // For now, return success
  return true;
}

export async function deleteStoredCredentials(broker: BrokerType, userId: string) {
  await connectToDatabase();
  
  await BrokerConnection.findOneAndUpdate(
    { userId, broker },
    { 
      $unset: { 
        credentials: 1,
        isCredentialsStored: 1 
      },
      // Keep access token but mark credentials as deleted
      lastLoginAt: new Date()
    },
    { upsert: false }
  );
  
  return true;
}

export async function initiateWebsiteLogin(broker: BrokerType, userId: string) {
  await connectToDatabase();
  
  // Mark that user needs to complete website login
  await BrokerConnection.findOneAndUpdate(
    { userId, broker },
    { 
      needsWebsiteLogin: true,
      lastLoginAt: new Date()
    },
    { upsert: true, new: true }
  );
  
  return true;
}

async function sha256(message: string) {
  const encoder = new TextEncoder();
  const data = encoder.encode(message);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}
