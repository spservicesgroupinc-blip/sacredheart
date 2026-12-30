export type UnitStatus = 'Occupied' | 'Vacant';

export interface PropertyUnit {
  unit_id: string;
  property_name: string;
  address: string;
  unit_number: string;
  monthly_rent: number;
  status: UnitStatus;
  shutoff_valve_location: string;
  utility_notes: string;
  appliance_notes: string;
}

export interface Lease {
  archived_at?: string;
  lease_id: string;
  unit_id: string;
  tenant_name: string;
  tenant_email: string;
  tenant_phone: string;
  tenant_token: string;
  start_date: string;
  end_date: string;
  rent_amount: number;
  due_day: number;
  grace_days: number;
  late_fee_amount: number;
  security_deposit: number;
  block_online_payments: boolean;
  lease_pdf_url: string;
  lease_summary_text: string;
}

export type LedgerEntryType = 'Charge' | 'Payment' | 'Late Fee' | 'Credit';
export type PaymentMethod = 'Online' | 'Cash' | 'Check' | 'Other' | 'Zelle' | 'System';

export interface RentLedgerEntry {
  entry_id: string;
  lease_id: string;
  date: string;
  type: LedgerEntryType;
  amount: number;
  payment_method: PaymentMethod;
  notes: string;
  receipt_url: string;
}

export type TicketUrgency = 'Emergency' | 'Normal' | 'Low';
export type TicketStatus = 'New' | 'Needs Approval' | 'Dispatched' | 'Resolved';

export interface MaintenanceTicket {
  ticket_id: string;
  unit_id: string;
  lease_id: string;
  created_at: string;
  issue_summary: string;
  ai_triage_notes: string;
  urgency: TicketUrgency;
  photo_url: string;
  status: TicketStatus;
  assigned_vendor: string;
  estimated_cost: number;
}

export type VendorTrade = 'Plumbing' | 'HVAC' | 'Electrical' | 'Handyman';

export interface Vendor {
  vendor_id: string;
  name: string;
  trade: VendorTrade;
  email: string;
  phone: string;
  notes: string;
}

export type NoticeType = 'Reminder' | 'Late' | 'Pay or Quit' | 'Renewal' | 'Entry Notice';
export type NoticeDeliveryMethod = 'Email' | 'Door Posted';
/**
 * 'Sent' only ever comes from the Google Sheet, whose script really emails.
 * The app itself sends nothing: the owner marks a notice, or it is still to be sent.
 */
export type NoticeStatus =
  | 'Sent'
  | 'Marked as sent'
  | 'Marked as posted'
  | 'Not sent yet'
  | 'Ready to Post'
  | 'Draft';

export interface NoticeLogEntry {
  notice_id: string;
  lease_id: string;
  date_sent: string;
  notice_type: NoticeType;
  delivery_method: NoticeDeliveryMethod;
  pdf_url: string;
  status: NoticeStatus;
}

export interface RentalApplication {
  application_id: string;
  unit_id: string;
  applicant_name: string;
  email: string;
  phone: string;
  monthly_income: number;
  employer: string;
  desired_move_in: string;
  document_name: string;
  document_preview_url: string;
  submitted_at: string;
  status: 'Pending Review' | 'Approved' | 'Declined';
}

export interface RoomCondition {
  room: string;
  condition: 'Good' | 'Fair' | 'Needs Repair' | 'Not checked';
  notes: string;
  photo_data_url?: string;
}

export interface MoveInspection {
  inspection_id: string;
  unit_id: string;
  lease_id: string;
  inspection_type: 'Move-In' | 'Move-Out';
  submitted_at: string;
  rooms: RoomCondition[];
  tenant_signature: string;
}

export interface VacateNotice {
  vacate_id: string;
  unit_id: string;
  lease_id: string;
  tenant_name: string;
  planned_move_out_date: string;
  forwarding_address: string;
  reason: string;
  submitted_at: string;
  acknowledged: boolean;
}

export interface PMDatabase {
  properties_units: PropertyUnit[];
  leases: Lease[];
  rent_ledger: RentLedgerEntry[];
  maintenance_tickets: MaintenanceTicket[];
  vendors: Vendor[];
  notices_log: NoticeLogEntry[];
  rental_applications: RentalApplication[];
  move_inspections: MoveInspection[];
  vacate_notices: VacateNotice[];
}

export interface AITriageResult {
  reply: string;
  category: 'lease_qa' | 'troubleshooting' | 'maintenance_ticket' | 'emergency';
  urgency: TicketUrgency;
  shouldCreateTicket: boolean;
  issueSummary: string;
  triageNotes: string;
  recommendedTrade: VendorTrade | 'None';
  estimatedCost: number;
  emergencyAlertOwner: boolean;
  shutoffInstructions?: string;
}

export interface ChatMessage {
  id: string;
  /** Set by the sender, so a message keeps its place on screen once the server has it. */
  ref?: string;
  role: 'tenant' | 'assistant';
  text: string;
  photoDataUrl?: string;
  photos?: string[];
  timestamp: string;
  triage?: AITriageResult;
  createdTicketId?: string;
  matchedVendorName?: string;
}

export interface PortfolioKPIs {
  totalUnits: number;
  occupiedUnits: number;
  vacantUnits: number;
  occupancyRate: number;
  monthlyRentRoll: number;
  rentCollectedThisMonth: number;
  totalOutstanding: number;
  openTicketsCount: number;
  emergencyTicketsCount: number;
  delinquentUnitsCount: number;
}

export interface RentEngineRunReport {
  runDate: string;
  chargesCreated: number;
  remindersQueued: number;
  lateFeesApplied: number;
  lateNoticesQueued: number;
  details: string[];
}
