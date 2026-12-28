import React, {useState} from 'react';
import {
  Lease,
  MoveInspection,
  PropertyUnit,
  RentalApplication,
  RoomCondition,
  VacateNotice,
} from '../../types/pm';
import {compressImageFile} from '../../lib/compressImage';
import {buttonClass, inputClass, labelClass, Page, Pick, PickRow} from '../ui/controls';
import {day, dollars} from '../ui/format';

interface TenantFormsViewProps {
  unit: PropertyUnit;
  lease: Lease;
  vacantUnits: PropertyUnit[];
  onSubmitInspection: (inspection: Omit<MoveInspection, 'inspection_id' | 'submitted_at'>) => Promise<boolean>;
  onSubmitVacate: (notice: Omit<VacateNotice, 'vacate_id' | 'submitted_at' | 'acknowledged'>) => Promise<boolean>;
  onSubmitApplication: (
    application: Omit<RentalApplication, 'application_id' | 'submitted_at' | 'status'>,
  ) => Promise<boolean>;
}

type ActiveFormTab = 'inspection' | 'vacate' | 'application';

const DEFAULT_ROOMS: RoomCondition[] = [
  {room: 'Kitchen', condition: 'Not checked', notes: ''},
  {room: 'Living Room', condition: 'Not checked', notes: ''},
  {room: 'Primary Bedroom', condition: 'Not checked', notes: ''},
  {room: 'Bathroom', condition: 'Not checked', notes: ''},
];

const fileLabelClass =
  'shrink-0 cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent';

