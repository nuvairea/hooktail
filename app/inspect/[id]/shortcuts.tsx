'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

const TABS = ['body', 'headers', 'query'];

const GROUPS: { name: string; items: [string, string][] }[] = [
  {
    name: 'move',
    items: [
      ['j / k', 'next / previous request'],
      ['/', 'focus search'],
      ['esc', 'leave search'],
    ],
  },
  {
    name: 'copy',
    items: [
      ['c', 'copy as curl'],
      ['b', 'copy current tab'],
    ],
  },
  { name: 'tabs', items: [['1 / 2 / 3', 'body / headers / query']] },
];

function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className='rounded border border-line bg-bg px-2.5 py-0.5 text-xs text-white'>{children}</kbd>;
}

export default function Shortcuts({ ids, selectedId, tab, suffix }: { ids: string[]; selectedId: string | null; tab: string; suffix: string }) {
  const router = useRouter();
  const [help, setHelp] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);

  // keep the selected row visible while moving with j/k
  useEffect(() => {
    if (!selectedId) return;
    document.querySelector(`[data-row='${selectedId}']`)?.scrollIntoView({ block: 'nearest' });
  }, [selectedId]);

  useEffect(() => {
    if (help) dialog.current?.focus();
  }, [help]);

  useEffect(() => {
    const open = (next: string) => router.replace(next, { scroll: false });

    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);

      if (e.key === 'Escape') {
        if (help) setHelp(false);
        else if (typing) el?.blur();
        return;
      }
      if (typing) return;

      if (e.key === '?') {
        setHelp((h) => !h);
        return;
      }
      if (help) return;

      if (e.key === '/') {
        e.preventDefault();
        document.querySelector<HTMLInputElement>('input[name=q]')?.focus();
      } else if (e.key === 'j' || e.key === 'k') {
        const at = ids.indexOf(selectedId ?? '');
        const next = Math.min(ids.length - 1, Math.max(0, at + (e.key === 'j' ? 1 : -1)));
        if (ids.length > 0 && next !== at) open(`?r=${ids[next]}&tab=${tab}${suffix}`);
      } else if (e.key === 'c') {
        document.querySelector<HTMLButtonElement>('[data-copy=curl]')?.click();
      } else if (e.key === 'b') {
        document.querySelector<HTMLButtonElement>('[data-copy=body]')?.click();
      } else if (['1', '2', '3'].includes(e.key) && selectedId) {
        open(`?r=${selectedId}&tab=${TABS[Number(e.key) - 1]}${suffix}`);
      }
    }

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ids, selectedId, tab, suffix, help, router]);

  return (
    <>
      {/* hint bar: only where there is a keyboard and room for it */}
      <footer className='fixed inset-x-0 bottom-0 hidden items-center gap-6 border-t border-line bg-bg px-5 py-3 text-[11px] md:pointer-fine:flex'>
        {[
          ['/', 'search'],
          ['j/k', 'move'],
          ['c', 'curl'],
          ['b', 'body'],
          ['1-3', 'tabs'],
        ].map(([k, label]) => (
          <span key={k}>
            <b className='font-semibold text-white'>{k}</b> {label}
          </span>
        ))}
        <button onClick={() => setHelp(true)} className='cursor-pointer'>
          <b className='font-semibold text-white'>?</b> help
        </button>
      </footer>

      {help && (
        <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-5' onClick={() => setHelp(false)}>
          <div
            ref={dialog}
            tabIndex={-1}
            role='dialog'
            aria-modal='true'
            aria-label='keyboard shortcuts'
            onClick={(e) => e.stopPropagation()}
            className='w-full max-w-md rounded-xl border border-line bg-panel p-6 shadow-2xl outline-none'
          >
            <div className='flex items-center justify-between'>
              <span className='text-base font-semibold text-white'>shortcuts</span>
              <button onClick={() => setHelp(false)} aria-label='close shortcuts' className='cursor-pointer'>
                <Kbd>esc</Kbd>
              </button>
            </div>
            {GROUPS.map((g) => (
              <div key={g.name} className='mt-6'>
                <p className='text-xs'>{g.name}</p>
                {g.items.map(([k, label]) => (
                  <div key={k} className='flex items-center justify-between py-2 text-[13px] text-white'>
                    <span>{label}</span>
                    <Kbd>{k}</Kbd>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
