import React from 'react';
import { explorerTxUrl } from '@/lib/chain';

export default function ExplorerTxLink({
  hash,
  href,
}: {
  hash?: string | null;
  href?: string | null;
}) {
  const url = href || explorerTxUrl(hash);
  if (!url) {
    return null;
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="text-xs font-semibold text-emerald hover:underline"
    >
      View on explorer
    </a>
  );
}
