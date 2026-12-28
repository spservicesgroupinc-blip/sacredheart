import React, {useMemo, useState} from 'react';
import {MaintenanceTicket, PMDatabase, TicketStatus, Vendor, VendorTrade} from '../../types/pm';
import {calculateLeaseBalance} from '../../lib/pmEngine';
import {Badge, buttonClass, Door, inputClass, labelClass, Page, Pick, PickRow} from '../ui/controls';
import {dollars} from '../ui/format';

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
  const [chosenVendor, setChosenVendor] = useState<Record<string, string>>({});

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
      email: vendorEmail.trim(),
      notes: vendorNotes.trim(),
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
    return `Unit ${unit?.unit_number ?? ticket.unit_id}, ${lease?.tenant_name ?? 'Resident'}`;
  };

  const unitNumberOf = (ticket: MaintenanceTicket) =>
    db.properties_units.find((u) => u.unit_id === ticket.unit_id)?.unit_number ?? ticket.unit_id;

  return (
    <Page title="Repairs" subtitle="What needs you, and who to call">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 pb-8 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-label="Maintenance tickets" className="min-w-0">
          <PickRow label="Show tickets">
            {(['All', 'Open', 'Needs Approval', 'Dispatched', 'Resolved'] as FilterStatus[]).map(
              (st) => (
                <Pick key={st} active={statusFilter === st} onClick={() => setStatusFilter(st)}>
                  {st}
                </Pick>
              ),
            )}
          </PickRow>

          {filteredTickets.length === 0 ? (
            <div className="mt-4 border-t border-hairline py-8">
              <p className="text-copy font-semibold text-heading">
                No repairs in this view
              </p>
              <p className="mt-1 text-label text-subtext">
                Repairs that tenants report in the chat appear here.
              </p>
            </div>
          ) : (
            <ul className="mt-6 space-y-1.5">
              {filteredTickets.map((ticket, idx) => {
                const isEmergency = ticket.urgency === 'Emergency';
                return (
                  <li
                    key={ticket.ticket_id}
                    style={{'--i': idx} as React.CSSProperties}
                    className="animate-stagger-in rounded-control bg-surface p-4 md:p-6"
                  >
                    <div className="flex items-start gap-4">
                      <Door
                        onCard
                        number={unitNumberOf(ticket)}
                        owes={calculateLeaseBalance(ticket.lease_id, db.rent_ledger) > 0}
                      />
                      <div className="min-w-0 flex-1">
                        <h2 className="text-section">{ticket.issue_summary}</h2>
                        <p className="mt-1 text-meta text-subtext">
                          {getUnitLabel(ticket)}, {ticket.ticket_id}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="money text-section font-semibold text-heading">
                          {ticket.estimated_cost > 0 ? dollars(ticket.estimated_cost) : 'None'}
                        </p>
                        <p className="text-meta text-subtext">Estimate</p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <Badge
                        tone={isEmergency ? 'danger' : 'neutral'}
                      >
                        {ticket.urgency === 'Emergency' ? 'Emergency' : `${ticket.urgency} urgency`}
                      </Badge>
                      <Badge
                        tone={
                          ticket.status === 'New' || ticket.status === 'Needs Approval' ? 'waiting' : 'neutral'
                        }
                      >
                        {ticket.status}
                      </Badge>
                    </div>

                    <p className="mt-3 max-w-[65ch] text-label">{ticket.ai_triage_notes}</p>

                    {ticket.photo_url && (
                      <img
                        src={ticket.photo_url}
                        alt={`Maintenance issue photo for ${ticket.issue_summary}`}
                        referrerPolicy="no-referrer"
                        className="mt-3 h-36 w-auto max-w-full rounded-control object-cover"
                      />
                    )}

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                      {ticket.assigned_vendor || ticket.status === 'Resolved' ? (
                        <p className="text-label text-subtext">
                          Contractor:{' '}
                          <span className="font-medium text-heading">
                            {ticket.assigned_vendor || 'None'}
                          </span>
                        </p>
                      ) : (
                        <div className="w-full sm:w-64">
                          <label htmlFor={`vendor-${ticket.ticket_id}`} className={labelClass}>
                            Contractor
                          </label>
                          <select
                            id={`vendor-${ticket.ticket_id}`}
                            value={chosenVendor[ticket.ticket_id] ?? ''}
                            onChange={(e) =>
                              setChosenVendor((prev) => ({
                                ...prev,
                                [ticket.ticket_id]: e.target.value,
                              }))
                            }
                            className={inputClass()}
                          >
                            <option value="">Choose a contractor</option>
                            {db.vendors.map((v) => (
                              <option key={v.vendor_id} value={v.name}>
                                {v.name}, {v.trade}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                        {ticket.status !== 'Resolved' && (
                          <button
                            type="button"
                            onClick={() => onUpdateTicketStatus(ticket.ticket_id, 'Resolved')}
                            className={buttonClass('secondary')}
                          >
                            Mark resolved
                          </button>
                        )}
                        {(ticket.status === 'New' || ticket.status === 'Needs Approval') && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateTicketStatus(
                                ticket.ticket_id,
                                'Dispatched',
                                ticket.assigned_vendor || chosenVendor[ticket.ticket_id],
                              )
                            }
                            disabled={!ticket.assigned_vendor && !chosenVendor[ticket.ticket_id]}
                            className={buttonClass('primary')}
                          >
                            Approve and dispatch
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside aria-label="Vendors" className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-section">Vendors ({db.vendors.length})</h2>
            <button
              type="button"
              onClick={() => setShowAddVendor((prev) => !prev)}
              aria-expanded={showAddVendor}
              className={buttonClass('ghost', '-mr-2 px-2!')}
            >
              Add vendor
            </button>
          </div>

          {showAddVendor && (
            <form
              onSubmit={handleCreateVendor}
              className="mt-2 space-y-4 border-t border-hairline py-4"
            >
              <h3 className="text-copy">Add a contractor</h3>
              <div>
                <label htmlFor="vendor-name" className={labelClass}>
                  Contractor name
                </label>
                <input
                  id="vendor-name"
                  type="text"
                  autoComplete="off"
                  aria-invalid={Boolean(vendorError && !vendorName.trim())}
                  aria-describedby={vendorError ? 'vendor-error' : undefined}
                  value={vendorName}
                  onChange={(e) => {
                    setVendorName(e.target.value);
                    setVendorError('');
                  }}
                  className={inputClass(Boolean(vendorError && !vendorName.trim()))}
                />
              </div>
              <div>
                <label htmlFor="vendor-trade" className={labelClass}>
                  Contractor trade
                </label>
                <select
                  id="vendor-trade"
                  value={vendorTrade}
                  onChange={(e) => setVendorTrade(e.target.value as VendorTrade)}
                  className={inputClass()}
                >
                  {TRADES.map((tr) => (
                    <option key={tr} value={tr}>
                      {tr}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="vendor-phone" className={labelClass}>
                  Contractor phone
                </label>
                <input
                  id="vendor-phone"
                  type="tel"
                  autoComplete="off"
                  aria-invalid={Boolean(vendorError && !vendorPhone.trim())}
                  aria-describedby={vendorError ? 'vendor-error' : undefined}
                  value={vendorPhone}
                  onChange={(e) => {
                    setVendorPhone(e.target.value);
                    setVendorError('');
                  }}
                  className={inputClass(Boolean(vendorError && !vendorPhone.trim()))}
                />
              </div>
              <div>
                <label htmlFor="vendor-email" className={labelClass}>
                  Contractor email (optional)
                </label>
                <input
                  id="vendor-email"
                  type="email"
                  autoComplete="off"
                  value={vendorEmail}
                  onChange={(e) => setVendorEmail(e.target.value)}
                  className={inputClass()}
                />
              </div>
              <div>
                <label htmlFor="vendor-notes" className={labelClass}>
                  Contractor notes (optional)
                </label>
                <input
                  id="vendor-notes"
                  type="text"
                  placeholder="Rates, specialties, emergency hours"
                  value={vendorNotes}
                  onChange={(e) => setVendorNotes(e.target.value)}
                  className={inputClass()}
                />
              </div>
              {vendorError && (
                <p id="vendor-error" role="alert" className="text-meta font-medium text-danger">
                  {vendorError}
                </p>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddVendor(false)}
                  className={buttonClass('secondary')}
                >
                  Cancel
                </button>
                <button type="submit" className={buttonClass('primary')}>
                  Save vendor
                </button>
              </div>
            </form>
          )}

          <ul className="mt-1 border-t border-hairline">
            {db.vendors.map((v) => (
              <li key={v.vendor_id} className="border-b border-hairline py-4">
                <div className="flex items-baseline justify-between gap-4">
                  <p className="min-w-0 text-label font-semibold text-heading">{v.name}</p>
                  <p className="shrink-0 text-meta text-body">{v.trade}</p>
                </div>
                {v.notes && <p className="mt-1 text-meta text-subtext">{v.notes}</p>}
                <p className="money mt-2 text-label font-semibold text-heading">
                  {v.phone}
                </p>
                <p className="text-meta break-words text-subtext">{v.email || 'No email'}</p>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </Page>
  );
};
