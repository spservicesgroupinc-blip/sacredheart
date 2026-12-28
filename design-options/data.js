// The app's own demo data, extended for the design options. Nothing invented.
window.SH = {
  month: 'December 2026',
  due: 7350,
  collected: 4800,
  properties: [
    {
      name: 'Maple Court Duplex',
      address: '412 Maple Court, Austin, TX 78704',
      units: [
        { unit: '101', tenant: 'Maya Lin', rent: 2150, dec: 2150, fee: 0, leaseEnd: 'Feb 28, 2027', lastPay: 'Dec 1, 2026', method: 'autopay', note: 'Paid Dec 1 by autopay',
          repair: { title: 'Slow kitchen sink drain and P trap drip', level: 'Approval needed', state: 'Received', at: 'Saturday 9:20 AM', est: 165 } },
        { unit: '102', tenant: 'Marcus Vance', rent: 1850, dec: 0, fee: 75, leaseEnd: 'Apr 30, 2027', lastPay: 'Nov 4, 2026', method: 'Zelle', note: 'Nothing for December, plus a $75 late fee', phone: '(512) 555-0164',
          repair: { title: 'The light switch zapped me', level: 'Emergency', state: 'Received', at: 'Today 10:47 AM' } },
      ],
    },
    {
      name: 'Oakridge Fourplex',
      address: '880 Oakridge Drive, Austin, TX 78745',
      units: [
        { unit: '201', tenant: 'Elena Rostova', rent: 1650, dec: 1650, fee: 0, leaseEnd: 'Jan 14, 2027', lastPay: 'Dec 2, 2026', method: 'online', note: 'Paid Dec 2 online' },
        { unit: '202', tenant: 'Devon Brooks', rent: 1700, dec: 1000, fee: 0, leaseEnd: 'Jul 31, 2027', lastPay: 'Dec 3, 2026', method: 'online', note: 'Paid $1,000 on Dec 3, $700 promised by Friday', phone: '(512) 555-0117',
          repair: { title: 'HVAC blowing lukewarm air in heat mode', level: 'Dispatched', state: 'Scheduled', at: 'Thursday 4:45 AM', est: 240 } },
        { unit: '203', tenant: '', rent: 1675, vacant: true, leaseEnd: '', note: 'Ready to lease' },
      ],
    },
  ],
  repairs: [
    { id: 'r1', title: 'The light switch zapped me', tenant: 'Marcus Vance', unit: '102', place: 'Maple Court Duplex', at: 'Today 10:47 AM', level: 'Emergency', state: 'Received', thread: 1, phone: '(512) 555-0164' },
    { id: 'r2', title: 'HVAC blowing lukewarm air in heat mode', tenant: 'Devon Brooks', unit: '202', place: 'Oakridge Fourplex', at: 'Thursday 4:45 AM', level: 'In progress', state: 'Scheduled', est: 240, phone: '(512) 555-0117' },
    { id: 'r3', title: 'Slow kitchen sink drain and P trap drip', tenant: 'Maya Lin', unit: '101', place: 'Maple Court Duplex', at: 'Saturday 9:20 AM', level: 'Approval needed', state: 'Received', est: 165, phone: '(512) 555-0102' },
  ],
  fixed: [
    { title: 'Rekeyed front lock after move out', unit: '203', place: 'Oakridge Fourplex', at: 'Nov 12, 2026' },
  ],
  prompt: { tenant: 'Devon Brooks', unit: '202', paid: 1000, rent: 1700, owes: 700, text: 'Unit 202 still owes $700 for rent due Dec 1, 2026. No late fee is added until you answer.' },
  tenant: {
    name: 'Marcus Vance', unit: '102', place: 'Maple Court Duplex',
    owes: 1925, due: 'Dec 1, 2026', canPay: true,
    ledger: [
      { date: 'Dec 6, 2026', kind: 'Late fee', amount: 75 },
      { date: 'Dec 1, 2026', kind: 'Rent', amount: 1850 },
      { date: 'Nov 4, 2026', kind: 'Paid by Zelle', amount: -1850, receipt: true },
      { date: 'Nov 1, 2026', kind: 'Rent', amount: 1850 },
    ],
  },
};
window.usd = n => (n < 0 ? '\u2212$' : '$') + Math.abs(n).toLocaleString('en-US');
window.owes = u => u.vacant ? 0 : u.rent - u.dec + u.fee;
if (new URLSearchParams(location.search).has('shot')) document.documentElement.classList.add('shot');
