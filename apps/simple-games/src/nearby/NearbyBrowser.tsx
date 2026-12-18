import { isGroupGameId, NEARBY_GAME_CODES } from '../app/nearbyGameIds';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNearbyBack } from './useNearbyBack';
import { useWaitingViewport } from './useWaitingViewport';
import { DiscoveryControls, NearbyListings } from './NearbyListings';
import { ConductAgreement, ConnectionOptions, NearbyNameField } from './SetupFields';
import type { DiscoveredPeer } from './discovery';
import { isWithheldHere } from '../app/iosWithheldGames';
import { useSettings } from '../state/SettingsContext';
import { IconBack } from '../ui/components/icons';
import { NearbyController } from './controller';
import { GAME_TITLES, loadNearbyGame, type NearbyGame } from './games';
import type { NearbyGameId } from './gameTypes';
import { useNearbyText } from './i18n';
import type { Transport } from './native';
import { isPlayerName } from './session';
import { readLocalHistory } from './history';
import { ReportDialog } from './ReportDialog';
import { listingKey, type ReportTarget } from './report';
import type { GroupSelection } from './GroupRoot';

/** Asked at render, not at import: the iOS app leaves some titles out (app/iosWithheldGames.ts). */
const supportedGames = (): NearbyGameId[] =>
  (Object.keys(NEARBY_GAME_CODES) as NearbyGameId[]).filter((id) => !isWithheldHere(id));

