/**
 * Shared settings for the whole collection, plus the About block that carries
 * the brand's honesty promises: the quiet ad/support message, the one-time
 * ad-removal purchase (never pushed, shown only here), and the open-source
 * links that let anyone verify the promises in code.
 *
 * External links open the system browser; offline they simply do nothing —
 * this screen itself must always render (docs/OFFLINE_POLICY.md).
 */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { COMMUNITY_URL, PRIVACY_URL, SOURCE_REPO_URL, TERMS_URL } from '@simple-games/brand';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import packageJson from '../../../package.json';
import { SettingsDisclosure, closeActiveSection } from './SettingsDisclosure';
import { GamePreferences } from './GamePreferences';
import { useSettingsData } from './useSettingsData';
import { filterGames } from '../../app/gameSearch';
import { availableGames } from '../../app/gameChannel';
import type { GameId } from '../../app/registry';
import { LANGUAGE_NAMES } from '../../i18n';
import {
  getAdRemovalOffer,
  type AdRemovalOffer,
  purchaseAdRemoval,
  restoreAdRemoval,
} from '../../monetization/adRemoval';
import { useAdRemovalPurchased, usePurchaseAvailable } from '../../monetization/useAdRemoval';
import { isNativeAdsPlatform } from '../../services/ads/banner';
import { showPrivacyOptions } from '../../services/ads/consent';
import { usePrivacyOptionsRequired } from '../../services/ads/useConsent';
import { isOnline, subscribeOnline } from '../../services/network';
import { useSettings } from '../../state/SettingsContext';
import { LANGUAGES, THEMES, type LanguageSetting } from '../../storage/schemas';
import { BrandFooter } from '../components/BrandFooter';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { SaveFailure, SettingsFeedback } from '../components/SettingsFeedback';
import { ListSearchInput } from '../components/ListSearchInput';
import {
  IconBack,
  IconChevronRight,
  IconStar,
  IconLanguage,
  IconTheme,
  IconSound,
  IconVibration,
  IconMotion,
  IconBackup,
  IconExternal,
  IconTrash,
} from '../components/icons';
import { Toggle } from '../components/Toggle';
import { useHardwareBackExit } from '../useHardwareBackExit';
import { useMenuEscape } from '../useMenuBack';
import { preventRepeatActivation } from '../keyboard';
import { focusTitle, navigateTitles } from '../titleNavigation';
import { returnPosition, visiblePageBounds } from '../returnPosition';
import { WebChromeSlot } from '../components/WebChromeSlot';
import { ExternalButton } from '../components/ExternalButton';

/**
 * About links. The privacy policy and terms are LINKS, not bundled text
 * (2026-08-02): the pages at pixapps.ai are the single source for both, so
 * there is one wording to keep honest instead of one per platform per
 * language. See PRIVACY_URL in packages/brand for why, and what a player can
 * still read with no connection.
 *
 * Both are the same shape as the source links beside them, including the
 * offline behaviour. Keep a focused row in place across connection
 * changes, but skip unavailable links in the tab order. Never reopen a
 * link automatically (docs/OFFLINE_POLICY.md).
 */
const OSS_LINKS = [
  { key: 'redditCommunity', url: COMMUNITY_URL },
  { key: 'viewSource', url: SOURCE_REPO_URL },
  { key: 'reportBug', url: `${SOURCE_REPO_URL}/issues` },
  { key: 'suggestGame', url: `${SOURCE_REPO_URL}/issues` },
  { key: 'viewLicenses', url: `${SOURCE_REPO_URL}/blob/main/LICENSE` },
  { key: 'privacyPolicy', url: PRIVACY_URL },
  { key: 'termsOfUse', url: TERMS_URL },
] as const;

/**
 * The backup's date, in the reader's language, for the confirmation. Falls
 * back to UTC: knowing WHICH backup is about to replace the
 * device matters more than knowing it in the local format, and `Intl` is the
 * one thing on this screen that can throw on an unexpected tag.
 */
