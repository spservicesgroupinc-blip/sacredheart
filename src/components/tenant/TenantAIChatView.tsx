import React, {useEffect, useRef, useState} from 'react';
import {AlertTriangle, Camera, Loader2, Send, Wrench, X} from 'lucide-react';
import {
  AITriageResult,
  ChatMessage,
  Lease,
  MaintenanceTicket,
  PropertyUnit,
  Vendor,
} from '../../types/pm';
import {matchVendorForTrade} from '../../lib/pmEngine';
import {buttonClass, inputClass, Line, Page, PickRow} from '../ui/controls';

interface TenantAIChatViewProps {
  unit: PropertyUnit;
  lease: Lease;
  vendors: Vendor[];
  messages: ChatMessage[];
  onAppendMessage: (msg: ChatMessage) => void;
  onCreateTicket: (ticket: Omit<MaintenanceTicket, 'ticket_id' | 'created_at'>) => string;
}

const QUICK_PROMPTS = [
  'Am I allowed to have a dog?',
  'When is trash and recycling pickup?',
  'My kitchen outlet stopped working.',
  'Water is actively leaking under my kitchen sink!',
];

async function compressImageFile(file: File): Promise<{dataUrl: string; base64: string; mimeType: string}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 960;
        let {width, height} = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        const base64 = dataUrl.split(',')[1] ?? '';
        resolve({dataUrl, base64, mimeType: 'image/jpeg'});
      };
      img.onerror = () => reject(new Error('Could not decode selected image.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Could not read selected file.'));
    reader.readAsDataURL(file);
  });
}

