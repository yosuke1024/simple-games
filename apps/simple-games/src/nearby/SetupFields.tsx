import { useId } from 'react';
import { isAllowedNearbyText } from './contentFilter';
import { useNearbyText } from './i18n';
import type { Transport } from './native';
import { isPlayerName } from './session';

export function NearbyNameField({
  room = false,
  value,
  onChange,
  disabled,
}: {
  room?: boolean;
  value: string;
  onChange: (name: string) => void;
  disabled?: boolean;
}) {
  const n = useNearbyText();
  const id = useId();
  // Count the same code points as the validator. A native UTF-16 maxlength
  // could truncate a pasted name to 24 emoji and submit it without warning.
  const name = value.trim();
  const count = Array.from(name).length;
  const invalid = value !== '' && !isPlayerName(name);
  const blocked = invalid && !isAllowedNearbyText(value);
  const hint = id + '-hint';
  const error = id + '-error';
  return (
    <div className="nearby-name-field">
      <div className="nearby-field">
        <span>
          <label htmlFor={id}>{n(room ? 'roomName' : 'name')}</label>
          {value !== '' && (
            <span aria-hidden="true" className="nearby-count" data-invalid={invalid}>
              {count} / 24
            </span>
          )}
        </span>
        <input
          id={id}
          value={value}
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          aria-describedby={blocked ? hint + ' ' + error : hint}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      <p className="nearby-note" id={hint}>
        {n(room ? 'roomNameHint' : 'nameHint')}
      </p>
      {blocked && (
        <p className="nearby-warning" role="alert" id={error}>
          {n('contentBlocked')}
        </p>
      )}
    </div>
  );
}

export function NearbyRole({
  host,
  onChange,
}: {
  host: boolean;
  onChange: (host: boolean) => void;
}) {
  const n = useNearbyText();
  const id = useId();
  return (
    <fieldset className="nearby-choices nearby-method">
      <legend>{n('playTogether')}</legend>
      {[true, false].map((option) => (
        <label key={String(option)} data-selected={host === option}>
          <input
            type="radio"
            name={id}
            checked={host === option}
            onChange={() => onChange(option)}
          />
          {n(option ? 'create' : 'join')}
        </label>
      ))}
    </fieldset>
  );
}

export function ChatOption({
  enabled,
  onChange,
}: {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
}) {
  const id = useId();
  const n = useNearbyText();
  return (
    <div className="nearby-option">
      <label className="nearby-check">
        <input
          type="checkbox"
          checked={enabled}
          aria-describedby={id}
          onChange={(event) => onChange(event.target.checked)}
        />
        {n('useChat')}
      </label>
      <p className="nearby-note" id={id}>
        {n('chatSettingHint')}
      </p>
    </div>
  );
}

export function ConnectionOptions({
  transport,
  onChange,
  disabled,
}: {
  transport: Transport;
  onChange: (method: 'ble' | 'lan') => void;
  disabled?: boolean;
}) {
  const n = useNearbyText();
  const id = useId();
  return (
    <fieldset className="nearby-choices nearby-method" disabled={disabled}>
      <legend>{n('chooseConnection')}</legend>
      {(['ble', 'lan'] as const).map((option) => (
        <label key={option} data-selected={transport === option}>
          <input
            type="radio"
            name={id}
            checked={transport === option}
            onChange={() => onChange(option)}
          />
          {n(option === 'ble' ? 'bluetooth' : 'wifi')}
        </label>
      ))}
    </fieldset>
  );
}

export function ConductAgreement({
  accepted,
  onChange,
  disabled,
}: {
  accepted: boolean;
  onChange: (accepted: boolean) => void;
  disabled?: boolean;
}) {
  const n = useNearbyText();
  const id = useId();
  return (
    <div className="nearby-agreement">
      <p className="nearby-note" id={id}>
        {n('conduct')}
      </p>
      <label className="nearby-check">
        <input
          type="checkbox"
          checked={accepted}
          aria-describedby={id}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
        />
        {n('accept')}
      </label>
    </div>
  );
}
