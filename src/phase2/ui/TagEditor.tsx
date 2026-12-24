import { useId, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { teamsConfig } from '@/core/teams/config';
import { tp } from '@/i18n/phase2';
import { addTags } from './tagInput';

/**
 * The tag field of the Save and Edit dialogs (STORY-062, PM ruling 5; DS 8.2): the tags are chips, each with its own labelled remove button
 * (44 px); Enter or comma turns the typed text into a chip, Backspace in the empty field removes the last chip, leaving the field turns what
 * is typed into a chip. A text that is not a valid tag stays in the field with a message (it is refused, not cleaned). Changes are announced
 * in a status region; the counter and the rules are the field's description. `onPending` tells the form that unfinished text is in the field.
 */
export function TagEditor({ tags, onChange, onPending, inputRef, testId = 'tags' }: {
  readonly tags: readonly string[];
  readonly onChange: (tags: readonly string[]) => void;
  readonly onPending?: (pending: boolean) => void;
  readonly inputRef?: RefObject<HTMLInputElement>;
  readonly testId?: string;
}) {
  const ids = { input: useId(), help: useId(), count: useId(), err: useId() };
  const own = useRef<HTMLInputElement>(null);
  const field = inputRef ?? own;
  const [draft, setDraftState] = useState('');
  const [error, setError] = useState<'invalid' | 'max' | null>(null);
  const [announce, setAnnounce] = useState('');
  const setDraft = (v: string): void => {
    setDraftState(v);
    onPending?.(v.trim() !== '');
  };

  /** Takes the text of the field (a comma may be in it); keeps what did not go in. */
  const take = (text: string): void => {
    const r = addTags(tags, text);
    if (r.added.length > 0) {
      onChange(r.tags);
      setAnnounce(r.added.map((t) => tp('tags.added', { tag: t })).join(' '));
    }
    setError(r.error);
    setDraft(r.rest);
  };
  const removeAt = (i: number): void => {
    const gone = tags[i];
    if (gone === undefined) return;
    onChange(tags.filter((_, k) => k !== i));
    setError(null);
    setAnnounce(tp('tags.removed', { tag: gone }));
    field.current?.focus();
  };

  const described = `${ids.count} ${ids.help}${error ? ` ${ids.err}` : ''}`;
  return (
    <div className="p2-field p2-tags" data-testid={testId}>
      <label htmlFor={ids.input}>{tp('tags.label')}</label>
      {tags.length > 0 ? (
        <ul className="p2-tagchips" aria-label={tp('tags.list')} data-testid={`${testId}-chips`}>
          {tags.map((t, i) => (
            <li key={t} className="p2-tagchip" data-testid={`${testId}-chip`}>
              <span>{t}</span>
              <button type="button" className="p2-tag-x" aria-label={tp('tags.remove', { tag: t })} onClick={() => removeAt(i)} data-testid={`${testId}-remove`}>
                <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <input
        id={ids.input} ref={field} value={draft} autoComplete="off" autoCapitalize="none" enterKeyHint="done" placeholder={tp('tags.placeholder')}
        aria-describedby={described} aria-invalid={error !== null} data-testid={`${testId}-input`}
        onChange={(e) => {
          const v = e.target.value;
          if (v.includes(',')) take(v);
          else {
            setError(null);
            setDraft(v);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && draft.trim() !== '') {
            e.preventDefault(); // the Enter that makes a chip must not submit the dialog
            take(draft);
          } else if (e.key === 'Backspace' && draft === '' && tags.length > 0) {
            e.preventDefault();
            removeAt(tags.length - 1);
          }
        }}
        onBlur={() => {
          if (draft.trim() !== '') take(draft);
        }}
      />
      <small id={ids.count} data-testid={`${testId}-counter`}>{tp('tags.counter', { used: tags.length, max: teamsConfig.tagsMax })}</small>
      <small id={ids.help}>{tp('tags.help', { max: teamsConfig.tagsMax })}</small>
      <small id={ids.err} className="p2-warn" role={error ? 'alert' : undefined} data-testid={`${testId}-error`}>
        {error === 'invalid' ? tp('tags.err.invalid', { max: teamsConfig.tagMax }) : error === 'max' ? tp('tags.err.max', { max: teamsConfig.tagsMax }) : ''}
      </small>
      <span role="status" className="sr-only" data-testid={`${testId}-live`}>{announce}</span>
    </div>
  );
}
