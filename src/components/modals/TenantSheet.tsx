import React, {useState} from 'react';
import type {Portfolio, Send} from '../../Portfolio';
import {calculateLeaseBalance} from '../../lib/pmEngine';
import {buttonClass, inputClass, labelClass} from '../ui/controls';
import {money} from '../ui/format';
import {Sheet} from '../ui/Sheet';

function Field({label, ...props}: React.InputHTMLAttributes<HTMLInputElement> & {label: string}) {
  return <label className="block min-w-0">
    <span className={labelClass}>{label}</span>
    <input className={inputClass()} required {...props} />
  </label>;
}

export function TenantSheet({p, send, initial, onClose, onSaved}: {
  p: Portfolio;
  send: Send;
  initial: {unit?: string; lease?: string};
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const {db, today} = p;
  const vacant = db.properties_units.filter(u => u.status === 'Vacant');
  const [unitId, select] = useState(initial.unit ?? (vacant.length === 1 ? vacant[0].unit_id : ''));
  const [error, fail] = useState('');
  const [busy, setBusy] = useState(false);
  const unit = db.properties_units.find(u => u.unit_id === unitId);
  const lease = db.leases.find(l => l.lease_id === initial.lease);
  const balance = lease && calculateLeaseBalance(lease.lease_id, db.rent_ledger);
  const removing = !!initial.lease;
  const unavailable = removing ? !lease : !vacant.length;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || unavailable) return;
    if (!removing && unit?.status !== 'Vacant') return fail('Choose an available unit.');
    const form = new FormData(event.currentTarget);
    const data = Object.fromEntries(form);
    const numbers = ['rent_amount', 'security_deposit', 'late_fee_amount', 'due_day', 'grace_days'];
    const terms = Object.fromEntries(numbers.map(key => [key, Number(form.get(key))]));
    setBusy(true);
    fail('');
    const saved = removing
      ? await send('deleteTenant', {lease: initial.lease}, fail)
      : await send('addTenant', {data: {...data, ...terms}}, fail);
    setBusy(false);
    if (saved) onSaved(removing ? 'Tenant deleted.' : `Tenant added to Unit ${unit?.unit_number}.`);
  }

  return <Sheet title={removing ? 'Delete tenant?' : 'Add tenant'} onClose={onClose}>
    {(close) => <form className="space-y-4 pt-3" onSubmit={submit}>
      {unavailable ? (
        <p>{removing ? 'This tenant has already been removed.' : 'No vacant units are available.'}</p>
      ) : lease ? (
        <div className="space-y-3 text-copy">
          <p>Remove <strong>{lease.tenant_name}</strong> from {unit?.property_name}, Unit {unit?.unit_number}?</p>
          <p>This ends portal access and stops future rent charges and reminders. Payment and repair records stay on file.</p>
          {!!balance && <p className="font-semibold">The {money(Math.abs(balance))} {balance > 0 ? 'owed' : 'credit'} will leave the active rent list.</p>}
        </div>
      ) : (
        <>
          <label className="block">
            <span className={labelClass}>Vacant unit</span>
            <select className={inputClass()} required name="unit_id" value={unitId}
              onChange={e => select(e.target.value)}>
              <option value="">Choose a unit</option>
              {vacant.map(u => <option key={u.unit_id} value={u.unit_id}>{u.property_name} · Unit {u.unit_number}</option>)}
            </select>
          </label>
          <Field label="Full name" name="tenant_name" maxLength={120} />
          <Field label="Email" name="tenant_email" type="email" maxLength={254} />
          <Field label="Phone (optional)" name="tenant_phone" type="tel" maxLength={40} required={false} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Lease starts" name="start_date" type="date" defaultValue={today} />
            <Field label="Lease ends" name="end_date" type="date" min={today} />
            <Field key={unitId} label="Monthly rent ($)" name="rent_amount" type="number" min="0.01" step="0.01" defaultValue={unit?.monthly_rent} />
            <Field label="Due day" name="due_day" type="number" min="1" max="31" defaultValue={1} />
          </div>
          <details>
            <summary className="cursor-pointer py-2 text-label font-semibold text-accent">Deposit and late fees</summary>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Deposit ($)" name="security_deposit" type="number" min="0" step="0.01" defaultValue={0} />
              <Field label="Late fee ($)" name="late_fee_amount" type="number" min="0" step="0.01" defaultValue={0} />
              <Field label="Grace days" name="grace_days" type="number" min="0" max="31" defaultValue={0} />
            </div>
          </details>
          <p className="text-meta text-subtext">This reserves the unit immediately. Earlier start dates can trigger past rent charges when automations run.</p>
          {p.live && <p className="text-meta text-subtext">Portal access is set up separately using the lease ID in unit details.</p>}
        </>
      )}
      {error && <p role="alert" className="text-label text-danger">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" disabled={busy} className={buttonClass('secondary')} onClick={close}>{unavailable ? 'Close' : 'Cancel'}</button>
        {!unavailable && <button type="submit" disabled={busy} className={buttonClass(removing ? 'danger' : 'primary')}>
          {busy ? 'Saving…' : removing ? 'Delete tenant' : 'Add tenant'}
        </button>}
      </div>
    </form>}
  </Sheet>;
}
