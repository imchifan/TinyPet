// When might Codex's limits be reset for everyone next? OpenAI does that now and then besides each account's own cycle; there is no
// schedule. codex-reset.com (free public API, condition: credit with a link where the data is shown; at most one request a
// minute) estimates the odds for the next 24 / 48 hours, and quick.rs `codex_forecast` fetches them.
export interface Forecast {
  p24: number;
  p48: number;
  /** ISO time of the last reset for everyone */
  last: string | null;
  /** OpenAI announced or hinted at one */
  official: boolean;
}
export const SOURCE = 'https://codex-reset.com/';

const day = (d: Date) => `${d.getMonth() + 1}月${d.getDate()}日`;
/** The day by which a reset is as likely as not. The site's model keeps the odds flat while waiting, so 48 h of p means a half-life of
 *  2 · ln ½ / ln(1 − p) days. */
export function halfWay(p48: number, now = new Date()): Date | null {
  const p = p48 / 100;
  if (!(p > 0.01) || p >= 1) return null;
  return new Date(now.getTime() + ((2 * Math.log(0.5)) / Math.log(1 - p)) * 86400_000);
}
export function ago(iso: string | null, now = new Date()): string {
  const h = iso ? (now.getTime() - Date.parse(iso)) / 3600_000 : NaN;
  return !(h >= 0) ? '' : h < 1 ? '刚刚重置过' : h < 24 ? `上次 ${Math.floor(h)} 小时前` : `上次 ${Math.floor(h / 24)} 天前`;
}
/** the line's main words and its small print */
export function forecastText(f: Forecast, now = new Date()): { when: string; note: string; last: string } {
  const d = halfWay(f.p48, now);
  const when = f.official ? '官方有预告，就快了' : f.p24 >= 50 ? '很可能 24 小时内' : f.p48 >= 50 ? '很可能 48 小时内' : d && d.getTime() - now.getTime() < 45 * 86400_000 ? `约 ${day(d)}前后` : '近期不太可能';
  return { when, note: `48 小时内可能性 ${Math.round(f.p48)}%`, last: ago(f.last, now) };
}
