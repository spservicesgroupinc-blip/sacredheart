import React, {useEffect, useRef, useState} from 'react';
import {ChatMessage, Lease, PropertyUnit} from '../../types/pm';
import {compressImageFile} from '../../lib/compressImage';
import {buttonClass, inputClass, Page, PickRow} from '../ui/controls';

interface TenantAIChatViewProps {
  unit: PropertyUnit;
  lease: Lease;
  messages: ChatMessage[];
  onSend: (text: string, photo?: string) => Promise<boolean>;
}

const QUICK_PROMPTS = [
  'How much do I owe?',
  'Am I allowed to have a dog?',
  'When is trash and recycling pickup?',
  'My kitchen outlet stopped working.',
  'Water is actively leaking under my kitchen sink!',
];

export const TenantAIChatView: React.FC<TenantAIChatViewProps> = ({unit, lease, messages, onSend}) => {
  const [input, setInput] = useState('');
  const [photo, setPhoto] = useState<{dataUrl: string; base64: string; mimeType: string} | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const threadEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messages.length === 0) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    threadEndRef.current?.scrollIntoView({block: 'end', behavior: calm ? 'auto' : 'smooth'});
  }, [messages.length, loading, error]);

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const compressed = await compressImageFile(file);
      setPhoto(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to attach photo.');
    }
    e.target.value = '';
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text && !photo) return;
    if (loading) return;

    const finalText = text || 'Please inspect this maintenance photo from my unit.';
    const attachedPhoto = photo;

    setLoading(true);
    setError('');
    try {
      if (await onSend(finalText, attachedPhoto?.dataUrl)) {
        setInput('');
        setPhoto(null);
      } else setError('Request not saved. Your message is still here.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Page
      title="Ask management"
      subtitle={`Unit ${unit.unit_number}. Answers come from an AI assistant, so check anything important.`}
    >
      <div className="max-w-3xl space-y-4 pb-8">
        {messages.length === 0 && (
          <div className="space-y-6">
            <div className="border-y border-hairline py-4">
              <h2 className="text-section">
                Hi {lease.tenant_name.split(' ')[0]}, how can I help with Unit {unit.unit_number}?
              </h2>
              <p className="mt-2 text-copy">
                Ask about your balance or lease, report a payment or request a repair. Include the date,
                amount and method for payments.
              </p>
            </div>

            <div>
              <p className="mb-1 text-label font-medium text-heading">Try one of these</p>
              <PickRow label="Quick questions">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={loading}
                    onClick={() => sendMessage(q)}
                    className="inline-flex min-h-11 shrink-0 items-center rounded-control bg-surface px-4 text-label font-medium whitespace-nowrap text-heading hover:bg-neutral"
                  >
                    {q}
                  </button>
                ))}
              </PickRow>
            </div>
          </div>
        )}

        {messages.map((msg) => {
          const isTenant = msg.role === 'tenant';

          return (
            <div
              key={msg.id}
              className={`flex flex-col gap-2 ${isTenant ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[88%] min-w-0 rounded-control px-4 py-3 text-copy break-words sm:max-w-[80%] ${
                  isTenant ? 'bg-neutral text-heading' : 'bg-surface text-body'
                }`}
              >
                <p className="sr-only">{isTenant ? 'You said' : 'Assistant said'}</p>
                {msg.photoDataUrl && (
                  <img
                    src={msg.photoDataUrl}
                    alt="Uploaded maintenance issue"
                    referrerPolicy="no-referrer"
                    className="mb-3 max-h-48 max-w-full rounded-control object-cover"
                  />
                )}
                {msg.text && <p className="whitespace-pre-line">{msg.text}</p>}
                <p className="money mt-1 text-meta text-subtext">{msg.timestamp}</p>
              </div>

              {msg.createdTicketId && (
                <div className="w-full border-y border-hairline py-3 sm:max-w-[80%]">
                  <p className="flex items-center gap-2 text-label font-semibold text-heading">
                    Request: {msg.createdTicketId}
                  </p>
                </div>
              )}
            </div>
          );
        })}

        {loading && (
          <div role="status" className="flex items-center gap-2 text-label text-subtext">
            <span>Checking your lease and unit details…</span>
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-control bg-danger-soft p-4 text-label text-danger">
            {error}
          </p>
        )}
        <div ref={threadEndRef} className="scroll-mb-48" />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="sticky bottom-(--nav-h) z-20 -mx-4 mt-auto border-t border-hairline bg-canvas px-4 py-2 md:bottom-0 md:mx-0 md:px-0 md:py-4"
      >
        <div className="max-w-3xl space-y-2">
          {photo && (
            <div className="flex items-center gap-3">
              <img
                src={photo.dataUrl}
                alt="Selected photo preview"
                referrerPolicy="no-referrer"
                className="size-12 rounded-control object-cover"
              />
              <span className="min-w-0 flex-1 text-label">Photo ready to send</span>
              <button
                type="button"
                onClick={() => setPhoto(null)}
                aria-label="Remove attached photo"
                className="min-h-12 shrink-0 rounded-control px-3 text-label font-semibold text-heading underline underline-offset-4"
              >
                Remove
              </button>
            </div>
          )}

          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoSelect}
              className="sr-only"
              tabIndex={-1}
              aria-label="Attach or take maintenance photo"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Attach or capture maintenance photo"
              className={buttonClass('secondary', 'shrink-0')}
            >
              Photo
            </button>

            <input
              type="text"
              name="message"
              autoComplete="off"
              aria-label="Message management"
              placeholder="Message management"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className={`${inputClass()} flex-1`}
            />

            <button
              type="submit"
              disabled={loading || (!input.trim() && !photo)}
              aria-label="Send message"
              className={buttonClass('primary', 'shrink-0')}
            >
              Send
            </button>
          </div>
        </div>
      </form>
    </Page>
  );
};
