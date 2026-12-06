import { loadAgentKeys, type AgentKey } from './gate.ts';

export type WhoamiBody = {
  id: string;
  scopes: string[];
  max_usdt_per_action: string;
  max_usdt_per_day: string;
  allowlist: string[];
};

export function keyFromWhoami(secret: string, body: WhoamiBody): AgentKey {
  const [key] = loadAgentKeys(JSON.stringify([{
    id: body.id,
    secret,
    scopes: body.scopes,
    max_usdt_per_action: body.max_usdt_per_action,
    max_usdt_per_day: body.max_usdt_per_day,
    allowlist: body.allowlist,
  }]));
  return key;
}

export async function fetchWhoami(
  baseUrl: string,
  secret: string,
  fetchImpl: typeof fetch = fetch,
): Promise<AgentKey> {
  const url = new URL('/api/agent/v1/whoami', baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`);
  const response = await fetchImpl(url, {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${secret}`,
    },
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 401) {
    throw new Error('Agent API key was not recognized.');
  }
  if (!response.ok) {
    throw new Error(`Agent key lookup returned ${response.status}.`);
  }
  return keyFromWhoami(secret, (await response.json()) as WhoamiBody);
}
