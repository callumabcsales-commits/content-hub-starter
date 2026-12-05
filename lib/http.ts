import { NextResponse } from 'next/server';
import { ZodError } from 'zod';

/** Every route answers { ok: true, ... } or { ok: false, error } with a plain-English error. */
export const ok = (body: Record<string, unknown> = {}, status = 200) => NextResponse.json({ ok: true, ...body }, { status });
export const fail = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });

export function failFrom(e: unknown, known: (new (...a: never[]) => Error)[] = []) {
  if (e instanceof ZodError) return fail(e.issues[0]?.message ?? 'That request was not right.');
  if (known.some((K) => e instanceof K)) return fail((e as Error).message);
  return fail(`Something went wrong: ${(e as Error).message}`, 500);
}

export const body = async (req: Request) => (await req.json().catch(() => null)) as Record<string, unknown> | null;
