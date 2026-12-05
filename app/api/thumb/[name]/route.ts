import fs from 'node:fs';
import { thumbFile } from '@/lib/research';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** A reel thumbnail or profile picture from data/thumbs/. */
export async function GET(_req: Request, { params }: { params: { name: string } }) {
  const file = thumbFile(params.name);
  if (!file) return new Response('not found', { status: 404 });
  return new Response(fs.readFileSync(file), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' } });
}
