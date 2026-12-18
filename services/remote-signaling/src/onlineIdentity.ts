export interface OnlineActor {
  accountId: string;
  clubId: string;
  memberId: string;
  epoch: number;
}
export function actorValid(value: unknown): value is OnlineActor {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.accountId === 'string' &&
    /^[a-f0-9]{32}$/.test(v.accountId) &&
    typeof v.clubId === 'string' &&
    /^[a-f0-9]{32}$/.test(v.clubId) &&
    typeof v.memberId === 'string' &&
    /^m_[A-Za-z0-9_-]{1,80}$/.test(v.memberId) &&
    Number.isSafeInteger(v.epoch) &&
    Number(v.epoch) > 0
  );
}
