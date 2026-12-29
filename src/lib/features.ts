/**
 * Hidden for now. Nothing here was deleted: set one to true to bring back its screen,
 * its server action and its automation. The screen and the server both read this list.
 */
export const features = {
  /** Rental applications. */
  applications: false,
  /** Move-in and move-out checklists. */
  inspections: false,
  /** Notice to vacate forms. */
  vacate: false,
  /** Written and PDF notices, and the drafts made for them. Written from the Ledger tab. */
  notices: false,
  /** "Your lease ends in 30 days" messages. */
  renewals: false,
  /** Turning emails from tenants into requests. */
  inboundMail: false,
  /** Google Sheets screen and connection check. */
  sheets: false,
  /** Legacy ledger history, single-date preview and demo reset. Owner automations are separate. */
  history: false,
  /** Contractor list, assignment and cost estimates. */
  contractors: false,
  /** Adding charges and credits by hand. */
  manualCharges: false,
  /** The control that pauses one tenant's online payments. An existing pause always applies. */
  pauseControl: false,
  /** General questions to the AI. Turn on verification with it: payment claims made in chat need it. */
  questions: false,
  /** Payment verification tickets and their 24-hour pause. */
  verification: false,
  /** Lease summary and unit details on the tenant's home screen. */
  unitInfo: false,
} satisfies Record<string, boolean> as Record<
  | 'applications' | 'inspections' | 'vacate' | 'notices' | 'renewals' | 'inboundMail' | 'sheets'
  | 'history' | 'contractors' | 'manualCharges' | 'pauseControl' | 'questions' | 'verification'
  | 'unitInfo',
  boolean
>;