const FormMessage: React.FC<{error: string; feedback: string}> = ({error, feedback}) => (
  <>
    {error && (
      <p role="alert" className="text-label font-medium text-danger">
        {error}
      </p>
    )}
    {feedback && (
      <p role="status" className="flex items-start gap-2 text-label font-medium text-success">
        <span>{feedback}</span>
      </p>
    )}
  </>
);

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
  const [signature, setSignature] = useState('');
  const [inspectionFeedback, setInspectionFeedback] = useState('');
  const [inspectionError, setInspectionError] = useState('');
  const [photosLoading, setPhotosLoading] = useState(0);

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
  const [appMoveIn, setAppMoveIn] = useState('');
  const [appDocName, setAppDocName] = useState('');
  const [appError, setAppError] = useState('');
  const [appFeedback, setAppFeedback] = useState('');
  const [appShake, setAppShake] = useState(0);

  const handleRoomPhoto = async (roomIndex: number, file?: File) => {
    if (!file) return;
    setInspectionError('');
    setPhotosLoading((n) => n + 1);
    try {
      const {dataUrl} = await compressImageFile(file, 800, 0.7);
      setRooms((prev) =>
        prev.map((r, idx) => (idx === roomIndex ? {...r, photo_data_url: dataUrl} : r)),
      );
    } catch (err) {
      setInspectionError(err instanceof Error ? err.message : 'This photo could not be added.');
    } finally {
      setPhotosLoading((n) => n - 1);
    }
  };

  const handleInspectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signature.trim()) {
      setInspectionError('Please type your full name as electronic signature.');
      return;
    }
    if(!await onSubmitInspection({
      unit_id: unit.unit_id,
      lease_id: lease.lease_id,
      inspection_type: inspectionType,
      rooms,
      tenant_signature: signature.trim(),
    }))return;
    setInspectionError('');
    setInspectionFeedback(
      `${inspectionType === 'Move-In' ? 'Move-in' : 'Move-out'} checklist saved to the owner’s view. No message was sent.`,
    );
    setRooms(DEFAULT_ROOMS);
    setSignature('');
  };

  const handleVacateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveOutDate || !forwardingAddress.trim()) {
      setVacateError('Planned move-out date and forwarding address are required.');
      setVacateShake((s) => s + 1);
      return;
    }
    if(!await onSubmitVacate({
      unit_id: unit.unit_id,
      lease_id: lease.lease_id,
      tenant_name: lease.tenant_name,
      planned_move_out_date: moveOutDate,
      forwarding_address: forwardingAddress.trim(),
      reason: vacateReason.trim(),
    }))return;
    setVacateError('');
    setVacateFeedback(
      `Notice to Vacate saved for ${day(moveOutDate)}. A request was opened for management.`,
    );
    setMoveOutDate('');
    setForwardingAddress('');
    setVacateReason('');
  };

  const handleApplicationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericIncome = Number(appIncome);
    if (!appName.trim() || !appEmail.trim() || !Number.isFinite(numericIncome) || numericIncome <= 0) {
      setAppError('Applicant name, email, and valid monthly income are required.');
      setAppShake((s) => s + 1);
      return;
    }
    if(!await onSubmitApplication({
      unit_id: appUnitId,
      applicant_name: appName.trim(),
      email: appEmail.trim(),
      phone: appPhone.trim(),
      monthly_income: numericIncome,
      employer: appEmployer.trim(),
      desired_move_in: appMoveIn,
      document_name: appDocName,
      document_preview_url: '',
    }))return;
    setAppError('');
    setAppFeedback(`Application for ${appUnitId} saved to the owner’s review list. No message was sent.`);
    setAppName('');
    setAppEmail('');
    setAppPhone('');
    setAppEmployer('');
    setAppIncome('');
    setAppDocName('');
    setAppMoveIn('');
  };

  return (
    <Page title="Forms" subtitle="For residents and applicants">
      <div className="max-w-2xl pb-8">
        <PickRow label="Choose a form">
          {(
            [
              ['inspection', 'Move checklist'],
              ['vacate', 'Notice to vacate'],
              ['application', 'Rental application'],
            ] as [ActiveFormTab, string][]
          ).map(([key, label]) => (
            <Pick key={key} active={activeTab === key} onClick={() => setActiveTab(key)}>
              {label}
            </Pick>
          ))}
        </PickRow>

        {/* Form 1: Move-In / Move-Out Condition Checklist */}
        {activeTab === 'inspection' && (
          <form onSubmit={handleInspectionSubmit} className="panel mt-8 divide-y divide-hairline p-4 md:p-6">
            <div className="pb-4">
              <h2 className="text-section">Condition checklist</h2>
              <p className="mt-1 text-label text-subtext">
                Note the condition of each room and add a photo from your phone.
              </p>
              <div className="mt-3">
                <PickRow label="Checklist type">
                  {(['Move-In', 'Move-Out'] as const).map((t) => (
                    <Pick key={t} active={inspectionType === t} onClick={() => setInspectionType(t)}>
                      {t === 'Move-In' ? 'Move in' : 'Move out'}
                    </Pick>
                  ))}
                </PickRow>
              </div>
            </div>

            {rooms.map((room, idx) => (
              <section key={room.room} aria-label={room.room} className="space-y-3 py-4">
                <h3 className="font-big text-section">{room.room}</h3>
                  <PickRow label={`${room.room} condition`}>
                    {(['Good', 'Fair', 'Needs Repair'] as RoomCondition['condition'][]).map((c) => (
                      <Pick
                        key={c}
                        active={room.condition === c}
                        onClick={() =>
                          setRooms((prev) =>
                            prev.map((item, i) => (i === idx ? {...item, condition: c} : item)),
                          )
                        }
                      >
                        {c}
                      </Pick>
                    ))}
                  </PickRow>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <label className="min-w-0 flex-1">
                      <span className={labelClass}>Notes</span>
                      <input
                        type="text"
                        aria-label={`${room.room} condition notes`}
                        placeholder="Scuffs, fixtures, appliances"
                        value={room.notes}
                        onChange={(e) =>
                          setRooms((prev) =>
                            prev.map((item, i) =>
                              i === idx ? {...item, notes: e.target.value} : item,
                            ),
                          )
                        }
                        className={inputClass()}
                      />
                    </label>

                    <label className={buttonClass('secondary', fileLabelClass)}>
                      <span>{room.photo_data_url ? 'Photo added' : 'Add photo'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        aria-label={`${room.room} photo`}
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
                      className="h-24 w-auto max-w-full rounded-control object-cover"
                    />
                  )}
              </section>
            ))}

            <div className="space-y-4 pt-4">
              <div>
                <label htmlFor="inspection-signature" className={labelClass}>
                  Resident electronic signature
                </label>
                <input
                  id="inspection-signature"
                  name="signature"
                  type="text"
                  autoComplete="name"
                  aria-invalid={inspectionError ? true : undefined}
                  value={signature}
                  onChange={(e) => {
                    setSignature(e.target.value);
                    setInspectionError('');
                  }}
                  className={inputClass(Boolean(inspectionError))}
                />
              </div>

              <FormMessage error={inspectionError} feedback={inspectionFeedback} />
              <button
                type="submit"
                disabled={photosLoading > 0}
                className={buttonClass('primary', 'w-full')}
              >
                {photosLoading > 0
                  ? 'Adding photo…'
                  : `Submit ${inspectionType === 'Move-In' ? 'move-in' : 'move-out'} checklist`}
              </button>
            </div>
          </form>
        )}

        {/* Form 2: Notice to Vacate */}
        {activeTab === 'vacate' && (
          <form
            onSubmit={handleVacateSubmit}
            key={vacateShake}
            className={`panel mt-8 space-y-4 p-4 md:p-6 ${vacateError ? 'animate-gentle-shake' : ''}`}
          >
            <div>
              <h2 className="text-section">30-Day Notice to Vacate, Unit {unit.unit_number}</h2>
              <p className="mt-1 text-label text-subtext">
                Saves your move-out date and forwarding address to the owner’s view. It does not
                notify management yet.
              </p>
            </div>

            <div>
              <label htmlFor="vacate-date-input" className={labelClass}>
                Planned move-out date
              </label>
              <input
                id="vacate-date-input"
                name="move-out-date"
                type="date"
                aria-invalid={vacateError && !moveOutDate ? true : undefined}
                value={moveOutDate}
                onChange={(e) => {
                  setMoveOutDate(e.target.value);
                  setVacateError('');
                }}
                className={inputClass(Boolean(vacateError && !moveOutDate))}
              />
            </div>

            <div>
              <label htmlFor="vacate-forwarding-input" className={labelClass}>
                Forwarding address (security deposit)
              </label>
              <input
                id="vacate-forwarding-input"
                name="forwarding-address"
                type="text"
                autoComplete="street-address"
                placeholder="123 New Street, City, State ZIP"
                aria-invalid={vacateError && !forwardingAddress.trim() ? true : undefined}
                value={forwardingAddress}
                onChange={(e) => {
                  setForwardingAddress(e.target.value);
                  setVacateError('');
                }}
                className={inputClass(Boolean(vacateError && !forwardingAddress.trim()))}
              />
            </div>

            <div>
              <label htmlFor="vacate-reason-input" className={labelClass}>
                Reason or notes (optional)
              </label>
              <textarea
                id="vacate-reason-input"
                name="reason"
                rows={3}
                placeholder="e.g., Relocating for work"
                value={vacateReason}
                onChange={(e) => setVacateReason(e.target.value)}
                className={inputClass()}
              />
            </div>

            <FormMessage error={vacateError} feedback={vacateFeedback} />
            <button type="submit" className={buttonClass('primary', 'w-full')}>
              Submit Notice to Vacate
            </button>
          </form>
        )}

        {/* Form 3: Online Rental Application */}
        {activeTab === 'application' && (
          <form
            onSubmit={handleApplicationSubmit}
            key={appShake}
            className={`panel mt-8 space-y-4 p-4 md:p-6 ${appError ? 'animate-gentle-shake' : ''}`}
          >
            <div>
              <h2 className="text-section">Rental application</h2>
              <p className="mt-1 text-label text-subtext">
                Saves your details to the owner’s review list. For an attachment, only the file name
                is saved, not the file.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[repeat(2,minmax(0,1fr))]">
              <div className="min-w-0 sm:col-span-2">
                <label htmlFor="app-unit-select" className={labelClass}>
                  Desired unit
                </label>
                <select
                  id="app-unit-select"
                  name="unit"
                  value={appUnitId}
                  onChange={(e) => setAppUnitId(e.target.value)}
                  className={inputClass()}
                >
                  {(vacantUnits.length > 0 ? vacantUnits : [unit]).map((u) => (
                    <option key={u.unit_id} value={u.unit_id}>
                      {u.property_name}, Unit {u.unit_number} ({dollars(u.monthly_rent)}/mo)
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-0">
                <label htmlFor="app-movein-input" className={labelClass}>
                  Desired move-in date
                </label>
                <input
                  id="app-movein-input"
                  name="move-in-date"
                  type="date"
                  value={appMoveIn}
                  onChange={(e) => setAppMoveIn(e.target.value)}
                  className={inputClass()}
                />
              </div>

              <div className="min-w-0">
                <label htmlFor="app-name-input" className={labelClass}>
                  Full name
                </label>
                <input
                  id="app-name-input"
                  name="name"
                  type="text"
                  autoComplete="name"
                  placeholder="Alex Morgan"
                  aria-invalid={appError && !appName.trim() ? true : undefined}
                  value={appName}
                  onChange={(e) => {
                    setAppName(e.target.value);
                    setAppError('');
                  }}
                  className={inputClass(Boolean(appError && !appName.trim()))}
                />
              </div>

              <div className="min-w-0">
                <label htmlFor="app-email-input" className={labelClass}>
                  Email address
                </label>
                <input
                  id="app-email-input"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="alex@example.com"
                  aria-invalid={appError && !appEmail.trim() ? true : undefined}
                  value={appEmail}
                  onChange={(e) => {
                    setAppEmail(e.target.value);
                    setAppError('');
                  }}
                  className={inputClass(Boolean(appError && !appEmail.trim()))}
                />
              </div>

              <div className="min-w-0">
                <label htmlFor="app-phone-input" className={labelClass}>
                  Phone
                </label>
                <input
                  id="app-phone-input"
                  name="tel"
                  type="tel"
                  autoComplete="tel"
                  aria-label="Applicant phone number"
                  placeholder="(512) 555-0199"
                  value={appPhone}
                  onChange={(e) => setAppPhone(e.target.value)}
                  className={inputClass()}
                />
              </div>

              <div className="min-w-0">
                <label htmlFor="app-employer-input" className={labelClass}>
                  Current employer
                </label>
                <input
                  id="app-employer-input"
                  name="organization"
                  type="text"
                  autoComplete="organization"
                  placeholder="Company name"
                  value={appEmployer}
                  onChange={(e) => setAppEmployer(e.target.value)}
                  className={inputClass()}
                />
              </div>

              <div className="min-w-0">
                <label htmlFor="app-income-input" className={labelClass}>
                  Gross monthly income (USD)
                </label>
                <input
                  id="app-income-input"
                  name="monthly-income"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  placeholder="5500"
                  aria-invalid={appError && !(Number(appIncome) > 0) ? true : undefined}
                  value={appIncome}
                  onChange={(e) => {
                    setAppIncome(e.target.value);
                    setAppError('');
                  }}
                  className={inputClass(Boolean(appError && !(Number(appIncome) > 0)))}
                />
              </div>

              <div className="min-w-0 sm:col-span-2">
                <span className={labelClass}>Paystubs or photo ID</span>
                <label className={buttonClass('secondary', `w-full min-w-0 ${fileLabelClass}`)}>
                  <span className="truncate">{appDocName || 'Attach a file'}</span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    aria-label="Attach paystubs or photo ID"
                    className="sr-only"
                    onChange={(e) => setAppDocName(e.target.files?.[0]?.name ?? '')}
                  />
                </label>
                <p className="mt-1 text-meta text-subtext">
                  Only the file name is saved for now, not the file.
                </p>
              </div>
            </div>

            <FormMessage error={appError} feedback={appFeedback} />
            <button type="submit" className={buttonClass('primary', 'w-full')}>
              Submit Rental Application
            </button>
          </form>
        )}
      </div>
    </Page>
  );
};
