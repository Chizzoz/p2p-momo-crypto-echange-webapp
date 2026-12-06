import React, { useEffect, useState } from 'react';
import { lookupPrimaryName, shortenAddress } from '@/lib/ens';

export function useEnsProfile(address?: string | null): {
  name: string | null;
  avatar: string | null;
} {
  const [profile, setProfile] = useState<{ name: string | null; avatar: string | null }>({
    name: null,
    avatar: null,
  });

  useEffect(() => {
    let cancelled = false;
    setProfile({ name: null, avatar: null });
    void lookupPrimaryName(address).then(result => {
      if (!cancelled) {
        setProfile(result);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [address]);

  return profile;
}

export default function EnsAddress({
  address,
  className = '',
}: {
  address?: string | null;
  className?: string;
}) {
  const { name } = useEnsProfile(address);
  if (!address) {
    return <span className={className}>—</span>;
  }

  return (
    <span
      title={address}
      className={`${name ? '' : 'font-mono'} ${className}`.trim()}
    >
      {name || shortenAddress(address)}
    </span>
  );
}
