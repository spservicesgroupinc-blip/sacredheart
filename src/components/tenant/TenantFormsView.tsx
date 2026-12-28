import React, {useState} from 'react';
import {Camera, CheckCircle2, ClipboardCheck, FileUp, LogOut, UserPlus} from 'lucide-react';
import {
  Lease,
  MoveInspection,
  PropertyUnit,
  RentalApplication,
  RoomCondition,
  VacateNotice,
} from '../../types/pm';

interface TenantFormsViewProps {
  unit: PropertyUnit;
  lease: Lease;
  vacantUnits: PropertyUnit[];
  onSubmitInspection: (inspection: Omit<MoveInspection, 'inspection_id' | 'submitted_at'>) => void;
  onSubmitVacate: (notice: Omit<VacateNotice, 'vacate_id' | 'submitted_at' | 'acknowledged'>) => void;
  onSubmitApplication: (
    application: Omit<RentalApplication, 'application_id' | 'submitted_at' | 'status'>,
  ) => void;
}

type ActiveFormTab = 'inspection' | 'vacate' | 'application';

const DEFAULT_ROOMS: RoomCondition[] = [
  {room: 'Kitchen', condition: 'Good', notes: ''},
  {room: 'Living Room', condition: 'Good', notes: ''},
  {room: 'Primary Bedroom', condition: 'Good', notes: ''},
  {room: 'Bathroom', condition: 'Good', notes: ''},
];

