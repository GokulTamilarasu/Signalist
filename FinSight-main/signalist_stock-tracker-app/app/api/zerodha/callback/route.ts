import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/better-auth/auth';
import { headers } from 'next/headers';
import { exchangeZerodhaRequestToken } from '@/lib/actions/zerodha.actions';

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const requestToken = url.searchParams.get('request_token') || '';
  if (!requestToken) return NextResponse.redirect(new URL('/watchlist?error=missing_token', url.origin));

  const session = await auth.api.getSession({ headers: await headers() });
  const userId = session?.user?.id as string | undefined;
  if (!userId) return NextResponse.redirect(new URL('/sign-in', url.origin));

  try {
    await exchangeZerodhaRequestToken(requestToken, userId);
    return NextResponse.redirect(new URL('/watchlist?connected=zerodha', url.origin));
  } catch (e) {
    return NextResponse.redirect(new URL('/watchlist?error=connect_failed', url.origin));
  }
}


