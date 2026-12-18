import {
  useId,
  useLayoutEffect,
  useRef,
  type Dispatch,
  type Ref,
  type SetStateAction,
} from 'react';
import { isGroupGameId, NEARBY_CAPACITY } from '../app/nearbyGameIds';
import { useSettings } from '../state/SettingsContext';
import { filteredNearbyText } from './contentFilter';
import type { DiscoveredPeer } from './discovery';
import { GAME_TITLES } from './games';
import { useNearbyText } from './i18n';
import { listingKey, type ReportTarget } from './report';

/** Same stop action whether discovery began on the collection or a title. */
export function DiscoveryControls({
  method,
  onStop,
  status,
  busy = false,
  inert = false,
}: {
  method: string;
  onStop: () => void;
  status?: Ref<HTMLParagraphElement>;
  busy?: boolean;
  inert?: boolean;
}) {
  const n = useNearbyText();
  return (
    <div className="nearby-discovery" inert={inert}>
      <p role="status" ref={status} tabIndex={-1}>
        <strong>{method}</strong>
        <span>{n('searching')}</span>
      </p>
      <button
        type="button"
        className="btn btn-ghost nearby-discovery-button"
        disabled={busy}
        onClick={onStop}
      >
        {n('stopSearch')}
      </button>
    </div>
  );
}

type Actions = {
  busy: boolean;
  onChoose: (peer: DiscoveredPeer, row: HTMLButtonElement) => void;
  onReport: (target: ReportTarget) => void;
};

/** A hide applies only to this exact listing during one search. Keep an undo
 * where the last hidden row was, even in a long, changing discovery list. */
export function NearbyListings({
  peers,
  hidden,
  setHidden,
  ...actions
}: Actions & {
  peers: readonly DiscoveredPeer[];
  hidden: Set<string>;
  setHidden: Dispatch<SetStateAction<Set<string>>>;
}) {
  const n = useNearbyText();
  const last = [...hidden].reverse().find((key) => peers.some((peer) => listingKey(peer) === key));
  const rows = peers.filter((peer) => {
    const key = listingKey(peer);
    return peer.roomName && (!hidden.has(key) || key === last);
  });
  return (
    <div className="nearby-listings">
      {rows.length === 0 && <p className="nearby-note">{n('noPeers')}</p>}
      {rows.map((peer) => {
        const key = listingKey(peer);
        return (
          <Listing
            key={key}
            peer={peer}
            hidden={key === last}
            toggle={() =>
              setHidden((old) => {
                const next = new Set(old);
                if (!next.delete(key)) next.add(key);
                return next;
              })
            }
            {...actions}
          />
        );
      })}
    </div>
  );
}

function Listing({
  peer,
  hidden,
  toggle,
  busy,
  onChoose,
  onReport,
}: Actions & {
  peer: DiscoveredPeer;
  hidden: boolean;
  toggle: () => void;
}) {
  const { t } = useSettings();
  const n = useNearbyText();
  const id = useId();
  const action = useRef<HTMLButtonElement>(null);
  const returnHere = useRef(false);
  useLayoutEffect(() => {
    if (returnHere.current) action.current?.focus();
    returnHere.current = false;
  }, [hidden]);
  const change = () => {
    returnHere.current = true;
    toggle();
  };
  if (hidden) {
    return (
      <div className="nearby-hidden-listing">
        <p className="nearby-note" role="status" id={id}>
          {n('hideListingHint')}
        </p>
        <button
          ref={action}
          type="button"
          className="btn btn-ghost"
          disabled={busy}
          onClick={change}
          aria-describedby={id}
        >
          {t('undo')}
        </button>
      </div>
    );
  }
  const title = GAME_TITLES[peer.gameId];
  const room = filteredNearbyText(peer.roomName, n('contentHidden'));
  const seats = isGroupGameId(peer.gameId)
    ? n('groupSeatCount', { count: NEARBY_CAPACITY[peer.gameId] })
    : n('participants', { count: 1, capacity: 2 });
  return (
    <article className="nearby-listing" aria-labelledby={id}>
      <button
        type="button"
        ref={action}
        className="nearby-peer"
        id={id}
        aria-label={`${room} ${title} ${seats}`}
        disabled={busy}
        onClick={(event) => onChoose(peer, event.currentTarget)}
      >
        <strong dir="auto">{room}</strong>
        <span>{title}</span>
        <span>{seats}</span>
      </button>
      <div className="nearby-actions nearby-listing-actions">
        <button
          type="button"
          className="btn btn-ghost"
          disabled={busy}
          onClick={change}
          aria-describedby={id}
        >
          {n('hideListing')}
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={busy}
          aria-describedby={id}
          onClick={() => onReport({ title, content: peer.roomName })}
        >
          {n('report')}
        </button>
      </div>
    </article>
  );
}
