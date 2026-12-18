/** A compact, locale-independent mark for Club House online features. */
export const ONLINE_BETA_LABEL = 'BETA';

export function OnlineBetaMark() {
  return (
    <>
      {' '}
      <span className="online-beta-mark" role="img" aria-label={ONLINE_BETA_LABEL}>
        β
      </span>
    </>
  );
}
