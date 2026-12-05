import { getJson, missing, type Connection } from './types';

export const apify: Connection = {
  id: 'apify',
  name: 'Apify',
  what: 'Pulls the creators’ Instagram profiles, posts and video files (the Instagram Scraper actor).',
  keys: [{ name: 'APIFY_API_TOKEN', label: 'API token', where: 'console.apify.com → Settings → API & Integrations' }],
  usedBy: ['Research scan', 'Gemini watch', 'Creator breakdowns'],
  required: true,
  async check(env) {
    const key = env.APIFY_API_TOKEN;
    if (!key) return missing('APIFY_API_TOKEN');
    const { status, body } = await getJson('https://api.apify.com/v2/users/me', { headers: { Authorization: `Bearer ${key}` } });
    if (status === 401) return { ok: false, detail: 'Apify refused this token. Copy it again.' };
    if (status !== 200) return { ok: false, detail: `Apify answered ${status}.` };
    const d = (body as { data?: { username?: string; plan?: { id?: string } } })?.data;
    return { ok: true, detail: `Signed in as ${d?.username ?? 'your account'}${d?.plan?.id ? ` (${d.plan.id} plan)` : ''}` };
  },
};
