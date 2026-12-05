import { apify } from './apify';
import { claude } from './claude';
import { gemini } from './gemini';
import { groq } from './groq';
import type { Connection } from './types';

/** Every connection the hub knows, in the order the Connections page shows them. Add new ones here. */
export const CONNECTIONS: Connection[] = [claude, apify, gemini, groq];

export type { Connection, CheckResult } from './types';