/** Browse all games without loading a board or starting a game handshake. */
export function NearbyBrowser({
  onExit,
  onChanged,
  onJoin,
  onJoinGroup,
  onOpenGame,
  onRegisterStop,
  visible = true,
}: {
  visible?: boolean;
  onExit: () => void;
  onChanged: () => void;
  onJoin: (controller: NearbyController, gameId: NearbyGameId, game: NearbyGame) => void;
  onJoinGroup?: (selection: GroupSelection) => void;
  onOpenGame?: (gameId: NearbyGameId) => void;
  onRegisterStop?: (stop: (() => Promise<void>) | null) => void;
}) {
  const { t } = useSettings();
  const n = useNearbyText();
  const [transport, setTransport] = useState<Transport>('ble');
  const [controller, setController] = useState<NearbyController | null>(null);
  const controllerRef = useRef<NearbyController | null>(null);
  const [selection, setSelection] = useState<DiscoveredPeer | null>(null);
  const [name, setName] = useState('');
  const nameEdited = useRef(false);
  const [storageError, setStorageError] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [report, setReport] = useState<ReportTarget | null>(null);
  const [hiddenListings, setHiddenListings] = useState<Set<string>>(new Set());
  const live = useRef(true);
  const handedOff = useRef(false);
  const shown = useRef(visible);
  shown.current = visible;
  const attempt = useRef(0);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const place = useRef<{ key: string; index: number; top: number; hidden: Set<string> } | null>(
    null,
  );
  const active = !!controller && controller.state !== 'ended';
  const height = useWaitingViewport(visible && !!selection);
  const available =
    controller?.state === 'discovering' &&
    !!selection &&
    controller.peers.some((p) => listingKey(p) === listingKey(selection));

  function choose(peer: DiscoveredPeer, row: HTMLButtonElement) {
    const list = body.current;
    if (!list || busy) return;
    place.current = {
      key: listingKey(peer),
      hidden: hiddenListings,
      index: Array.from(list.querySelectorAll('.nearby-peer')).indexOf(row),
      top: row.getBoundingClientRect().top - list.getBoundingClientRect().top,
    };
    setFailed(false);
    setAccepted(false);
    setSelection(peer);
  }

  const back = () => {
    if (!visible) return;
    if (report) {
      setReport(null);
      return;
    }
    if (selection && !busy) {
      setSelection(null);
      setFailed(false);
      return;
    }
    attempt.current += 1;
    void controllerRef.current?.stop();
    onExit();
  };
  useNearbyBack(back, visible);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      attempt.current += 1;
      // A selected game takes ownership of this exact connection. No stop/start
      // here: native peer identifiers belong to the current discovery run.
      if (!handedOff.current) void controllerRef.current?.stop();
    };
  }, []);
  useEffect(() => {
    if (visible) return;
    attempt.current += 1;
    setBusy(false);
    setSelection(null);
    setReport(null);
    if (!handedOff.current) void controllerRef.current?.stop();
  }, [visible]);
  useEffect(() => {
    onRegisterStop?.(async () => {
      await controllerRef.current?.stop();
    });
    return () => onRegisterStop?.(null);
  }, [onRegisterStop]);
  useLayoutEffect(() => {
    if (!visible || !body.current) {
      place.current = null;
      return;
    }
    const list = body.current;
    const previous = !selection && place.current;
    if (previous && active) {
      const rows = list.querySelectorAll<HTMLButtonElement>('.nearby-peer');
      const index = controller.peers
        .filter((peer) => peer.roomName && !previous.hidden.has(listingKey(peer)))
        .findIndex((peer) => listingKey(peer) === previous.key);
      const row = rows[index >= 0 ? index : Math.min(previous.index, rows.length - 1)];
      place.current = null;
      if (row) {
        const target = Math.max(0, Math.min(previous.top, list.clientHeight - row.offsetHeight));
        list.scrollTop +=
          row.getBoundingClientRect().top - list.getBoundingClientRect().top - target;
        row.focus({ preventScroll: true });
        return;
      }
    }
    if (!selection) place.current = null;
    // An expired search must not take a name out from under the keyboard.
    if (!previous && !active && controller && list.contains(document.activeElement)) return;
    list.scrollTop = 0;
    (status.current ?? titleRef.current)?.focus({ preventScroll: true });
  }, [selection, visible, active, controller]);
  useEffect(() => {
    if (!selection || nameEdited.current) return;
    let current = true;
    void readLocalHistory()
      .then((data) => {
        if (!current) return;
        setStorageError(false);
        if (!nameEdited.current && data.displayName) setName(data.displayName);
      })
      .catch(() => {
        if (current) setStorageError(true);
      });
    return () => {
      current = false;
    };
  }, [selection]);

  const search = async () => {
    if (busy || active || !visible) return;
    const request = ++attempt.current;
    setBusy(true);
    await controllerRef.current?.stop();
    if (!live.current || !shown.current || request !== attempt.current) return;
    setFailed(false);
    setSelection(null);
    setHiddenListings(new Set());
    const next = new NearbyController(
      { host: false, gameId: null, name: '', roomName: '', chatEnabled: false, transport },
      onChanged,
    );
    controllerRef.current = next;
    setController(next);
    setBusy(false);
    await next.start();
  };
  const join = async () => {
    if (!controller || !selection || !available || busy || !accepted || !isPlayerName(name.trim()))
      return;
    const request = ++attempt.current;
    const current = () => live.current && shown.current && request === attempt.current;
    setBusy(true);
    setFailed(false);
    try {
      if (isGroupGameId(selection.gameId)) {
        await controller.stop();
        if (!current()) return;
        onJoinGroup?.({
          gameId: selection.gameId,
          name: name.trim(),
          roomName: selection.roomName,
          label: selection.name,
          transport,
        });
        return;
      }
      const game = await loadNearbyGame(selection.gameId);
      if (!current()) return;
      if (
        controller.state !== 'discovering' ||
        !controller.peers.some((peer) => listingKey(peer) === listingKey(selection))
      )
        return;
      const connected = await controller.connectToGame(selection.id, name.trim(), game.adapter);
      if (!current()) return;
      if (!connected) {
        setFailed(true);
        return;
      }
      handedOff.current = true;
      onJoin(controller, selection.gameId, game);
    } catch {
      if (current()) setFailed(true);
    } finally {
      if (current()) setBusy(false);
    }
  };
  const openGame = async (gameId: NearbyGameId) => {
    if (!onOpenGame || busy || !visible) return;
    const request = ++attempt.current;
    const current = () => live.current && shown.current && request === attempt.current;
    setBusy(true);
    setFailed(false);
    try {
      // Leave discovery before mounting a solo game's home. Never reuse this
      // discovery connection or load an adapter for this navigation shortcut.
      await controllerRef.current?.stop();
      if (current()) onOpenGame(gameId);
    } catch {
      if (current()) setFailed(true);
    } finally {
      if (current()) setBusy(false);
    }
  };

  const browsing = active && !selection;
  const stopped = controller?.state === 'ended' && controller.reason !== 'ended';
  const method = n(transport === 'ble' ? 'bluetooth' : 'wifi');
  return (
    <div className="screen nearby-screen nearby-browser" style={{ height }}>
      <header className="screen-header" inert={report !== null}>
        <button className="icon-btn" type="button" aria-label={n('back')} onClick={back}>
          <IconBack />
        </button>
        <h1 className={browsing ? 'visually-hidden' : 'nearby-title'} tabIndex={-1} ref={titleRef}>
          {selection ? n('join') : t('findNearbyOpponents')}
        </h1>
        {browsing ? (
          <DiscoveryControls
            method={method}
            status={status}
            busy={busy}
            onStop={() => void controller.stop()}
          />
        ) : (
          <span className="icon-btn-placeholder" />
        )}
      </header>
      <main ref={body} className="nearby-stack nearby-browser-body" inert={report !== null}>
        {selection ? (
          <form
            className="nearby-join-form"
            aria-busy={busy}
            onSubmit={(event) => {
              event.preventDefault();
              void join();
            }}
          >
            <section className="nearby-card nearby-selection">
              <h2 dir="auto">{selection.roomName}</h2>
              <p>
                {GAME_TITLES[selection.gameId]} · {method}
              </p>
            </section>
            {!available && !busy && (
              <p className="nearby-warning" role="status">
                {n('listingUnavailable')}
              </p>
            )}
            <NearbyNameField
              disabled={busy}
              value={name}
              onChange={(value) => {
                nameEdited.current = true;
                setName(value);
              }}
            />
            <ConductAgreement accepted={accepted} disabled={busy} onChange={setAccepted} />
            <button
              className="btn btn-primary"
              disabled={busy || !available || !accepted || !isPlayerName(name.trim())}
            >
              {n(busy ? 'connecting' : 'join')}
            </button>
          </form>
        ) : browsing ? (
          <NearbyListings
            peers={controller.peers}
            hidden={hiddenListings}
            setHidden={setHiddenListings}
            busy={busy}
            onChoose={choose}
            onReport={setReport}
          />
        ) : (
          <>
            <p className="nearby-note">{n('browseHint')}</p>
            <ConnectionOptions transport={transport} onChange={setTransport} disabled={busy} />
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={() => void search()}
            >
              {n('search')}
            </button>
          </>
        )}
        {stopped && !selection && (
          <p className="nearby-warning" role="status">
            {n(controller.reason)}
          </p>
        )}
        {failed && !stopped && !controller?.storageFailed && (
          <p className="nearby-warning" role="alert">
            {n('connectionError')}
          </p>
        )}
        {(storageError || controller?.storageFailed) && (
          <p className="nearby-warning" role="alert">
            {n('storageError')}
          </p>
        )}
        {!selection && onOpenGame && (
          <section className="nearby-supported-games" aria-labelledby="nearby-supported-title">
            <h2 id="nearby-supported-title">{n('supportedGames')}</h2>
            <ul>
              {supportedGames().map((gameId) => (
                <li key={gameId}>
                  <a
                    href={`?game=${gameId}`}
                    aria-disabled={busy || !visible}
                    tabIndex={busy || !visible ? -1 : undefined}
                    onClick={(event) => {
                      event.preventDefault();
                      void openGame(gameId);
                    }}
                  >
                    {GAME_TITLES[gameId]}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
      {visible && report && <ReportDialog target={report} onClose={() => setReport(null)} />}
    </div>
  );
}
