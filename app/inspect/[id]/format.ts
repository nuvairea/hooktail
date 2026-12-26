export type Row = {
  id: string | number;
  method: string;
  path: string | null;
  headers: Record<string, string>;
  query: string | null;
  body: string | null;
  created_at: string | Date;
};

export function timeAgo(date: string | Date) {
  const s = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function timeUntil(date: string | Date) {
  const s = Math.max(0, Math.ceil((new Date(date).getTime() - Date.now()) / 1000));
  if (s < 60) return '<1m';
  const minutes = Math.ceil(s / 60);
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  if (hours === 0) return `${remainingMinutes}m`;
  return remainingMinutes === 0 ? `${hours}h` : `${hours}h ${remainingMinutes}m`;
}

export function size(body: string | null) {
  const n = Buffer.byteLength(body ?? '');
  return n < 1024 ? `${n} B` : `${(n / 1024).toFixed(1)} KB`;
}

function parse(value: string) {
  try {
    const parsed = JSON.parse(value);
    return parsed !== null && typeof parsed === 'object' ? parsed : value;
  } catch {
    return value;
  }
}

export function formatBody(body: string | null, contentType?: string) {
  if (!body) return { text: '', json: false };

  if (contentType?.startsWith('application/x-www-form-urlencoded')) {
    const params = new URLSearchParams(body);
    const result = Object.fromEntries(
      [...new Set(params.keys())].map((key) => {
        const values = params.getAll(key).map(parse);
        return [key, values.length === 1 ? values[0] : values];
      })
    );

    return {
      text: JSON.stringify(result, null, 2),
      json: true,
    };
  }

  try {
    return { text: JSON.stringify(JSON.parse(body), null, 2), json: true };
  } catch {
    return { text: body, json: false };
  }
}

export function ago(date: string | Date) {
  const s = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

// one-line payload preview for the request list
export function preview(x: { body: string | null; query: string | null; headers: Record<string, string> }) {
  const ct = x.headers['content-type'];
  const isForm = ct?.startsWith('application/x-www-form-urlencoded');
  const text = isForm ? formatBody(x.body, ct).text : (x.body ?? '');
  const b = text.slice(0, 160).replace(/\s+/g, ' ').trim();
  if (b) return b;
  return x.query ? `?${x.query}` : 'no body';
}
