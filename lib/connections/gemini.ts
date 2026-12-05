import { getJson, missing, type Connection } from './types';

export const gemini: Connection = {
  id: 'gemini',
  name: 'Gemini',
  what: 'Watches reels frame by frame: the hook, every shot, how it was made and how to recreate it.',
  keys: [{ name: 'GEMINI_API_KEY', label: 'API key', where: 'aistudio.google.com → Get API key' }],
  usedBy: ['Gemini watch (when you save a reel)', 'Creator breakdowns'],
  required: true,
  async check(env) {
    const key = env.GEMINI_API_KEY;
    if (!key) return missing('GEMINI_API_KEY');
    const { status } = await getJson(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=1&key=${encodeURIComponent(key)}`);
    if (status === 400 || status === 403) return { ok: false, detail: 'Google refused this key. Make a new one in AI Studio.' };
    if (status !== 200) return { ok: false, detail: `Google answered ${status}.` };
    return { ok: true, detail: 'Key works' };
  },
};
