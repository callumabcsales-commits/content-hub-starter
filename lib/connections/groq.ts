import { getJson, missing, type Connection } from './types';

export const groq: Connection = {
  id: 'groq',
  name: 'Groq',
  what: 'Transcribes every outlier reel (Whisper). The free plan is enough.',
  keys: [{ name: 'GROQ_API_KEY', label: 'API key', where: 'console.groq.com → API Keys' }],
  usedBy: ['Research scan'],
  required: true,
  async check(env) {
    const key = env.GROQ_API_KEY;
    if (!key) return missing('GROQ_API_KEY');
    const { status } = await getJson('https://api.groq.com/openai/v1/models', { headers: { Authorization: `Bearer ${key}` } });
    if (status === 401) return { ok: false, detail: 'Groq refused this key. Copy it again.' };
    if (status !== 200) return { ok: false, detail: `Groq answered ${status}.` };
    return { ok: true, detail: 'Key works' };
  },
};
