import { getJson, missing, type Connection } from './types';

/**
 * Template for a new connection. Copy to lib/connections/<id>.ts, fill in every field, then add it to the
 * list in lib/connections/index.ts. The check must be read-only and free (a "who am I" or "list" call).
 */
export const example: Connection = {
  id: 'example',
  name: 'Example',
  what: 'One line: what the hub uses it for.',
  keys: [{ name: 'EXAMPLE_API_KEY', label: 'API key', where: 'Where in their dashboard to find it' }],
  usedBy: ['Which page or job uses it'],
  required: false,
  async check(env) {
    const key = env.EXAMPLE_API_KEY;
    if (!key) return missing('EXAMPLE_API_KEY');
    const { status } = await getJson('https://api.example.com/v1/me', { headers: { Authorization: `Bearer ${key}` } });
    if (status === 401 || status === 403) return { ok: false, detail: 'It refused this key. Copy it again.' };
    if (status !== 200) return { ok: false, detail: `It answered ${status}.` };
    return { ok: true, detail: 'Key works' };
  },
};
