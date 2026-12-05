import { readEnv, hint } from '@/lib/env';
import { CONNECTIONS } from '@/lib/connections';

export type ConnectionStatus = {
  id: string;
  name: string;
  what: string;
  usedBy: string[];
  required: boolean;
  keys: { name: string; label: string; where: string; set: string | null }[];
  ok: boolean;
  detail: string;
};

/** Run every connection's check (in parallel, never throws). Keys are shown only as their last 4 characters. */
export async function checkAll(): Promise<ConnectionStatus[]> {
  const env = { ...process.env, ...readEnv() } as Record<string, string>;
  return Promise.all(
    CONNECTIONS.map(async (c) => {
      let res: { ok: boolean; detail: string };
      try {
        res = await c.check(env);
      } catch (e) {
        res = { ok: false, detail: `The check failed: ${(e as Error).message}` };
      }
      return {
        id: c.id, name: c.name, what: c.what, usedBy: c.usedBy, required: c.required,
        keys: c.keys.map((k) => ({ ...k, set: hint(env[k.name]) })),
        ok: res.ok, detail: res.detail,
      };
    }),
  );
}
