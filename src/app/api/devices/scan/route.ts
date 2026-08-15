import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    const res = await fetch('http://localhost:3001/api/scan', { method: 'POST' });
    if (!res.ok) {
      throw new Error(`Worker returned ${res.status}`);
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to trigger scan:', error);
    return NextResponse.json({ error: 'Failed to trigger scan' }, { status: 500 });
  }
}
