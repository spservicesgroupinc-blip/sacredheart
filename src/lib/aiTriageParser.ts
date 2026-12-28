import type {AITriageResult, VendorTrade} from '../types/pm';

export const OPENROUTER_FREE_MODEL = 'openrouter/free';

const VALID_CATEGORIES = new Set<AITriageResult['category']>([
  'lease_qa',
  'troubleshooting',
  'maintenance_ticket',
  'emergency',
]);

const VALID_URGENCIES = new Set<AITriageResult['urgency']>([
  'Emergency',
  'Normal',
  'Low',
]);

const VALID_TRADES = new Set<VendorTrade | 'None'>([
  'Plumbing',
  'HVAC',
  'Electrical',
  'Handyman',
  'None',
]);

/**
 * Extracts and normalizes a structured AITriageResult from an OpenRouter model response.
 * Handles plain JSON, markdown fenced ```json blocks, and stray wrapper text from
 * dynamically routed `openrouter/free` models.
 */
export function parseTriageJsonResponse(rawContent: string): AITriageResult {
  const trimmed = rawContent.trim();
  if (!trimmed) {
    throw new Error('The OpenRouter AI model returned an empty response.');
  }

  let candidate = trimmed;

  // Strip ```json ... ``` or ``` ... ``` markdown code fences if present
  const fenceMatch = candidate.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    candidate = fenceMatch[1].trim();
  } else {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      candidate = candidate.slice(firstBrace, lastBrace + 1);
    }
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(candidate) as Record<string, unknown>;
  } catch {
    // Graceful fallback: if a free model replies in plain text instead of JSON,
    // surface the helpful text cleanly instead of breaking the tenant chat.
    return {
      reply: trimmed,
      category: 'troubleshooting',
      urgency: 'Low',
      shouldCreateTicket: false,
      issueSummary: '',
      triageNotes: '',
      recommendedTrade: 'None',
      estimatedCost: 0,
      emergencyAlertOwner: false,
    };
  }

  const category = VALID_CATEGORIES.has(parsed.category as AITriageResult['category'])
    ? (parsed.category as AITriageResult['category'])
    : 'troubleshooting';

  const urgency = VALID_URGENCIES.has(parsed.urgency as AITriageResult['urgency'])
    ? (parsed.urgency as AITriageResult['urgency'])
    : category === 'emergency'
      ? 'Emergency'
      : 'Normal';

  const recommendedTrade = VALID_TRADES.has(parsed.recommendedTrade as VendorTrade | 'None')
    ? (parsed.recommendedTrade as VendorTrade | 'None')
    : 'None';

  const numericCost = Number(parsed.estimatedCost);
  const estimatedCost =
    Number.isFinite(numericCost) && numericCost >= 0 ? Math.round(numericCost) : 0;

  const reply =
    typeof parsed.reply === 'string' && parsed.reply.trim().length > 0
      ? parsed.reply.trim()
      : 'I reviewed your message. Please share any additional details if you need further assistance.';

  const emergencyAlertOwner = Boolean(parsed.emergencyAlertOwner) || category === 'emergency';
  const shouldCreateTicket = Boolean(parsed.shouldCreateTicket) || emergencyAlertOwner;

  return {
    reply,
    category,
    urgency,
    shouldCreateTicket,
    issueSummary: typeof parsed.issueSummary === 'string' ? parsed.issueSummary.trim() : '',
    triageNotes: typeof parsed.triageNotes === 'string' ? parsed.triageNotes.trim() : '',
    recommendedTrade,
    estimatedCost,
    emergencyAlertOwner,
    shutoffInstructions:
      typeof parsed.shutoffInstructions === 'string' && parsed.shutoffInstructions.trim().length > 0
        ? parsed.shutoffInstructions.trim()
        : undefined,
  };
}
