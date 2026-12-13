const WIB = 'Asia/Jakarta';

function parts(iso: string | Date): Record<string, string> {
  const date = typeof iso === 'string' ? new Date(iso) : iso;
  const out: Record<string, string> = {};
  for (const part of new Intl.DateTimeFormat('en-GB', {
    timeZone: WIB,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
    weekday: 'long',
  }).formatToParts(date)) {
    out[part.type] = part.value;
  }
  return out;
}

export function wibDateKey(iso: string | Date): string {
  const p = parts(iso);
  return `${p.year}-${p.month}-${p.day}`;
}

export function wibHour(iso: string | Date): number {
  return Number(parts(iso).hour) % 24;
}

export function formatWibTime(iso: string | Date): string {
  return `${String(wibHour(iso)).padStart(2, '0')}.00`;
}

export function formatWibDate(iso: string | Date): string {
  return new Date(typeof iso === 'string' ? iso : iso.toISOString()).toLocaleDateString('id-ID', {
    timeZone: WIB,
    day: 'numeric',
    month: 'short',
  });
}

export function formatWibDay(iso: string | Date): string {
  return parts(iso).weekday ?? '';
}

export function formatWibDateTime(iso: string | Date): string {
  return `${formatWibDay(iso)} · ${formatWibDate(iso)} · jam ${formatWibTime(iso)} WIB`;
}

export function wibClock(date: Date = new Date()): string {
  const p = parts(date);
  return `${p.hour}:${p.minute}:${p.second}`;
}

export function relativeWibDay(dateKey: string, todayIso: string | Date = new Date()): string | null {
  const todayKey = wibDateKey(todayIso);
  const toDays = (key: string) => {
    const [y, m, d] = key.split('-').map(Number);
    return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  };
  const diff = toDays(dateKey) - toDays(todayKey);
  if (diff === -1) return 'Kemarin';
  if (diff === 0) return 'Hari ini';
  if (diff === 1) return 'Besok';
  if (diff === 2) return 'Lusa';
  return null;
}
