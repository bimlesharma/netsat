import { NextResponse } from 'next/server';
import { clickhouse } from '@/db/client';

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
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

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: 'Router ID is required' }, { status: 400 });
    }

    const body = await req.json();
    const safeId = id.replace(/'/g, "''");

    const updates: string[] = [];
    if (body.label !== undefined) {
      updates.push(`label = '${String(body.label).replace(/'/g, "''")}'`);
    }
    if (body.ip !== undefined) {
      updates.push(`ip = '${String(body.ip).replace(/'/g, "''")}'`);
    }
    if (body.ping_interval_sec !== undefined) {
      updates.push(`ping_interval_sec = ${Number(body.ping_interval_sec) || 30}`);
    }

    if (updates.length === 0) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
    }

    await clickhouse.command({
      query: `ALTER TABLE routers UPDATE ${updates.join(', ')} WHERE id = '${safeId}'`
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error updating router:', error);
    return NextResponse.json({ error: 'Failed to update router' }, { status: 500 });
  }
}
