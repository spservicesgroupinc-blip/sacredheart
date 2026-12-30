import type {Lease} from '../src/types/pm.ts';
import {date, held, requireThat, uid, type State} from './engine.ts';

function validDate(value: string) {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
}

export function addTenant(s: State, data: Lease, today: string) {
  const unit = s.db.properties_units.find(u => u.unit_id === data?.unit_id);
  requireThat(unit?.status === 'Vacant' && !s.db.leases.some(l =>
    l.unit_id === unit.unit_id && !l.archived_at && l.end_date >= today),
    'Choose a vacant unit without a current or upcoming lease.');
  const {tenant_name, tenant_email, tenant_phone, start_date, end_date, rent_amount,
    due_day, late_fee_amount, grace_days, security_deposit} = data;
  requireThat(typeof tenant_name === 'string' && tenant_name.trim() && tenant_name.length <= 120,
    'Enter a tenant name.');
  requireThat(typeof tenant_email === 'string' && tenant_email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(tenant_email.trim()), 'Enter a valid email.');
  requireThat(typeof tenant_phone === 'string' && tenant_phone.length <= 40, 'Check the phone number.');
  requireThat(validDate(start_date) && validDate(end_date) && end_date >= start_date && end_date >= today,
    'Check the lease dates. The lease cannot have already ended.');
  requireThat([rent_amount, late_fee_amount, security_deposit].every(n =>
    Number.isFinite(n) && n >= 0 && n <= 10000000 && Number(n.toFixed(2)) === n) && rent_amount > 0,
    'Check rent, deposit and late fee amounts.');
  requireThat(Number.isInteger(due_day) && due_day >= 1 && due_day <= 31 &&
    Number.isInteger(grace_days) && grace_days >= 0 && grace_days <= 31, 'Check the due day and grace period.');
  s.db.leases.push({
    lease_id: 'LSE-' + uid(), unit_id: unit.unit_id, tenant_token: uid(),
    tenant_name: tenant_name.trim(), tenant_email: tenant_email.trim(), tenant_phone: tenant_phone.trim(),
    start_date, end_date, rent_amount, due_day, late_fee_amount, grace_days, security_deposit,
    block_online_payments: false, lease_pdf_url: '', lease_summary_text: 'No lease summary on file.',
  });
  unit.status = 'Occupied';
  unit.monthly_rent = rent_amount;
}

export function deleteTenant(s: State, lease: Lease, now: number) {
  const unit = s.db.properties_units.find(u => u.unit_id === lease.unit_id);
  requireThat(unit, 'Unit not found.');
  const id = lease.lease_id;
  requireThat(!held(s, id, now, true) && !Object.values(s.pending).some(p =>
    p.lease === id && p.submitted && !p.paid && !p.failed), 'Wait for the pending payment to finish.');
  lease.archived_at = new Date(now).toISOString();
  lease.block_online_payments = true;
  lease.tenant_token = '';
  const today = date(now);
  if (!s.db.leases.some(l => l.unit_id === unit.unit_id && !l.archived_at && l.end_date >= today))
    unit.status = 'Vacant';
  s.lateFees = s.lateFees?.filter(q => q.lease !== id || q.added);
  for (const m of s.mail) {
    if (m.lease === id && !['Alert', 'Backup', 'Digest'].includes(m.kind) &&
        ['Queued', 'Approval', 'Review only'].includes(m.status)) m.status = 'Cancelled';
  }
}
