import React, {useRef, useState} from 'react';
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
    <div className="flex flex-col h-[calc(100vh-11.5rem)] lg:h-[calc(100vh-8rem)] max-h-[820px]">
      <div className="pb-4 border-b border-slate-200 dark:border-[#2B3952]">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Unit {unit.unit_number} · Lease-Aware Q&A & Photo Maintenance Triage
        </p>
        <h1 className="mt-0.5 text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          AI Maintenance & Lease Assistant
        </h1>
      </div>

      {/* Chat Thread */}
      <div className="flex-1 overflow-y-auto py-5 space-y-4">
        {messages.length === 0 && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] p-5 space-y-2">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Hi {lease.tenant_name.split(' ')[0]} — how can I help with Unit {unit.unit_number}?
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Ask any question about your lease terms, or snap a photo of a leak, broken outlet,
                or thermostat for instant troubleshooting and contractor dispatch.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Quick Demo Questions
              </p>
              <div className="flex flex-wrap gap-2">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={loading}
                    onClick={() => sendMessage(q)}
                    className="min-h-[42px] px-3.5 py-2 rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-white dark:bg-[#1E293B] text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#0F766E] dark:hover:border-[#2DD4BF] active:scale-[0.98] spring-transition"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {messages.map((msg) => {
          const isTenant = msg.role === 'tenant';
          const isEmergency = msg.triage?.emergencyAlertOwner;

          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isTenant ? 'items-end' : 'items-start'} space-y-2`}
            >
              <div
                className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3.5 text-sm leading-relaxed ${
                  isTenant
                    ? 'bg-[#0F766E] dark:bg-[#14B8A6] text-white dark:text-slate-950'
                    : 'bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] text-slate-800 dark:text-slate-100'
                }`}
              >
                {msg.photoDataUrl && (
                  <img
                    src={msg.photoDataUrl}
                    alt="Uploaded maintenance issue"
                    referrerPolicy="no-referrer"
                    className="mb-2.5 max-h-48 rounded-xl object-cover"
                  />
                )}
                <p className="whitespace-pre-line">{msg.text}</p>
                <p
                  className={`mt-1.5 text-[11px] font-mono-num ${
                    isTenant ? 'text-teal-100 dark:text-slate-800' : 'text-slate-400'
                  }`}
                >
                  {msg.timestamp}
                </p>
              </div>

              {/* Emergency Escalation Callout */}
              {isEmergency && (
                <div
                  role="alert"
                  className="max-w-[88%] sm:max-w-[78%] rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 p-4 space-y-1.5 text-xs"
                >
                  <p className="font-semibold text-red-800 dark:text-red-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Emergency Owner Alert Sent · Shutoff Location</span>
                  </p>
                  <p className="text-red-700 dark:text-red-200">
                    {msg.triage?.shutoffInstructions || unit.shutoff_valve_location}
                  </p>
                </div>
              )}

              {/* Automatic Ticket Logged Summary */}
              {msg.createdTicketId && (
                <div className="max-w-[88%] sm:max-w-[78%] rounded-xl border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-4 py-3 text-xs space-y-1">
                  <p className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Wrench className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                    <span>Work Order Logged: {msg.createdTicketId}</span>
                  </p>
                  <p className="text-slate-600 dark:text-slate-300">
                    Matched Contractor: <strong>{msg.matchedVendorName}</strong> · Urgency:{' '}
                    <strong>{msg.triage?.urgency}</strong> · Sent to owner for one-tap dispatch
                    approval.
                  </p>
                </div>
              )}
            </div>
          );
        })}

        {loading && (
          <div className="flex items-center gap-2.5 text-sm text-slate-500 dark:text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-[#0F766E] dark:text-[#2DD4BF]" />
            <span>Analyzing lease terms & unit diagnostics...</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300"
          >
            {error}
          </div>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="pt-3 border-t border-slate-200 dark:border-[#2B3952] space-y-2.5"
      >
        {photo && (
          <div className="flex items-center gap-3 p-2 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952]">
            <img
              src={photo.dataUrl}
              alt="Selected photo preview"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-lg object-cover"
            />
            <span className="text-xs text-slate-600 dark:text-slate-300 flex-1">
              Photo ready for AI vision inspection
            </span>
            <button
              type="button"
              onClick={() => setPhoto(null)}
              aria-label="Remove attached photo"
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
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
            aria-label="Attach or take maintenance photo"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Attach or capture maintenance photo"
            className="min-w-[46px] min-h-[46px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-white dark:bg-[#1E293B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center shrink-0 active:scale-[0.97] spring-transition"
          >
            <Camera className="w-5 h-5" />
          </button>

          <input
            type="text"
            aria-label="Message maintenance assistant"
            placeholder="Ask a lease question or report an issue..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className="flex-1 min-h-[46px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-white dark:bg-[#1E293B] px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500"
          />

          <button
            type="submit"
            disabled={loading || (!input.trim() && !photo)}
            aria-label="Send message"
            className="min-w-[46px] min-h-[46px] px-4 rounded-[10px] bg-[#0F766E] hover:bg-[#115E59] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white dark:text-slate-950 font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50 active:scale-[0.97] spring-transition"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline text-sm">Send</span>
          </button>
        </div>
      </form>
    </div>
  );
};
