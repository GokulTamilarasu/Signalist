import { NextResponse } from 'next/server';
import { getBrokerLoginUrl } from '@/lib/actions/broker.actions';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ broker: string }> }
) {
  const { broker } = await params;
  const url = await getBrokerLoginUrl(broker as any);
  
  if (!url) {
    return NextResponse.json({ error: `${broker} not configured` }, { status: 400 });
  }
  
  return NextResponse.redirect(url);
}
