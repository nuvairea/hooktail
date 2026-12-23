import Link from 'next/link';
import Form from 'next/form';
import { headers } from 'next/headers';
import { neon } from '@neondatabase/serverless';
import CopyButton from './copy-button';
import { type Row, timeAgo, ago, timeUntil, size, formatBody, preview } from './format';
import { Json, MethodPill, KeyValueList } from './parts';
import { notFound } from 'next/navigation';
import Refresher from './refresher';
import Shortcuts from './shortcuts';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false,
    },
  },
};

export const dynamic = 'force-dynamic';

export default async function InspectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ r?: string; tab?: string; m?: string; q?: string }> }) {
  const { id } = await params;
  const { r, tab = 'body', m = 'all', q = '' } = await searchParams;

  const sql = neon(process.env.DATABASE_URL_POOLED!);

  const bin = await sql`
    SELECT expires_at FROM bins
    WHERE id = ${id} AND expires_at > now()
  `;
  if (bin.length === 0) notFound();
  const expiresAt = bin[0].expires_at;

  const rows = (await sql`
    SELECT id, method, path, headers, query, body, created_at
    FROM requests
    WHERE bin_id = ${id}
    ORDER BY created_at DESC
  `) as Row[];

  const needle = q.trim().toLowerCase();
  const searched = needle ? rows.filter((x) => [x.path, x.query, x.body].some((f) => (f ?? '').toLowerCase().includes(needle))) : rows;

  // method filter: counts come from all rows, the list shows only the active method
  const counts = new Map<string, number>();
  for (const x of searched) counts.set(x.method, (counts.get(x.method) ?? 0) + 1);
  const methods = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const active = methods.some(([name]) => name.toLowerCase() === m.toLowerCase()) ? m.toLowerCase() : 'all';
  const visible = active === 'all' ? searched : searched.filter((x) => x.method.toLowerCase() === active);
  const mq = active === 'all' ? '' : `&m=${active}`;
  const sq = needle ? `&q=${encodeURIComponent(q.trim())}` : '';
  const hitsIn = (x: Row) => (needle ? (['path', 'query', 'body'] as const).filter((f) => (x[f] ?? '').toLowerCase().includes(needle)) : []);

  const h = await headers();
  const proto = h.get('x-forwarded-proto') ?? 'http';
  const binUrl = `${proto}://${h.get('host')}/b/${id}`;

  const selected = visible.find((x) => String(x.id) === r) ?? visible[0];

  // on phones: show the list OR the detail. on desktop: both.
  const mobileDetail = Boolean(r) && visible.some((x) => String(x.id) === r);
  const hideOnMobile = visible.length > 0 && !mobileDetail;

  let curl = '';
  let copyText = '';
  let copyLabel = 'copy body';
  let queryEntries: [string, string][] = [];
  if (selected) {
    const ct = selected.headers['content-type'];
    curl = [`curl -X ${selected.method} '${binUrl}${selected.path ?? ''}'`, ct && `-H 'content-type: ${ct}'`, selected.body && `-d '${selected.body.replace(/'/g, "'\\''")}'`]
      .filter(Boolean)
      .join(' ');

    queryEntries = [...new URLSearchParams(selected.query ?? '')];
    if (tab === 'headers') {
      copyText = JSON.stringify(selected.headers, null, 2);
      copyLabel = 'copy headers';
    } else if (tab === 'query') {
      copyText = selected.query ?? '';
      copyLabel = 'copy query';
    } else {
      copyText = selected.body ?? '';
    }
  }
  const body = formatBody(selected?.body ?? null, selected?.headers['content-type']);

  return (
    <div className='min-h-dvh md:grid md:grid-cols-[360px_1fr] md:pb-12'>
      <Refresher />
      <Shortcuts ids={visible.map((x) => String(x.id))} selectedId={selected ? String(selected.id) : null} tab={['headers', 'query'].includes(tab) ? tab : 'body'} suffix={mq + sq} />
      {/* left pane: bin info + request list */}
      <aside className={`border-line p-5 md:block md:border-r ${mobileDetail ? 'hidden' : ''}`}>
        <p className='text-white'>
          <span className='mr-2 text-accent'>●</span>hooktail
        </p>
        <p className='mt-1 text-xs'>
          {rows.length === 0 ? 'waiting' : `${rows.length} requests`} · expires in {timeUntil(expiresAt)}
        </p>

        <div className='mt-5 rounded-lg border border-line bg-panel p-4'>
          <p className='text-[11px]'>send requests to</p>
          <div className='mt-2 flex items-center justify-between gap-3'>
            <p title={binUrl} className='min-w-0 truncate text-white'>
              {binUrl}
            </p>
            <CopyButton text={binUrl} label='copy' />
          </div>
          <p className='mt-3 break-all rounded-md border border-line bg-bg p-3 text-[11px]'>$ curl -X POST {binUrl} -d &apos;hello&apos;</p>
        </div>

        {rows.length > 0 && (
          <>
            <Form action={`/inspect/${id}`} className='mt-5 flex items-center gap-2 border-b border-line focus-within:border-accent'>
              <span aria-hidden='true' className='text-accent'>
                ❯
              </span>
              <input
                type='text'
                enterKeyHint='search'
                name='q'
                defaultValue={q}
                placeholder='search path, query, body'
                autoComplete='off'
                className='h-10 min-w-0 flex-1 bg-transparent text-xs text-white caret-accent outline-none placeholder:text-muted'
              />
              {active !== 'all' && <input type='hidden' name='m' value={active} />}
              {needle && (
                <Link href={`/inspect/${id}${mq.replace('&', '?')}`} aria-label='clear search' className='text-xs'>
                  ✕
                </Link>
              )}
            </Form>
            {needle && (
              <p className='mt-2 text-[11px]'>
                {searched.length} {searched.length === 1 ? 'match' : 'matches'}
              </p>
            )}
          </>
        )}

        {rows.length > 0 && (
          <div className='subtle-scroll mt-5 flex gap-4 overflow-x-auto whitespace-nowrap border-b border-line pb-1 text-[11px]'>
            <Link href={`/inspect/${id}${sq.replace('&', '?')}`} className={active === 'all' ? 'text-accent' : ''}>
              {active === 'all' && '· '}all {searched.length}
            </Link>
            {methods.map(([method, n]) => {
              const key = method.toLowerCase();
              return (
                <Link key={method} href={`?m=${key}${sq}`} className={active === key ? 'text-accent' : ''}>
                  {active === key && '· '}
                  {key} {n}
                </Link>
              );
            })}
          </div>
        )}

        <div className='mt-4 space-y-1'>
          {visible.map((x) => (
            <Link
              key={x.id}
              data-row={x.id}
              href={`?r=${x.id}${mq}${sq}`}
              className={`flex items-start gap-3 rounded-lg p-3 hover:bg-panel ${selected && x.id === selected.id ? 'md:bg-[#181818]' : ''}`}
            >
              <MethodPill method={x.method} className='w-14 shrink-0 pt-0.5' />
              <span className='min-w-0 flex-1'>
                <span className='block truncate text-white'>{x.path || '/'}</span>
                <span className='block truncate text-[11px]'>
                  {hitsIn(x).length > 0 && <span className='text-accent'>in {hitsIn(x).join(', ')} · </span>}
                  {preview(x)}
                </span>
              </span>
              <span className='shrink-0 whitespace-nowrap pt-0.5 text-[11px]'>
                {size(x.body)} · {ago(x.created_at)}
              </span>
            </Link>
          ))}
        </div>

        {rows.length > 0 && visible.length === 0 && (
          <div className='mt-4 flex flex-col items-center rounded-lg border border-dashed border-line px-6 py-8 text-center'>
            <p className='text-white'>no matches</p>
            <p className='mt-2 text-xs'>nothing in this bin has &quot;{q.trim()}&quot; in its path, query or body.</p>
            <Link href={`/inspect/${id}${mq.replace('&', '?')}`} className='mt-4 rounded-lg border border-line px-4 py-2 text-xs text-white'>
              clear search
            </Link>
          </div>
        )}

        {rows.length === 0 && (
          <div className='mt-5 flex min-h-72 flex-col items-center justify-center rounded-lg border border-dashed border-line px-6 text-center md:hidden'>
            <span className='mb-4 text-2xl text-accent'>●</span>
            <p className='text-white'>waiting for requests</p>
            <p className='mt-2 text-xs'>send any http request to your url. it shows up here within a couple of seconds.</p>
          </div>
        )}
      </aside>

      {/* right pane: selected request */}
      <section className={`p-5 md:block md:p-8 ${hideOnMobile ? 'hidden' : ''} ${rows.length === 0 ? 'hidden md:block' : ''}`}>
        {rows.length === 0 && (
          <div className='flex min-h-80 flex-col items-center justify-center rounded-lg border border-dashed border-line text-center'>
            <span className='mb-4 text-2xl text-accent'>●</span>
            <p className='text-white'>waiting for requests</p>
            <p className='mt-2 max-w-xs text-xs'>send any http request to your url. it shows up here within a couple of seconds.</p>
          </div>
        )}

        {selected && (
          <>
            <Link href={`/inspect/${id}${(mq + sq).replace('&', '?')}`} className='mb-6 block text-xs md:hidden'>
              ← requests
            </Link>

            <div className='flex items-center gap-3'>
              <MethodPill method={selected.method} />
              <span className='text-white'>{selected.path || '/'}</span>
            </div>
            <p className='mt-2 text-[11px]'>
              {timeAgo(selected.created_at)} · {size(selected.body)} · {selected.headers['content-type'] ?? 'no content-type'}
            </p>

            <div className='mt-6 flex border-b border-line text-xs'>
              {['body', 'headers', 'query'].map((t) => (
                <Link key={t} href={`?r=${selected.id}&tab=${t}${mq}${sq}`} className={`-mb-px flex-1 border-b-2 py-3 text-center ${tab === t ? 'border-accent text-accent' : 'border-transparent'}`}>
                  {t}
                </Link>
              ))}
            </div>

            <div className='mt-4'>
              {tab === 'body' && (
                <div className='overflow-hidden rounded-lg border border-line bg-panel p-4 text-xs'>
                  <pre className='w-full max-w-full whitespace-pre-wrap wrap-anywhere'>{!body.text ? 'no body' : body.json ? <Json text={body.text} /> : body.text}</pre>
                </div>
              )}
              {tab === 'headers' && <KeyValueList entries={Object.entries(selected.headers)} empty='no headers' />}
              {tab === 'query' && <KeyValueList entries={queryEntries} empty='no query params' />}
            </div>

            <div className='mt-6 flex flex-col gap-3 md:flex-row'>
              <CopyButton text={curl} label='copy as curl' primary shortcut='curl' />
              <CopyButton text={copyText} label={copyLabel} shortcut='body' />
            </div>
          </>
        )}
      </section>
    </div>
  );
}
