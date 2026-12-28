// Same figures as the app's demo data. "paid" and "due" are rent only; the late fee is separate.
window.UNITS = [
  {unit:'101', name:'Maya Lin', place:'Maple Court Duplex', rent:2150, nov:2150, dec:2150, fee:0, note:'Paid Dec 1 by autopay', ticket:'Slow kitchen sink drain, $165 estimate, needs approval'},
  {unit:'102', name:'Marcus Vance', place:'Maple Court Duplex', rent:1850, nov:1850, dec:0, fee:75, note:'Nothing paid for December, plus a $75 late fee'},
  {unit:'201', name:'Elena Rostova', place:'Oakridge Fourplex', rent:1650, nov:1650, dec:1650, fee:0, note:'Paid Dec 2 online'},
  {unit:'202', name:'Devon Brooks', place:'Oakridge Fourplex', rent:1700, nov:1700, dec:1000, fee:0, note:'Paid $1,000 on Dec 3, $700 promised by Friday', ticket:'HVAC blowing lukewarm air, $240 estimate, dispatched'},
  {unit:'203', name:'', place:'Oakridge Fourplex', rent:1675, vacant:true, note:'Ready to lease'},
];
window.usd = n => '$' + n.toLocaleString('en-US');
window.owes = u => u.vacant ? 0 : u.rent - u.dec + u.fee;
if (new URLSearchParams(location.search).has('shot')) document.documentElement.classList.add('shot');
