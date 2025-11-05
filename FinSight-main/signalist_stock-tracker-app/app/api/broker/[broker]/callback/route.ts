import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/better-auth/auth';
import { headers } from 'next/headers';
import { exchangeBrokerToken } from '@/lib/actions/broker.actions';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ broker: string }> }
) {
  const { broker } = await params;
  const url = new URL(request.url);
  
  // Extract auth code based on broker
  let authCode = '';
  switch (broker) {
    case 'zerodha':
      authCode = url.searchParams.get('request_token') || '';
      break;
    case 'upstox':
    case 'groww':
      authCode = url.searchParams.get('code') || '';
      break;
  }
  
  if (!authCode) {
    return NextResponse.redirect(new URL(`/watchlist?error=missing_token&broker=${broker}`, url.origin));
  }
  
  const session = await auth.api.getSession({ headers: await headers() });
  const userId = session?.user?.id as string | undefined;
  
  if (!userId) {
    return NextResponse.redirect(new URL('/sign-in', url.origin));
  }
  
  try {
    await exchangeBrokerToken(broker as any, authCode, userId);
    return NextResponse.redirect(new URL(`/watchlist?connected=${broker}`, url.origin));
  } catch (e) {
    console.error(`Broker ${broker} connection error:`, e);
    return NextResponse.redirect(new URL(`/watchlist?error=connect_failed&broker=${broker}`, url.origin));
  }
}