function backupDate(iso: string, locale: string): string {
  try {
    return new Date(iso).toLocaleString(locale, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return new Date(iso).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  }
}

export interface SettingsScreenProps {
  onBack: () => void;
  /** Settings › Advanced › Club House: the shell loads the Club layer and opens it (club.md §2-1). */
  onOpenClub: (top: number) => void;
  clubTop?: number;
  onResetNearby?: () => Promise<void>;
  onBeforeRestore?: () => Promise<void>;
}

export function SettingsScreen({
  onBack,
  onOpenClub,
  clubTop,
  onResetNearby,
  onBeforeRestore,
}: SettingsScreenProps) {
  const { settings, updateSettings, retrySettingsSave, retrySettingsLoad, locale, t } =
    useSettings();
  const purchased = useAdRemovalPurchased();
  const purchasable = usePurchaseAvailable() && !purchased;
  /** Ads exist on this platform at all — false on the web build. */
  const adsExist = isNativeAdsPlatform();
  /**
   * UMP requires a way back into the privacy options form. Only true where
   * consent law asks for it, so most players never see this row
   * (docs/ADS_POLICY.md「同意(UMP)」).
   */
  const privacyOptionsRequired = usePrivacyOptionsRequired();
  const online = useSyncExternalStore(subscribeOnline, isOnline);
  const [offer, setOffer] = useState<AdRemovalOffer | null>(null);
  const [offerAttempt, setOfferAttempt] = useState(0);
  const [confirmPrice, setConfirmPrice] = useState<string | null>(null);
  const supportButton = useRef<HTMLButtonElement>(null);
  // On native the installed build's real version (from the release tag, via
  // Capacitor's App.getInfo) is the source of truth — package.json's version
  // field is never bumped and would otherwise show a permanently stale
  // number. The web build has no such tag, so it keeps package.json's value.
  const [displayVersion, setDisplayVersion] = useState(packageJson.version);
  const data = useSettingsData({ displayVersion, onResetNearby, onBeforeRestore });
  const { busy, writing, favoriteIds, feedback, question } = data;
  const confirmingPurchase = purchasable && offer?.kind === 'buy' && confirmPrice === offer.price;
  const pendingRestore = question && question !== 'reset' ? question : null;
  const leave = () => {
    if (!writing && !data.cancelRead()) onBack();
  };
  const header = useMenuEscape(leave);
  const club = useRef<HTMLButtonElement>(null);
  const languageName = (code: LanguageSetting) =>
    code === 'system' ? t('languageSystem') : LANGUAGE_NAMES[code];

  // A large system font can wrap the sticky title. Give the filter and
  // keyboard navigation the height it actually occupies after each reflow.
  useLayoutEffect(() => {
    const bar = header.current;
    const screen = bar?.parentElement;
    if (!bar || !screen || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (bar.offsetHeight) screen.style.setProperty('--settings-bar', `${bar.offsetHeight}px`);
    });
    observer.observe(bar);
    return () => observer.disconnect();
  }, [header]);

  useLayoutEffect(() => {
    const row = club.current;
    if (clubTop === undefined || !row) {
      header.current?.focus({ preventScroll: true });
      return;
    }
    // The other sections can be shorter now, and the device may have
    // rotated. Use the Club row itself as the anchor below the sticky bar.
    const first = visiblePageBounds().top + (header.current?.offsetHeight ?? 0);
    const y = returnPosition(row, { top: Math.max(first, clubTop), atStart: false });
    row.focus({ preventScroll: true });
    if (window.scrollY !== y) window.scrollTo(0, y);
  }, [clubTop, header]);

  // One listener. A confirmation has priority, then a cancellable read
  // or the open section being used. Elsewhere Back exits as usual.
  useHardwareBackExit(() => {
    if (writing || data.cancelRead()) return;
    if (!closeActiveSection()) onBack();
  });

  useEffect(() => {
    setOffer(null);
    setConfirmPrice(null);
    if (!purchasable || !adsExist) return;
    let cancelled = false;
    void getAdRemovalOffer().then((value) => {
      if (!cancelled) setOffer(value);
    });
    return () => {
      cancelled = true;
    };
  }, [purchasable, adsExist, offerAttempt]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let cancelled = false;
    void CapacitorApp.getInfo()
      .then((info) => {
        if (!cancelled) setDisplayVersion(info.version);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const status = feedback ? (
    <SettingsFeedback
      message={feedback.message}
      startY={feedback.startY}
      onCancel={data.canCancel ? data.cancelRead : undefined}
    />
  ) : null;

  return (
    <>
      <div
        className="screen settings-screen"
        inert={!!question || confirmingPurchase}
        onKeyDownCapture={preventRepeatActivation}
        onKeyDown={question || confirmingPurchase ? undefined : navigateTitles}
      >
        {/* Web build only — the shared PixApps header (docs/WEB_VERSION.md
          「サイトクローム」). Renders nothing on the native app. */}
        <WebChromeSlot />

        <header className="screen-header" ref={header} tabIndex={-1} aria-label={t('settings')}>
          <button
            type="button"
            className="icon-btn"
            aria-label={t('back')}
            disabled={writing}
            onClick={leave}
          >
            <IconBack />
          </button>
          <h1>{t('settings')}</h1>
          <span className="icon-btn-placeholder" />
        </header>

        <fieldset className="settings-list" disabled={writing}>
          <div className="settings-column">
            {retrySettingsSave ? (
              <SaveFailure retry={retrySettingsSave} />
            ) : (
              (retrySettingsLoad || data.retryFavoritesLoad) && (
                <SettingsFeedback
                  label={retrySettingsLoad ? undefined : t('favoritesHeading')}
                  message="settingsSectionLoadFailed"
                  onRetry={() => {
                    retrySettingsLoad?.();
                    void data.retryFavoritesLoad?.();
                  }}
                />
              )
            )}
            <div className="settings-panel settings-main">
              <label className="settings-row settings-choice">
                <span className="settings-row-label">
                  <IconLanguage />
                  {t('language')}
                </span>
                <span className="settings-language">
                  <span aria-hidden="true" className="settings-language-value">
                    {languageName(settings.language)}
                    <IconChevronRight />
                  </span>
                  <select
                    className="settings-select"
                    value={settings.language}
                    onChange={(event) =>
                      updateSettings({ language: event.target.value as LanguageSetting })
                    }
                  >
                    {LANGUAGES.map((code) => (
                      <option key={code} value={code}>
                        {languageName(code)}
                      </option>
                    ))}
                  </select>
                </span>
              </label>

              <div className="settings-row settings-choice">
                <span className="settings-row-label">
                  <IconTheme />
                  {t('theme')}
                </span>
                <div className="segmented" role="radiogroup" aria-label={t('theme')}>
                  {THEMES.map((theme, index) => (
                    <button
                      key={theme}
                      type="button"
                      role="radio"
                      aria-checked={settings.theme === theme}
                      tabIndex={settings.theme === theme ? 0 : -1}
                      className={`segment ${settings.theme === theme ? 'segment-active' : ''}`}
                      onClick={() => updateSettings({ theme })}
                      onKeyDown={(event) => {
                        if (
                          event.altKey ||
                          event.ctrlKey ||
                          event.metaKey ||
                          event.nativeEvent.isComposing
                        )
                          return;
                        let next: number;
                        switch (event.key) {
                          case 'ArrowLeft':
                          case 'ArrowUp':
                            next = (index + THEMES.length - 1) % THEMES.length;
                            break;
                          case 'ArrowRight':
                          case 'ArrowDown':
                            next = (index + 1) % THEMES.length;
                            break;
                          case 'Home':
                            next = 0;
                            break;
                          case 'End':
                            next = THEMES.length - 1;
                            break;
                          default:
                            return;
                        }
                        event.preventDefault();
                        const choice =
                          event.currentTarget.parentElement?.querySelectorAll('button')[next];
                        choice?.focus();
                        updateSettings({ theme: THEMES[next]! });
                      }}
                    >
                      {theme === 'system'
                        ? t('themeSystem')
                        : theme === 'light'
                          ? t('themeLight')
                          : t('themeDark')}
                    </button>
                  ))}
                </div>
              </div>

              <Toggle
                icon={<IconSound />}
                label={t('sound')}
                checked={settings.sound}
                onChange={(sound) => updateSettings({ sound })}
              />
              <Toggle
                icon={<IconVibration />}
                label={t('vibration')}
                checked={settings.vibration}
                onChange={(vibration) => updateSettings({ vibration })}
              />
              <Toggle
                icon={<IconMotion />}
                label={t('reducedMotion')}
                checked={settings.reducedMotion}
                onChange={(reducedMotion) => updateSettings({ reducedMotion })}
              />
            </div>

            <SettingsDisclosure
              id="settings-favorites"
              title={t('favoritesHeading')}
              icon={<IconStar />}
              count={favoriteIds.length}
            >
              {(keyboard, close) => (
                <FavoriteSettings
                  favoriteIds={favoriteIds}
                  keyboard={keyboard}
                  onClose={close}
                  retry={data.retryFavorites}
                  busy={busy}
                  onToggle={data.toggleFavorite}
                />
              )}
            </SettingsDisclosure>

            <GamePreferences revision={data.revision} />

            {/* Backup & Restore (issue #160). Simple Games keeps no account and
            no cloud save, so a file the player moves themselves is the whole
            of "I got a new phone" — and the only thing the app does is write
            it and read it back (docs/architecture/backup.md).

            No badge, no "you have not backed up in 30 days", no reminder.
            Two buttons that do what they say, and one line of text when
            there is something true to say (docs/PRODUCT_PRINCIPLES.md). */}
            <SettingsDisclosure
              id="settings-backup"
              title={t('backupTitle')}
              icon={<IconBackup />}
              detail={t('backupBody')}
              onClose={data.cancelRead}
            >
              <div className="settings-group">
                <p className="settings-note">{t('backupPrivacyNote')}</p>
                {/* Only where a purchase exists to be misunderstood — the web build
              sells nothing (docs/WEB_VERSION.md). */}
                {adsExist ? <p className="settings-note">{t('backupPurchaseNote')}</p> : null}
                {/* The file carries the Club House keys (docs/architecture/backup.md). */}
                <p className="settings-note">{t('backupClubNote')}</p>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busy}
                  onClick={(event) => data.exportBackup(event.currentTarget)}
                >
                  {t('backupExport')}
                </button>
                <button
                  ref={data.restoreButton}
                  type="button"
                  className="btn btn-ghost"
                  disabled={busy}
                  onClick={(event) => data.chooseBackup(event.currentTarget)}
                >
                  {t('backupRestore')}
                </button>
                {feedback &&
                  feedback.operation !== 'store' &&
                  feedback.operation !== 'reset' &&
                  status}
              </div>
            </SettingsDisclosure>

            {/* Ads & support: one quiet explanation, never a popup, never pushed.
            Absent where its own text would not be true — the web build shows no
            banner and sells nothing (docs/WEB_VERSION.md). */}
            {adsExist ? (
              <section className="settings-group" aria-label={t('removeAdsTitle')}>
                <h2 className="settings-group-title">{t('removeAdsTitle')}</h2>
                {purchased ? <p className="settings-note">{t('purchaseThanks')}</p> : null}
                <ul className="settings-note purchase-benefits">
                  <li>{t('adSupportBody')}</li>
                  <li>{t('adRemovalClubBenefit')}</li>
                  <li>{t('adRemovalRewardedExclusion')}</li>
                </ul>
                {purchasable ? (
                  <>
                    {offer?.kind === 'buy' ? (
                      <button
                        ref={supportButton}
                        type="button"
                        className="btn btn-secondary"
                        disabled={busy}
                        onClick={() => setConfirmPrice(offer.price)}
                      >
                        {t('removeAdsAction')} <span className="btn-note">{offer.price}</span>
                      </button>
                    ) : offer?.kind === 'owned' ? (
                      <p className="settings-note" role="status">
                        {t('adRemovalOwned')}
                      </p>
                    ) : offer?.kind === 'unavailable' ? (
                      <>
                        <p className="settings-note" role="status">
                          {t('adRemovalUnavailable')}
                        </p>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          disabled={busy}
                          onClick={() => setOfferAttempt((n) => n + 1)}
                        >
                          {t('gameLoadRetry')}
                        </button>
                      </>
                    ) : (
                      <p className="settings-note" role="status">
                        {t('operationPending')}
                      </p>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost"
                      disabled={busy}
                      onClick={(event) =>
                        data.store(event.currentTarget, restoreAdRemoval, 'adRemovalRestoreFailed')
                      }
                    >
                      {t('restorePurchase')}
                    </button>
                  </>
                ) : null}
                {feedback?.operation === 'store' && status}
              </section>
            ) : null}
          </div>
          <div className="settings-column">
            {/* The open-source links: the promises above are verifiable in code. */}
            <section className="settings-group" aria-label={t('aboutTitle')}>
              <div className="settings-about-heading">
                <h2 className="settings-group-title">{t('aboutTitle')}</h2>
                {/* Leave the caption's line in place if large text wraps. */}
                <span
                  id="settings-links-note"
                  style={{ visibility: online ? 'hidden' : 'visible' }}
                >
                  {t('externalLinksNeedInternet')}
                </span>
              </div>
              <div className="settings-panel">
                {OSS_LINKS.map(({ key, url }) => (
                  <ExternalButton
                    key={key}
                    destination={url}
                    available={online}
                    className="settings-row"
                    aria-describedby={online ? undefined : 'settings-links-note'}
                  >
                    <span className="settings-row-label">{t(key)}</span>
                    <span className="settings-row-chevron" aria-hidden="true">
                      <IconExternal />
                    </span>
                  </ExternalButton>
                ))}
                {/* Reopens Google's consent form. Placed beside the privacy policy
              because that is what it is — a privacy control, not an ad
              setting — and rendered only where UMP says an entry point is
              required, so it never appears as an unexplained extra row. */}
                {privacyOptionsRequired ? (
                  <button
                    type="button"
                    className="settings-row"
                    onClick={() => void showPrivacyOptions()}
                  >
                    <span className="settings-row-label">{t('adPrivacyOptions')}</span>
                    <span className="settings-row-chevron" aria-hidden="true">
                      <IconChevronRight />
                    </span>
                  </button>
                ) : null}
              </div>
            </section>

            {/* Advanced (docs/architecture/club.md §2-1): the one door to the
            Club House that is always there. One row, no subtitle, no badge —
            what it opens is the Club layer's to say, and nothing here knows
            whether this device has joined anything. */}
            <section className="settings-group" aria-label={t('advancedTitle')}>
              <h2 className="settings-group-title">{t('advancedTitle')}</h2>
              <button
                type="button"
                ref={club}
                className="settings-row"
                onClick={(event) => onOpenClub(event.currentTarget.getBoundingClientRect().top)}
              >
                <span className="settings-row-label">{t('clubEntry')}</span>
                <span className="settings-row-chevron" aria-hidden="true">
                  <IconChevronRight />
                </span>
              </button>
            </section>

            <div className="settings-reset">
              <button
                ref={data.resetButton}
                type="button"
                className="settings-row settings-row-danger"
                disabled={busy}
                onClick={data.askReset}
              >
                <span className="settings-row-label">
                  <IconTrash />
                  {t('resetData')}
                </span>
              </button>
              {feedback?.operation === 'reset' && status}
            </div>

            <div className="settings-row settings-row-static">
              <span className="settings-row-label">{t('version')}</span>
              <span className="settings-row-value">{displayVersion}</span>
            </div>
          </div>
        </fieldset>

        <BrandFooter />
      </div>

      <ConfirmDialog
        readFromStart
        open={confirmingPurchase}
        title={t('removeAdsAction')}
        body={t('adRemovalConfirm', { price: confirmPrice ?? '' })}
        cancelLabel={t('cancel')}
        confirmLabel={t('adRemovalBuy', { price: confirmPrice ?? '' })}
        onCancel={() => setConfirmPrice(null)}
        onConfirm={() => {
          setConfirmPrice(null);
          if (confirmingPurchase && supportButton.current && !busy) {
            data.store(supportButton.current, purchaseAdRemoval);
          }
        }}
      />

      {/* Asked only about a file that has already been read and validated in
          full, and answered before a single byte of the device's data is
          written (src/backup/restore.ts). */}
      <ConfirmDialog
        readFromStart
        open={pendingRestore !== null}
        title={t('backupRestoreConfirmTitle')}
        body={
          pendingRestore ? (
            <>
              {t('backupRestoreConfirmBody', {
                date: backupDate(pendingRestore.prepared.createdAt, locale),
              })}
              {pendingRestore.name && (
                <span className="settings-restore-file">
                  <bdi>{pendingRestore.name}</bdi>
                  <span>{pendingRestore.bytes.toLocaleString(locale)} B</span>
                </span>
              )}
            </>
          ) : undefined
        }
        cancelLabel={t('cancel')}
        confirmLabel={t('backupRestore')}
        danger
        onCancel={data.dismiss}
        onConfirm={data.confirm}
      />

      <ConfirmDialog
        readFromStart
        open={question === 'reset'}
        title={t('resetConfirmTitle')}
        body={t('resetConfirmBody')}
        cancelLabel={t('cancel')}
        confirmLabel={t('delete')}
        danger
        onCancel={data.dismiss}
        onConfirm={data.confirm}
      />
    </>
  );
}

/** A keyboard may cover the bottom without changing the layout height.
 * Keep the heading when it fits and the first match when it does not. */
function showFavoriteChoices(choices: HTMLElement | null, resizing = false) {
  const section = choices?.parentElement;
  const button = section?.previousElementSibling?.querySelector('button');
  if (!button || !choices || !section) return;
  const view = window.visualViewport;
  const typing = document.activeElement === section.querySelector('input');
  if ((resizing && !typing) || (view?.scale ?? 1) !== 1) return;
  const bounds = visiblePageBounds();
  const top = bounds.top + (parseFloat(getComputedStyle(button).scrollMarginTop) || 0);
  // Leave a scrolled list alone. When the keyboard closes at the first
  // row, the returning header may cover it even though the section is
  // still aligned with the viewport.
  if (resizing && section.getBoundingClientRect().top < bounds.top - 1) return;
  const bottom =
    typing && view ? Math.min(bounds.bottom, view.height + view.offsetTop) : bounds.bottom;
  const rect = button.getBoundingClientRect();
  const first = choices.firstElementChild ?? choices.nextElementSibling ?? choices;
  const end = first.getBoundingClientRect().bottom;
  const inView = rect.top >= top - 1;
  if (inView && end <= bottom + 1) return;
  const fitHeading = inView && end - rect.top <= bottom - top;
  (fitHeading ? button : section).scrollIntoView?.({ block: 'start' });
}

/**
 * Every game remains pinnable with a keyboard or switch. Keep the list out of
 * the way until requested: at 80 games it displaced the rest of Settings by
 * more than four screens. A collapsed picker keeps no query or hidden stars.
 */
function FavoriteSettings({
  favoriteIds,
  keyboard,
  onClose,
  retry,
  busy,
  onToggle,
}: {
  favoriteIds: readonly GameId[];
  keyboard: boolean;
  onClose: () => void;
  retry?: () => void;
  busy: boolean;
  onToggle: (id: GameId) => void;
}) {
  const { locale, t } = useSettings();
  const [query, setQuery] = useState('');
  const grid = useRef<HTMLDivElement>(null);
  const focusFilter = useRef(keyboard);

  // Reveal the first choice as soon as the row opens. When refining a
  // scrolled list, keep the sticky field still and move the matches to it.
  useLayoutEffect(() => {
    if (focusFilter.current) {
      focusFilter.current = false;
      grid.current?.parentElement?.querySelector('input')?.focus({ preventScroll: true });
    }
    showFavoriteChoices(grid.current);
  }, [query]);

  useEffect(() => {
    const view = window.visualViewport;
    let frame = 0;
    function schedule() {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        showFavoriteChoices(grid.current, true);
      });
    }
    window.addEventListener('resize', schedule);
    view?.addEventListener('resize', schedule);
    return () => {
      window.removeEventListener('resize', schedule);
      view?.removeEventListener('resize', schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  const matches = filterGames(availableGames(), query, locale);
  return (
    <>
      <div className="settings-filter">
        <ListSearchInput
          label={t('searchGames')}
          resultLabel={t('gamesHeading')}
          controls="favorite-options"
          query={query}
          count={matches.length}
          onChange={setQuery}
          onSubmit={() => focusTitle(grid.current?.querySelector('button'))}
        />
        <button type="button" className="icon-btn" aria-label={t('close')} onClick={onClose}>
          <IconChevronRight />
        </button>
        {retry && <SaveFailure retry={retry} />}
      </div>
      <div className="favorite-picker" ref={grid} id="favorite-options">
        {matches.map((game) => {
          const pinned = favoriteIds.includes(game.id);
          return (
            <button
              key={game.id}
              type="button"
              className={`favorite-pick ${pinned ? 'favorite-pick-on' : ''}`}
              aria-pressed={pinned}
              disabled={busy}
              onClick={() => onToggle(game.id)}
            >
              <span className="favorite-pick-title">{game.title}</span>
              <span className="favorite-pick-star" aria-hidden="true">
                <IconStar filled={pinned} />
              </span>
            </button>
          );
        })}
      </div>
      {!matches.length && (
        <p className="game-search-empty" role="status">
          {t('searchNoResults')}
        </p>
      )}
    </>
  );
}
