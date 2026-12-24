import { useEffect, useId, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { teamsConfig } from '@/core/teams/config';
import { tp } from '@/i18n/phase2';
import type { TagRefusal } from '@/core/teams';
import { addTags } from './tagInput';

/**
 * The tag field of the Save and Edit dialogs (STORY-062, PM ruling 5; DS 8.2): the tags are chips, each with its own labelled remove button
 * (44 px); Enter or comma turns the typed text into a chip, Backspace in the empty field removes the last chip, leaving the field turns what
 * is typed into a chip. A text that is not a valid tag stays in the field with a message (it is refused, not cleaned). Changes are announced
 * in a status region; the counter and the rules are the field's description. `onPending` tells the form that unfinished text is in the field.
 * While an input method is composing (a Japanese, Chinese or Korean Enter that only commits the word) nothing is taken: no chip, no removal, no
 * submit. The chip row has a reserved height, so a chip made on blur does not move the buttons under a pressed pointer.
 */

const refusalKey = (r: TagRefusal | undefined): 'tags.err.invalid' | 'tags.err.long' | 'tags.err.size' | 'tags.err.char' | 'tags.err.unsafe' | 'tags.err.marks' =>
  r === undefined ? 'tags.err.invalid' : r.reason === 'long' ? 'tags.err.long' : r.reason === 'size' ? 'tags.err.size' : r.reason === 'char' ? 'tags.err.char' : r.reason === 'marks' ? 'tags.err.marks' : r.reason === 'unsafe' ? 'tags.err.unsafe' : 'tags.err.invalid';

/** Sets a live region's text so that an identical message is announced again: the region is emptied first, the text comes a moment later. */
function useSay(): readonly [string, (msg: string) => void] {
  const [text, setText] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const say = (msg: string): void => {
    clearTimeout(timer.current);
    setText('');
    if (msg !== '') timer.current = setTimeout(() => setText(msg), 60);
  };
  return [text, say];
}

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
  const [error, setErrorState] = useState<'invalid' | 'max' | null>(null);
  const [announce, setAnnounce] = useSay();
  const [errText, sayError] = useSay();
  const composing = useRef(false);
  const setError = (e: 'invalid' | 'max' | null, refusal?: TagRefusal): void => {
    setErrorState(e);
    sayError(e === 'invalid' ? tp(refusalKey(refusal), { max: teamsConfig.tagMax, char: refusal?.reason === 'char' ? refusal.char : '' }) : e === 'max' ? tp('tags.err.max', { max: teamsConfig.tagsMax }) : '');
  };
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
    setError(r.error, r.refusal);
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
      <div className="p2-tagchips-slot">
      {tags.length > 0 ? (
        <ul className="p2-tagchips" aria-label={tp('tags.list')} data-testid={`${testId}-chips`}>
          {tags.map((t, i) => (
            <li key={t} className="p2-tagchip" data-testid={`${testId}-chip`}>
              <span dir="auto">{t}</span>
              <button type="button" className="p2-tag-x" aria-label={tp('tags.remove', { tag: t })} onClick={() => removeAt(i)} data-testid={`${testId}-remove`}>
                <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      </div>
      <input
        id={ids.input} ref={field} value={draft} autoComplete="off" autoCapitalize="none" enterKeyHint="done" placeholder={tp('tags.placeholder')}
        aria-describedby={described} aria-invalid={error !== null} data-testid={`${testId}-input`}
        onCompositionStart={() => {
          composing.current = true;
        }}
        onCompositionEnd={(e) => {
          composing.current = false;
          // A comma that came with the composed text splits it now, as a typed comma does.
          if (e.currentTarget.value.includes(',')) take(e.currentTarget.value);
        }}
        onChange={(e) => {
          const v = e.target.value;
          if (v.includes(',') && !composing.current && !(e.nativeEvent as InputEvent).isComposing) take(v);
          else {
            setError(null);
            setDraft(v);
          }
        }}
        onKeyDown={(e) => {
          // An input method in use: this key belongs to it (Enter commits the word, Backspace edits it). Safari reports the Enter that ends a
          // composition after `compositionend`, as keyCode 229; its default is stopped too, so it cannot submit the dialog.
          if (composing.current || e.nativeEvent.isComposing || e.keyCode === 229) {
            if (e.key === 'Enter') e.preventDefault();
            return;
          }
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
      <small id={ids.err} className="p2-warn" role="alert" data-testid={`${testId}-error`}>{errText}</small>
      <span role="status" className="sr-only" data-testid={`${testId}-live`}>{announce}</span>
    </div>
  );
}
