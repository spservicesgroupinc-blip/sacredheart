import React, {useLayoutEffect, useRef, useState} from 'react';
import {compressImageFile} from '../../../lib/compressImage';
import {buttonClass} from '../../ui/controls';

/** Unsent text survives a look at another tab. Cleared when the page closes. */
const drafts = new Map<string, {text: string; photo: string}>();

const quiet = 'min-h-11 shrink-0 px-2 text-label font-semibold text-heading underline underline-offset-4';
// Pressing a button must not take focus from the message box, or a phone drops its keyboard.
const keepKeyboard = (e: React.MouseEvent) => e.preventDefault();

interface ComposerProps {
  lease: string;
  about?: string;
  onClearAbout: () => void;
  onSend: (text: string, photo?: string) => void;
  /** Lets a suggestion fill the box. Empty text only moves focus there. */
  fill?: React.RefObject<((text: string) => void) | null>;
}

export const Composer: React.FC<ComposerProps> = ({lease, about, onClearAbout, onSend, fill}) => {
  const [text, setText] = useState(drafts.get(lease)?.text ?? '');
  const [photo, setPhoto] = useState(drafts.get(lease)?.photo ?? '');
  const [problem, setProblem] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const ready = !!(text.trim() || photo);

  useLayoutEffect(() => {
    drafts.set(lease, {text, photo});
    const el = box.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
  }, [lease, text, photo]);

  if (fill)
    fill.current = (value) => {
      if (value) setText(value);
      box.current?.focus();
    };

  const submit = () => {
    if (!ready) return;
    onSend(text.trim(), photo || undefined);
    setText('');
    setPhoto('');
    setProblem('');
  };

  const attach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const chosen = e.target.files?.[0];
    e.target.value = '';
    if (!chosen) return;
    setProblem('');
    try {
      setPhoto((await compressImageFile(chosen)).dataUrl);
      box.current?.focus();
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'This photo could not be attached.');
    }
  };

  return (
    <form
      className="shrink-0 border-t border-hairline bg-canvas px-4 py-2 md:py-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="mx-auto max-w-3xl">
        {about && (
          <div className="flex items-center justify-between gap-2 text-label">
            <p className="min-w-0 truncate">
              <span className="text-subtext">Adding to: </span>
              {about}
            </p>
            <button type="button" className={quiet} onMouseDown={keepKeyboard} onClick={onClearAbout}>
              Cancel
            </button>
          </div>
        )}
        {photo && (
          <div className="flex items-center justify-between gap-2 pb-2">
            <img src={photo} alt="Photo ready to send" className="h-20 max-w-40 rounded-control object-cover" />
            <button
              type="button"
              className={quiet}
              onMouseDown={keepKeyboard}
              onClick={() => setPhoto('')}
            >
              Remove photo
            </button>
          </div>
        )}
        {problem && (
          <p role="alert" className="pb-2 text-label text-danger">
            {problem}
          </p>
        )}
        <div className="flex items-end gap-2">
          <input ref={file} type="file" accept="image/*" onChange={attach} hidden />
          <button
            type="button"
            aria-label="Add a photo"
            className={buttonClass('secondary', 'shrink-0 !rounded-full')}
            onMouseDown={keepKeyboard}
            onClick={() => file.current?.click()}
          >
            Photo
          </button>
          <textarea
            ref={box}
            rows={1}
            name="message"
            maxLength={1000}
            autoComplete="off"
            enterKeyHint={window.matchMedia('(pointer: coarse)').matches ? 'enter' : 'send'}
            aria-label="Message"
            placeholder="Message"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              // On a phone Return starts a new line, as in any messages app.
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
              if (window.matchMedia('(pointer: coarse)').matches) return;
              e.preventDefault();
              submit();
            }}
            className="composer-box"
          />
          <button
            type="submit"
            disabled={!ready}
            className={buttonClass('primary', 'shrink-0 !rounded-full')}
            onMouseDown={keepKeyboard}
          >
            Send
          </button>
        </div>
      </div>
    </form>
  );
};