export const TenantFormsView: React.FC<TenantFormsViewProps> = ({
  unit,
  lease,
  vacantUnits,
  onSubmitInspection,
  onSubmitVacate,
  onSubmitApplication,
}) => {
  const [activeTab, setActiveTab] = useState<ActiveFormTab>('inspection');

  // 1. Move-In / Move-Out Checklist state
  const [inspectionType, setInspectionType] = useState<'Move-In' | 'Move-Out'>('Move-In');
  const [rooms, setRooms] = useState<RoomCondition[]>(DEFAULT_ROOMS);
  const [signature, setSignature] = useState(lease.tenant_name);
  const [inspectionFeedback, setInspectionFeedback] = useState('');
  const [inspectionError, setInspectionError] = useState('');

  // 2. Notice to Vacate state
  const [moveOutDate, setMoveOutDate] = useState('');
  const [forwardingAddress, setForwardingAddress] = useState('');
  const [vacateReason, setVacateReason] = useState('');
  const [vacateError, setVacateError] = useState('');
  const [vacateFeedback, setVacateFeedback] = useState('');
  const [vacateShake, setVacateShake] = useState(0);

  // 3. Online Rental Application state
  const [appUnitId, setAppUnitId] = useState(vacantUnits[0]?.unit_id ?? unit.unit_id);
  const [appName, setAppName] = useState('');
  const [appEmail, setAppEmail] = useState('');
  const [appPhone, setAppPhone] = useState('');
  const [appEmployer, setAppEmployer] = useState('');
  const [appIncome, setAppIncome] = useState('');
  const [appMoveIn, setAppMoveIn] = useState('2027-01-15');
  const [appDocName, setAppDocName] = useState('');
  const [appError, setAppError] = useState('');
  const [appFeedback, setAppFeedback] = useState('');
  const [appShake, setAppShake] = useState(0);

  const handleRoomPhoto = (roomIndex: number, file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setRooms((prev) =>
        prev.map((r, idx) =>
          idx === roomIndex ? {...r, photo_data_url: String(reader.result)} : r,
        ),
      );
    };
    reader.readAsDataURL(file);
  };

  const handleInspectionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!signature.trim()) {
      setInspectionError('Please type your full name as electronic signature.');
      return;
    }
    onSubmitInspection({
      unit_id: unit.unit_id,
      lease_id: lease.lease_id,
      inspection_type: inspectionType,
      rooms,
      tenant_signature: signature.trim(),
    });
    setInspectionError('');
    setInspectionFeedback(
      `${inspectionType} Condition Checklist saved with timestamped room records and sent to Owner Dashboard.`,
    );
    setRooms(DEFAULT_ROOMS);
  };

  const handleVacateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveOutDate || !forwardingAddress.trim()) {
      setVacateError('Planned move-out date and forwarding address are required.');
      setVacateShake((s) => s + 1);
      return;
    }
    onSubmitVacate({
      unit_id: unit.unit_id,
      lease_id: lease.lease_id,
      tenant_name: lease.tenant_name,
      planned_move_out_date: moveOutDate,
      forwarding_address: forwardingAddress.trim(),
      reason: vacateReason.trim() || 'End of lease term',
    });
    setVacateError('');
    setVacateFeedback(
      `Notice to Vacate logged for ${moveOutDate}. Management has been notified automatically.`,
    );
    setMoveOutDate('');
    setForwardingAddress('');
    setVacateReason('');
  };

  const handleApplicationSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericIncome = Number(appIncome);
    if (!appName.trim() || !appEmail.trim() || !Number.isFinite(numericIncome) || numericIncome <= 0) {
      setAppError('Applicant name, email, and valid monthly income are required.');
      setAppShake((s) => s + 1);
      return;
    }
    onSubmitApplication({
      unit_id: appUnitId,
      applicant_name: appName.trim(),
      email: appEmail.trim(),
      phone: appPhone.trim() || '(512) 555-0100',
      monthly_income: numericIncome,
      employer: appEmployer.trim() || 'Self-employed',
      desired_move_in: appMoveIn,
      document_name: appDocName || 'income_verification.pdf',
      document_preview_url: '',
    });
    setAppError('');
    setAppFeedback(`Application submitted for ${appUnitId} and added to Owner review queue.`);
    setAppName('');
    setAppEmail('');
    setAppPhone('');
    setAppEmployer('');
    setAppIncome('');
    setAppDocName('');
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Self-Service Resident & Prospect Forms
        </p>
        <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          Online Forms & Checklists
        </h1>
      </div>

      {/* Form Selector Tabs */}
      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-[10px] bg-slate-200/70 dark:bg-[#151E31]">
        {(
          [
            ['inspection', 'Move Checklist', ClipboardCheck],
            ['vacate', 'Notice to Vacate', LogOut],
            ['application', 'Rental App', UserPlus],
          ] as [ActiveFormTab, string, typeof ClipboardCheck][]
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`min-h-[44px] px-2.5 rounded-[8px] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap spring-transition ${
              activeTab === key
                ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-slate-50 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0 hidden sm:inline" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Form 1: Move-In / Move-Out Condition Checklist */}
      {activeTab === 'inspection' && (
        <form
          onSubmit={handleInspectionSubmit}
          className="rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-[#2B3952]">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                Room-by-Room Condition Checklist
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Capture timestamped room photos directly from your smartphone camera
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-[10px] bg-slate-100 dark:bg-[#151E31]">
              {(['Move-In', 'Move-Out'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setInspectionType(t)}
                  className={`min-h-[38px] px-3 rounded-[8px] text-xs font-medium spring-transition ${
                    inspectionType === t
                      ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-slate-50 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-[#2B3952]">
            {rooms.map((room, idx) => (
              <div key={room.room} className="py-4 first:pt-0 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {room.room}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {(['Good', 'Fair', 'Needs Repair'] as RoomCondition['condition'][]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() =>
                          setRooms((prev) =>
                            prev.map((item, i) => (i === idx ? {...item, condition: c} : item)),
                          )
                        }
                        className={`min-h-[36px] px-2.5 rounded-[8px] border text-xs font-medium spring-transition ${
                          room.condition === c
                            ? 'border-[#0F766E] dark:border-[#14B8A6] bg-teal-50 dark:bg-teal-500/15 text-[#0F766E] dark:text-teal-300'
                            : 'border-slate-200 dark:border-[#2B3952] text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <input
                    type="text"
                    aria-label={`${room.room} condition notes`}
                    placeholder={`Notes for ${room.room} (scuffs, fixtures, appliances)...`}
                    value={room.notes}
                    onChange={(e) =>
                      setRooms((prev) =>
                        prev.map((item, i) =>
                          i === idx ? {...item, notes: e.target.value} : item,
                        ),
                      )
                    }
                    className="flex-1 min-h-[44px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-3 text-sm"
                  />

                  <label className="min-h-[44px] px-3.5 rounded-[10px] border border-slate-200 dark:border-[#2B3952] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0">
                    <Camera className="w-4 h-4" />
                    <span>{room.photo_data_url ? 'Photo Added' : 'Add Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="sr-only"
                      onChange={(e) => handleRoomPhoto(idx, e.target.files?.[0])}
                    />
                  </label>
                </div>

                {room.photo_data_url && (
                  <img
                    src={room.photo_data_url}
                    alt={`${room.room} inspection preview`}
                    referrerPolicy="no-referrer"
                    className="h-24 w-auto rounded-lg object-cover border border-slate-200 dark:border-[#2B3952]"
                  />
                )}
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-[#2B3952] space-y-3">
            <div>
              <label
                htmlFor="inspection-signature"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Resident Electronic Signature
              </label>
              <input
                id="inspection-signature"
                type="text"
                value={signature}
                onChange={(e) => {
                  setSignature(e.target.value);
                  setInspectionError('');
                }}
                className="w-full min-h-[46px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-3.5 text-sm"
              />
            </div>

            {inspectionError && (
              <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
                {inspectionError}
              </p>
            )}
            {inspectionFeedback && (
              <div
                role="status"
                className="flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{inspectionFeedback}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full min-h-[48px] rounded-[10px] bg-[#0F766E] hover:bg-[#115E59] dark:bg-[#14B8A6] dark:text-slate-950 text-white text-sm font-semibold active:scale-[0.98] spring-transition"
            >
              Submit {inspectionType} Checklist
            </button>
          </div>
        </form>
      )}

      {/* Form 2: Notice to Vacate */}
      {activeTab === 'vacate' && (
        <form
          onSubmit={handleVacateSubmit}
          key={vacateShake}
          className={`rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] p-5 sm:p-6 space-y-4 ${
            vacateError ? 'animate-gentle-shake' : ''
          }`}
        >
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              30-Day Notice to Vacate — Unit {unit.unit_number}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Logs your move-out date directly to management and schedules deposit return details.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="vacate-date-input"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Planned Move-Out Date
              </label>
              <input
                id="vacate-date-input"
                type="date"
                value={moveOutDate}
                onChange={(e) => {
                  setMoveOutDate(e.target.value);
                  setVacateError('');
                }}
                className="w-full min-h-[46px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-3.5 font-mono-num text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="vacate-forwarding-input"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Forwarding Address (Security Deposit)
              </label>
              <input
                id="vacate-forwarding-input"
                type="text"
                placeholder="123 New Street, City, State ZIP"
                value={forwardingAddress}
                onChange={(e) => {
                  setForwardingAddress(e.target.value);
                  setVacateError('');
                }}
                className="w-full min-h-[46px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-3.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="vacate-reason-input"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Reason / Notes (Optional)
            </label>
            <textarea
              id="vacate-reason-input"
              rows={3}
              placeholder="e.g., Relocating for work..."
              value={vacateReason}
              onChange={(e) => setVacateReason(e.target.value)}
              className="w-full rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] p-3.5 text-sm"
            />
          </div>

          {vacateError && (
            <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
              {vacateError}
            </p>
          )}
          {vacateFeedback && (
            <div
              role="status"
              className="flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{vacateFeedback}</span>
            </div>
          )}

          <button
            type="submit"
            className="w-full min-h-[48px] rounded-[10px] bg-[#0F766E] hover:bg-[#115E59] dark:bg-[#14B8A6] dark:text-slate-950 text-white text-sm font-semibold active:scale-[0.98] spring-transition"
          >
            Submit Notice to Vacate
          </button>
        </form>
      )}

      {/* Form 3: Online Rental Application */}
      {activeTab === 'application' && (
        <form
          onSubmit={handleApplicationSubmit}
          key={appShake}
          className={`rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] p-5 sm:p-6 space-y-4 ${
            appError ? 'animate-gentle-shake' : ''
          }`}
        >
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              Online Rental Application
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Saves applicant profile to PM_Database and attaches income/ID verification.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="app-unit-select"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Desired Unit
              </label>
              <select
                id="app-unit-select"
                value={appUnitId}
                onChange={(e) => setAppUnitId(e.target.value)}
                className="w-full min-h-[46px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-3.5 text-sm"
              >
                {(vacantUnits.length > 0 ? vacantUnits : [unit]).map((u) => (
                  <option key={u.unit_id} value={u.unit_id}>
                    {u.property_name} — Unit {u.unit_number} (${u.monthly_rent.toLocaleString()}/mo)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="app-movein-input"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Desired Move-In Date
              </label>
              <input
                id="app-movein-input"
                type="date"
                value={appMoveIn}
                onChange={(e) => setAppMoveIn(e.target.value)}
                className="w-full min-h-[46px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-3.5 font-mono-num text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="app-name-input"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Full Name
              </label>
              <input
                id="app-name-input"
                type="text"
                placeholder="Alex Morgan"
                value={appName}
                onChange={(e) => {
                  setAppName(e.target.value);
                  setAppError('');
                }}
                className="w-full min-h-[46px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-3.5 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="app-email-input"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Email Address
              </label>
              <input
                id="app-email-input"
                type="email"
                placeholder="alex@example.com"
                value={appEmail}
                onChange={(e) => {
                  setAppEmail(e.target.value);
                  setAppError('');
                }}
                className="w-full min-h-[46px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-3.5 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="app-employer-input"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Current Employer
              </label>
              <input
                id="app-employer-input"
                type="text"
                placeholder="Company name"
                value={appEmployer}
                onChange={(e) => setAppEmployer(e.target.value)}
                className="w-full min-h-[46px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-3.5 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="app-income-input"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Gross Monthly Income (USD)
              </label>
              <input
                id="app-income-input"
                type="number"
                min="0"
                placeholder="5500"
                value={appIncome}
                onChange={(e) => {
                  setAppIncome(e.target.value);
                  setAppError('');
                }}
                className="w-full min-h-[46px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-3.5 font-mono-num text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="min-h-[44px] px-4 rounded-[10px] border border-slate-200 dark:border-[#2B3952] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 cursor-pointer">
              <FileUp className="w-4 h-4" />
              <span>{appDocName || 'Attach Paystubs / Photo ID'}</span>
              <input
                type="file"
                accept="image/*,.pdf"
                className="sr-only"
                onChange={(e) => setAppDocName(e.target.files?.[0]?.name ?? '')}
              />
            </label>
            <input
              type="tel"
              aria-label="Applicant phone number"
              placeholder="Phone (512) 555-0199"
              value={appPhone}
              onChange={(e) => setAppPhone(e.target.value)}
              className="min-h-[44px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-3.5 text-sm"
            />
          </div>

          {appError && (
            <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
              {appError}
            </p>
          )}
          {appFeedback && (
            <div
              role="status"
              className="flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{appFeedback}</span>
            </div>
          )}

          <button
            type="submit"
            className="w-full min-h-[48px] rounded-[10px] bg-[#0F766E] hover:bg-[#115E59] dark:bg-[#14B8A6] dark:text-slate-950 text-white text-sm font-semibold active:scale-[0.98] spring-transition"
          >
            Submit Rental Application
          </button>
        </form>
      )}
    </div>
  );
};
