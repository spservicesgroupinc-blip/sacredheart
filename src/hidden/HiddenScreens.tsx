import React, {useState} from 'react';
import {features} from '../lib/features';
import type {OwnerTab, TenantTab} from '../lib/pwaNavigation';
import {Automation, type Portfolio, type Send} from '../Portfolio';
import type {NoticeLogEntry, RentEngineRunReport} from '../types/pm';
import {NoticePreviewModal} from '../components/modals/NoticePreviewModal';
import {OwnerLedgerView} from '../components/owner/OwnerLedgerView';
import {OwnerMaintenanceView} from '../components/owner/OwnerMaintenanceView';
import {OwnerSheetsAndFormsView} from '../components/owner/OwnerSheetsAndFormsView';
import {TenantChat} from '../components/tenant/chat/TenantChat';
import {TenantFormsView} from '../components/tenant/TenantFormsView';
import {useOutbox} from '../hooks/useOutbox';

/**
 * Screens that are switched off in src/lib/features.ts, still wired and type-checked so
 * they can come back. This file is only downloaded when one of them is on.
 */
interface OwnerProps {
  tab: OwnerTab;
  p: Portfolio;
  send: Send;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onRecord: (leaseId?: string) => void;
}
export const HiddenOwnerScreen: React.FC<OwnerProps> = ({
  tab,
  p,
  send,
  darkMode,
  onToggleDarkMode,
  onRecord,
}) => {
  const [report, setReport] = useState<RentEngineRunReport | null>(null);
  const [notice, setNotice] = useState<{leaseId?: string; readOnlyNotice?: NoticeLogEntry | null} | null>(null);
  const act = async (type: string, fields: Record<string, unknown>) => !!(await send(type, fields));
  return (
    <>
      {tab === 'ledger' && (
        <OwnerLedgerView
          automation={features.history || features.verification || features.notices ? <Automation p={p} send={send} /> : null}
          lead={p.lead}
          db={p.db}
          lastEngineReport={report}
          onOpenLogPayment={(id) => onRecord(id ?? undefined)}
          onOpenGenerateNotice={(leaseId) => setNotice({leaseId})}
          onPreviewNotice={(readOnlyNotice) => setNotice({readOnlyNotice})}
          onRunRentEngine={async (date) => {
            const result = await send('preview', {date});
            if (result) setReport(result.report);
          }}
        />
      )}
      {tab === 'contractors' && (
        <OwnerMaintenanceView
          db={p.db}
          onUpdateTicketStatus={(ticket, status, vendor) => act('repair', {ticket, status, vendor})}
          onAddVendor={(data) => act('vendor', {data})}
        />
      )}
      {tab === 'records' && (
        <OwnerSheetsAndFormsView
          gasUrl={p.sheetUrl || ''}
          live={p.live}
          db={p.db}
          darkMode={darkMode}
          onToggleDarkMode={onToggleDarkMode}
          onUpdateApplicationStatus={(ref, status) => act('applicationStatus', {ref, status})}
          onAcknowledgeVacate={(ref) => act('ackVacate', {ref})}
          onResetDatabase={p.live ? undefined : () => void act('reset', {})}
          onSyncFromGas={() => {}}
        />
      )}
      {notice && (
        <NoticePreviewModal
          units={p.db.properties_units}
          leases={p.db.leases}
          ledger={p.db.rent_ledger}
          initialLeaseId={notice.leaseId}
          readOnlyNotice={notice.readOnlyNotice ?? null}
          onClose={() => setNotice(null)}
          onLogNotice={(data) => act('notice', {data, lease: data.lease_id})}
        />
      )}
    </>
  );
};

export const HiddenTenantScreen: React.FC<{tab: TenantTab; p: Portfolio; send: Send}> = ({tab, p, send}) => {
  const outbox = useOutbox(send, 'chat');
  const [target, setTarget] = useState('');
  const lease = p.db.leases[0];
  const unit = p.db.properties_units.find((u) => u.unit_id === lease.unit_id)!;
  const act = async (type: string, data: unknown) => !!(await send(type, {data}));
  return tab === 'chat' ? (
    <TenantChat
      unit={unit}
      lease={lease}
      messages={p.chats[lease.lease_id] ?? []}
      requests={p.cases}
      outbox={outbox.items}
      target={target}
      readOnly={false}
      onTarget={setTarget}
      onSend={(text, photo) => {
        outbox.send({lease: lease.lease_id, text, photo, ticket: target});
        setTarget('');
      }}
      onRetry={outbox.retry}
      onDiscard={outbox.discard}
    />
  ) : (
    <TenantFormsView
      unit={unit}
      lease={lease}
      vacantUnits={p.db.properties_units.filter((u) => u.status === 'Vacant')}
      onSubmitInspection={(data) => act('inspection', data)}
      onSubmitVacate={(data) => act('vacate', data)}
      onSubmitApplication={(data) => act('application', data)}
    />
  );
};
