import { router } from '@inertiajs/react';
import React from 'react';
import ReactMarkdown from 'react-markdown';
import { sameOriginPath, setAssistantDockOpen } from '@/lib/assistantDock';

export default function AssistantReply({ body }: { body: string }) {
  return (
    <ReactMarkdown
      components={{
        a: ({ href, children }) => {
          const local = href ? sameOriginPath(href) : null;
          if (local) {
            return (
              <a
                href={local}
                className="font-medium text-emerald underline"
                onClick={event => {
                  event.preventDefault();
                  setAssistantDockOpen(true);
                  if (local.includes('#')) {
                    window.location.assign(local);
                    return;
                  }
                  router.visit(local);
                }}
              >
                {children}
              </a>
            );
          }
          if (href && /^https?:\/\//i.test(href)) {
            return (
              <a href={href} className="font-medium text-emerald underline" target="_blank" rel="noreferrer">
                {children}
              </a>
            );
          }
          return <span>{children}</span>;
        },
      }}
    >
      {body}
    </ReactMarkdown>
  );
}
