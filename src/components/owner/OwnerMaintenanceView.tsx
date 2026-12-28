import React, {useMemo, useState} from 'react';
import {AlertTriangle, CheckCircle2, Phone, Plus, Send, Wrench} from 'lucide-react';
import {MaintenanceTicket, PMDatabase, TicketStatus, Vendor, VendorTrade} from '../../types/pm';

interface OwnerMaintenanceViewProps {
  db: PMDatabase;
  onUpdateTicketStatus: (ticketId: string, status: TicketStatus, assignedVendor?: string) => void;
  onAddVendor: (vendor: Omit<Vendor, 'vendor_id'>) => void;
}

type FilterStatus = 'All' | 'Open' | 'Needs Approval' | 'Dispatched' | 'Resolved';

const TRADES: VendorTrade[] = ['Plumbing', 'HVAC', 'Electrical', 'Handyman'];

export const OwnerMaintenanceView: React.FC<OwnerMaintenanceViewProps> = ({
  db,
  onUpdateTicketStatus,
  onAddVendor,
}) => {
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('All');
  const [showAddVendor, setShowAddVendor] = useState(false);
  const [vendorName, setVendorName] = useState('');
  const [vendorTrade, setVendorTrade] = useState<VendorTrade>('Plumbing');
  const [vendorPhone, setVendorPhone] = useState('');
  const [vendorEmail, setVendorEmail] = useState('');
  const [vendorNotes, setVendorNotes] = useState('');
  const [vendorError, setVendorError] = useState('');

  const filteredTickets = useMemo(() => {
    return db.maintenance_tickets
      .slice()
      .sort((a, b) => {
        if (a.urgency === 'Emergency' && b.urgency !== 'Emergency') return -1;
        if (b.urgency === 'Emergency' && a.urgency !== 'Emergency') return 1;
        return b.created_at.localeCompare(a.created_at);
      })
      .filter((t) => {
        if (statusFilter === 'All') return true;
        if (statusFilter === 'Open') return t.status !== 'Resolved';
        return t.status === statusFilter;
      });
  }, [db.maintenance_tickets, statusFilter]);

  const handleCreateVendor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorName.trim() || !vendorPhone.trim()) {
      setVendorError('Vendor name and phone number are required.');
      return;
    }
    onAddVendor({
      name: vendorName.trim(),
      trade: vendorTrade,
      phone: vendorPhone.trim(),
      email: vendorEmail.trim() || 'dispatch@vendor.example.com',
      notes: vendorNotes.trim() || 'Added by property owner',
    });
    setVendorName('');
    setVendorPhone('');
    setVendorEmail('');
    setVendorNotes('');
    setVendorError('');
    setShowAddVendor(false);
  };

  const getUnitLabel = (ticket: MaintenanceTicket) => {
    const unit = db.properties_units.find((u) => u.unit_id === ticket.unit_id);
    const lease = db.leases.find((l) => l.lease_id === ticket.lease_id);
    return `Unit ${unit?.unit_number ?? ticket.unit_id} · ${lease?.tenant_name ?? 'Resident'}`;
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            AI-Triaged Work Orders & Preferred Contractors
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Maintenance & Vendors
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setShowAddVendor((prev) => !prev)}
          className="min-h-[44px] px-4 rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-white dark:bg-[#1E293B] text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium inline-flex items-center gap-2 self-start sm:self-auto active:scale-[0.97] spring-transition"
        >
          <Plus className="w-4 h-4" />
          <span>Add Vendor</span>
        </button>
      </div>

      {/* Tickets Queue */}
      <section className="space-y-4">
        <div className="flex items-center gap-1 p-1 rounded-[10px] bg-slate-200/70 dark:bg-[#151E31] self-start overflow-x-auto max-w-full">
          {(['All', 'Open', 'Needs Approval', 'Dispatched', 'Resolved'] as FilterStatus[]).map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`min-h-[40px] px-3 rounded-[8px] text-xs font-medium whitespace-nowrap spring-transition ${
                  statusFilter === st
                    ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {st}
              </button>
            ),
          )}
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] overflow-hidden">
          {filteredTickets.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-2">
              <Wrench className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                No maintenance tickets in this view
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Tickets submitted via the Tenant AI Maintenance Chat appear here automatically.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-[#2B3952]">
              {filteredTickets.map((ticket) => {
                const isEmergency = ticket.urgency === 'Emergency';
                return (
                  <li key={ticket.ticket_id} className="p-5 sm:p-6 space-y-3.5">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono-num">{ticket.ticket_id}</span>
                          <span aria-hidden="true">·</span>
                          <span>{getUnitLabel(ticket)}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold ${
                              isEmergency
                                ? 'text-red-600 dark:text-red-400'
                                : ticket.urgency === 'Normal'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {isEmergency && (
                              <AlertTriangle className="inline w-3.5 h-3.5 mr-1 -mt-0.5" />
                            )}
                            {ticket.urgency}
                          </span>
                        </div>
                        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                          {ticket.issue_summary}
                        </h3>
                        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                          {ticket.ai_triage_notes}
                        </p>
                      </div>

                      <div className="sm:text-right shrink-0">
                        <p className="font-mono-num text-lg font-bold text-slate-900 dark:text-slate-50">
                          Est. ${ticket.estimated_cost.toLocaleString()}
                        </p>
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Status: {ticket.status}
                        </p>
                      </div>
                    </div>

                    {ticket.photo_url && (
                      <div className="pt-1">
                        <img
                          src={ticket.photo_url}
                          alt={`Maintenance issue photo for ${ticket.issue_summary}`}
                          referrerPolicy="no-referrer"
                          className="h-36 w-auto rounded-xl object-cover border border-slate-200 dark:border-[#2B3952]"
                        />
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Assigned Contractor:{' '}
                        <strong className="text-slate-800 dark:text-slate-200">
                          {ticket.assigned_vendor || 'Unassigned'}
                        </strong>
                      </span>

                      <div className="flex items-center gap-2">
                        {(ticket.status === 'New' || ticket.status === 'Needs Approval') && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateTicketStatus(
                                ticket.ticket_id,
                                'Dispatched',
                                ticket.assigned_vendor || db.vendors[0]?.name,
                              )
                            }
                            className="min-h-[44px] px-4 rounded-[10px] bg-[#0F766E] hover:bg-[#115E59] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 active:scale-[0.97] spring-transition"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Approve & Dispatch</span>
                          </button>
                        )}
                        {ticket.status !== 'Resolved' && (
                          <button
                            type="button"
                            onClick={() => onUpdateTicketStatus(ticket.ticket_id, 'Resolved')}
                            className="min-h-[44px] px-3.5 rounded-[10px] border border-slate-200 dark:border-[#2B3952] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 active:scale-[0.97] spring-transition"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Mark Resolved</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* Add Vendor Form */}
      {showAddVendor && (
        <form
          onSubmit={handleCreateVendor}
          className="rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] p-6 space-y-4 animate-stagger-in"
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
            Add Preferred Contractor
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              placeholder="Contractor Name"
              aria-label="Contractor name"
              value={vendorName}
              onChange={(e) => {
                setVendorName(e.target.value);
                setVendorError('');
              }}
              className="min-h-[44px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-3 text-sm"
            />
            <select
              aria-label="Contractor trade"
              value={vendorTrade}
              onChange={(e) => setVendorTrade(e.target.value as VendorTrade)}
              className="min-h-[44px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-3 text-sm"
            >
              {TRADES.map((tr) => (
                <option key={tr} value={tr}>
                  {tr}
                </option>
              ))}
            </select>
            <input
              type="tel"
              placeholder="Phone Number"
              aria-label="Contractor phone"
              value={vendorPhone}
              onChange={(e) => {
                setVendorPhone(e.target.value);
                setVendorError('');
              }}
              className="min-h-[44px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-3 text-sm"
            />
            <input
              type="email"
              placeholder="Dispatch Email"
              aria-label="Contractor email"
              value={vendorEmail}
              onChange={(e) => setVendorEmail(e.target.value)}
              className="min-h-[44px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-3 text-sm"
            />
          </div>
          <input
            type="text"
            placeholder="Rates, specialties, or emergency availability notes..."
            aria-label="Contractor notes"
            value={vendorNotes}
            onChange={(e) => setVendorNotes(e.target.value)}
            className="w-full min-h-[44px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-3 text-sm"
          />
          {vendorError && (
            <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
              {vendorError}
            </p>
          )}
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setShowAddVendor(false)}
              className="min-h-[44px] px-4 rounded-[10px] border border-slate-200 dark:border-[#2B3952] text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-[10px] bg-[#0F766E] text-white dark:bg-[#14B8A6] dark:text-slate-950 text-sm font-semibold"
            >
              Save Vendor
            </button>
          </div>
        </form>
      )}

      {/* Vendors Directory */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
          Vendors Directory ({db.vendors.length})
        </h2>
        <div className="rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] overflow-hidden">
          <ul className="divide-y divide-slate-200 dark:divide-[#2B3952]">
            {db.vendors.map((v) => (
              <li
                key={v.vendor_id}
                className="px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {v.name} · <span className="font-normal text-slate-500 dark:text-slate-400">{v.trade}</span>
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{v.notes}</p>
                </div>
                <div className="sm:text-right shrink-0 text-xs font-mono-num text-slate-600 dark:text-slate-300">
                  <p className="inline-flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    {v.phone}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">{v.email}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
};
