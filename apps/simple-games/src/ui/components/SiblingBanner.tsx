import type { HouseBanner } from '../../services/ads/houseBanner';
import copyByLocale from '../../services/ads/houseCopy.json';
import { useSettings } from '../../state/SettingsContext';
import { ExternalButton } from './ExternalButton';

export default function SiblingBanner({ ad }: { ad: HouseBanner }) {
  const { locale } = useSettings();
  const copy = copyByLocale[locale === 'pt-br' ? 'pt' : locale];
  return (
    <div className="sibling-banner" role="group" aria-label={copy.label}>
      <div className="sibling-banner-copy">
        <div>
          <strong>{ad.name}</strong>
          <span>{copy.label}</span>
        </div>
        <p>{copy[ad.id]}</p>
      </div>
      <ExternalButton className="sibling-banner-link" destination={ad.url}>
        {copy.cta}
        <span aria-hidden="true"> ↗</span>
        <span className="visually-hidden"> {ad.name}</span>
      </ExternalButton>
    </div>
  );
}
