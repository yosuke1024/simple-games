import { IconChevronRight } from '@/ui/components/icons';

/**
 * The owner's expiry notice outside the owner screen (managed-clubs.md chapter 9
 * 「期限のお知らせ」): one row whose label is the sentence, shaped like the
 * waiting-requests row, and pressing it opens the owner screen. No second button,
 * no close button, no countdown, no colour or motion: a date and a way in.
 */
export function OwnerExpiryLine({ text, onOpen }: { text: string; onOpen: () => void }) {
  return (
    <button type="button" className="settings-row club-line" onClick={onOpen}>
      <span className="settings-row-label">{text}</span>
      <span className="settings-row-chevron" aria-hidden="true">
        <IconChevronRight />
      </span>
    </button>
  );
}
