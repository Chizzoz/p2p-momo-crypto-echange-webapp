import { ethers } from 'ethers';

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

type EnsProfile = {
  name: string | null;
  avatar: string | null;
};

const cache = new Map<string, Promise<EnsProfile>>();

function mainnetProvider(): ethers.providers.StaticJsonRpcProvider {
  const key = import.meta.env.VITE_ALCHEMY_API_KEY as string | undefined;
  const url = key
    ? `https://eth-mainnet.g.alchemy.com/v2/${key}`
    : 'https://ethereum-rpc.publicnode.com';

  return new ethers.providers.StaticJsonRpcProvider(url, 1);
}

let provider: ethers.providers.StaticJsonRpcProvider | null = null;

function providerOnce(): ethers.providers.StaticJsonRpcProvider {
  provider ??= mainnetProvider();
  return provider;
}

export function shortenAddress(value?: string | null, head = 6, tail = 4): string {
  const text = String(value || '');
  if (text.length <= head + tail + 1) {
    return text;
  }
  return `${text.slice(0, head)}…${text.slice(-tail)}`;
}

export function lookupPrimaryName(address?: string | null): Promise<EnsProfile> {
  const key = String(address || '').toLowerCase();
  if (!ADDRESS.test(key)) {
    return Promise.resolve({ name: null, avatar: null });
  }
  const cached = cache.get(key);
  if (cached) {
    return cached;
  }
  const pending = readProfile(key).catch(() => ({ name: null, avatar: null }));
  cache.set(key, pending);
  return pending;
}

async function readProfile(address: string): Promise<EnsProfile> {
  const rpc = providerOnce();
  const name = await rpc.lookupAddress(address);
  if (!name) {
    return { name: null, avatar: null };
  }
  let avatar: string | null = null;
  try {
    const resolver = await rpc.getResolver(name);
    const found = await resolver?.getAvatar();
    if (typeof found === 'string' && found.startsWith('https://')) {
      avatar = found;
    }
  } catch {
    avatar = null;
  }
  return { name, avatar };
}

export async function resolveEnsInput(input: string): Promise<string | null> {
  const value = input.trim();
  if (ADDRESS.test(value)) {
    return value.toLowerCase();
  }
  if (!value.includes('.')) {
    return null;
  }
  try {
    const address = await providerOnce().resolveName(value);
    return address ? address.toLowerCase() : null;
  } catch {
    return null;
  }
}
