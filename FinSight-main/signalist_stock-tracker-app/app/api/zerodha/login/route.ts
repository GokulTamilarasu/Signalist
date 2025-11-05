import { NextResponse } from 'next/server';
import { getZerodhaLoginUrl } from '@/lib/actions/zerodha.actions';

export async function GET() {
  const url = await getZerodhaLoginUrl();
  if (!url) return NextResponse.json({ error: 'Zerodha not configured' }, { status: 400 });
  return NextResponse.redirect(url);
}