export const TenantAIChatView: React.FC<TenantAIChatViewProps> = ({
  unit,
  lease,
  vendors,
  messages,
  onAppendMessage,
  onCreateTicket,
}) => {
  const [input, setInput] = useState('');
  const [photo, setPhoto] = useState<{dataUrl: string; base64: string; mimeType: string} | null>(
    null,
  );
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

    const tenantMsg: ChatMessage = {
      id: `MSG-${Date.now()}-t`,
      role: 'tenant',
      text: finalText,
      photoDataUrl: attachedPhoto?.dataUrl,
      timestamp: new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}),
    };

    onAppendMessage(tenantMsg);
    setInput('');
    setPhoto(null);
    setError('');
    setLoading(true);

    try {
      const response = await fetch('/api/ai/triage', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          message: finalText,
          photoBase64: attachedPhoto?.base64,
          photoMimeType: attachedPhoto?.mimeType,
          unit,
          lease,
          vendors,
          history: messages.slice(-6).map((m) => ({role: m.role, text: m.text})),
        }),
      });

      const data = await response.json();
      if (!response.ok || !data.ok) {
        throw new Error(data.error || 'AI triage service returned an error.');
      }

      const triage = data.triage as AITriageResult;
      let createdTicketId: string | undefined;
      let matchedVendorName: string | undefined;

      if (triage.shouldCreateTicket || triage.emergencyAlertOwner) {
        const matchedVendor = matchVendorForTrade(vendors, triage.recommendedTrade);
        matchedVendorName = matchedVendor?.name ?? 'Carlos Mendez Handyman';
        createdTicketId = onCreateTicket({
          unit_id: unit.unit_id,
          lease_id: lease.lease_id,
          issue_summary: triage.issueSummary || finalText.slice(0, 80),
          ai_triage_notes: triage.triageNotes || triage.reply,
          urgency: triage.urgency,
          photo_url: attachedPhoto?.dataUrl ?? '',
          status: triage.emergencyAlertOwner ? 'New' : 'Needs Approval',
          assigned_vendor: matchedVendorName,
          estimated_cost: Number(triage.estimatedCost) || 150,
        });
      }

      onAppendMessage({
        id: `MSG-${Date.now()}-a`,
        role: 'assistant',
        text: triage.reply,
        timestamp: new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}),
        triage,
        createdTicketId,
        matchedVendorName,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not reach the maintenance assistant. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Page
      title="AI Maintenance & Lease Assistant"
      subtitle={`Lease questions and photo repair help for Unit ${unit.unit_number}`}
    >
      <div className="max-w-3xl space-y-4 pb-8">
        {messages.length === 0 && (
          <div className="space-y-6">
            <div className="border-y border-hairline py-4">
              <h2 className="text-section">
                Hi {lease.tenant_name.split(' ')[0]}, how can I help with Unit {unit.unit_number}?
              </h2>
              <p className="mt-2 text-copy">
                Ask any question about your lease terms, or snap a photo of a leak, broken outlet, or
                thermostat for troubleshooting steps. A repair becomes a ticket for the owner to
                approve.
              </p>
            </div>

            <div>
              <p className="mb-1 text-label font-medium text-heading">Quick demo questions</p>
              <PickRow label="Quick demo questions">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={loading}
                    onClick={() => sendMessage(q)}
                    className="inline-flex min-h-11 shrink-0 items-center rounded-control border border-control bg-surface px-3 text-label font-medium whitespace-nowrap text-body hover:bg-neutral"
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
          const isEmergency = msg.triage?.emergencyAlertOwner;

          return (
            <div
              key={msg.id}
              className={`flex flex-col gap-2 ${isTenant ? 'items-end' : 'items-start'}`}
            >
              {isEmergency && (
                <div
                  role="alert"
                  className="w-full rounded-control border border-danger bg-danger-soft p-4 text-danger sm:max-w-[80%]"
                >
                  <p className="flex items-center gap-2 text-label font-semibold">
                    <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
                    Shut it off first
                  </p>
                  <p className="mt-1 text-copy">
                    {msg.triage?.shutoffInstructions || unit.shutoff_valve_location}
                  </p>
                  <p className="mt-2 text-label font-medium">
                    Then call your landlord. This app has not alerted anyone.
                  </p>
                </div>
              )}

              <div
                className={`max-w-[88%] min-w-0 rounded-control px-4 py-3 text-copy break-words sm:max-w-[80%] ${
                  isTenant
                    ? 'bg-neutral text-heading'
                    : 'border border-hairline bg-surface text-body'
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
                <p className="whitespace-pre-line">{msg.text}</p>
                <p className="money mt-1 text-meta text-subtext">{msg.timestamp}</p>
              </div>

              {msg.createdTicketId && (
                <div className="w-full border-y border-hairline py-3 sm:max-w-[80%]">
                  <p className="flex items-center gap-2 text-label font-semibold text-heading">
                    <Wrench className="size-5 shrink-0 text-accent" aria-hidden="true" />
                    Work order logged: {msg.createdTicketId}
                  </p>
                  <dl className="mt-1 divide-y divide-hairline">
                    <Line label="Matched contractor">{msg.matchedVendorName}</Line>
                    <Line label="Urgency">{msg.triage?.urgency}</Line>
                  </dl>
                  <p className="text-meta text-subtext">
                    Waiting for the owner’s approval. No contractor has been contacted.
                  </p>
                </div>
              )}
            </div>
          );
        })}

        {loading && (
          <div role="status" className="flex items-center gap-2 text-label text-subtext">
            <Loader2 className="size-5 animate-spin text-accent" aria-hidden="true" />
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
        className="sticky bottom-(--nav-h) z-20 -mx-4 mt-auto border-t border-hairline bg-canvas px-4 py-2 lg:bottom-0 lg:mx-0 lg:px-0 lg:py-4"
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
                className="grid size-12 shrink-0 place-items-center rounded-control text-subtext hover:bg-neutral"
              >
                <X className="size-5" aria-hidden="true" />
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
              className={buttonClass('secondary', 'w-12 shrink-0 px-0!')}
            >
              <Camera className="size-5" aria-hidden="true" />
            </button>

            <input
              type="text"
              name="message"
              autoComplete="off"
              aria-label="Message maintenance assistant"
              placeholder="Question or repair"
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
              <Send className="size-5" aria-hidden="true" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </div>
        </div>
      </form>
    </Page>
  );
};
