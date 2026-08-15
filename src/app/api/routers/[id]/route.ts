import { NextResponse } from 'next/server';
import { clickhouse } from '@/db/client';

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: 'Router ID is required' }, { status: 400 });
    }
    
    const safeId = id.replace(/'/g, "''");
    await clickhouse.command({
      query: `ALTER TABLE routers DELETE WHERE id = '${safeId}'`
    });
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting router:', error);
    return NextResponse.json({ error: 'Failed to delete router' }, { status: 500 });
  }
}
