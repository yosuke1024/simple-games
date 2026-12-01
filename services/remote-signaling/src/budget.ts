import { LIMITS } from './policy';
export interface Counters {
  day: number;
  hour: number;
  daily: number;
  hourly: number;
  ips: Record<string, number>;
}
/** Pure admission transition. Its result is durably committed before admitting a room. */
export function admit(previous: Counters | undefined, ip: string, now: number): Counters | null {
  const day = Math.floor(now / 86_400_000),
    hour = Math.floor(now / 3_600_000);
  const state: Counters =
    !previous || previous.day !== day
      ? { day, hour, daily: 0, hourly: 0, ips: {} }
      : { ...previous, ips: { ...previous.ips } };
  if (state.hour !== hour) {
    state.hour = hour;
    state.hourly = 0;
    state.ips = {};
  }
  if (
    state.daily >= LIMITS.roomsDay ||
    state.hourly >= LIMITS.roomsHour ||
    (state.ips[ip] ?? 0) >= LIMITS.ipRoomsHour
  )
    return null;
  state.daily++;
  state.hourly++;
  state.ips[ip] = (state.ips[ip] ?? 0) + 1;
  return state;
}
