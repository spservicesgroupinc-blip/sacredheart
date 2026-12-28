/**
 * Plain rules, never AI. They also run in the browser, so advice appears with no signal.
 * When unsure they lean towards safety. Add real phrases to issues.test.ts when one is missed.
 */

/** Words that name a danger only to say there isn't one, or that mean something ordinary. */
const harmless = [
  /\b(not|isn't|no|without|never)\s+(really\s+)?(an?\s+|any\s+)?(emergency|fires?|flames?|smoke|gas (smell|leak|odou?r)|sparks?|flood\w*|immediate danger|burning( smell)?)\b/g,
  /\b(won't|doesn't|don't|does not|will not|can't|not|no longer)\s+spark\w*/g,
  /\b(fire|smoke) (escape|extinguisher|door|pit|place|station|hydrant|ant|stick|tv|inspector|marshal|drill|lane|sprinkler)s?\b|\bflood ?lights?\b|\bspark ?plugs?\b/g,
  /\bemergency (exit|light|door|contact|number|key|kit)s?\b/g,
  /\b(neighbou?rs?|people|someone|somebody|guests?|tenants?|kids|guys?|man|woman)( \w+)? (is|are|was|were|keeps?|been)( \w+)? smoking\b/g,
  /\b(cigarettes?|cigars?|weed|marijuana) smok(e|ing)\b|\bsmok(es?|ing) (cigarettes?|cigars?|weed|marijuana)\b/g,
  /\bsmoking (is |isn't )?(allowed|area|policy|sign|permitted)\b/g,
  /\b(doesn't|don't|do not|does not|didn't) smell (any |like )?gas\b/g,
  /\b(not|isn't) filling (up )?with water\b|\bceiling (paint|tile|fan)\b/g,
];
const smokeAlarm = /\b(smoke|fire) (and carbon monoxide )?(detector|alarm)s?\b/g;
const coAlarm = /\b(carbon monoxide|co) (detector|alarm|monitor)s?\b/g;
const sounding =
  /\b(going off|goes off|went off|sounding|sounds|blaring|won't (stop|quit)|non-?stop|ringing|alarming|triggered|dizzy|sick|nause\w*|headaches?)\b/;

const dangers = [
  /\b(on fire|fires?|flames?|smoke|smoking|smoky)\b/,
  /\b(smell\w*|something|it's|is|are|outlet|walls?|wir(es?|ing)|plastic|electrical)\b.{0,25}\bburning\b(?! (hot|out|through))/,
  /\b(burnt|burning|scorched)\b.{0,15}\b(smell|odou?r|plastic|rubber|wir(es?|ing))\b|\bsmell\w*.{0,20}\bburnt\b/,
  /\bspark(s|ed|ing|y)?\b|\barcing\b|\belectrocuted\b/,
  /\b(shock(s|ed)|zap(s|ped)) (me|him|her|us|my)\b|\b(shocked|zapped)\b.{0,20}\b(outlet|switch|wires?|plug|faucet|stove|fridge|appliance|panel|light)\b|\b(got|get|getting|gave|gives|giving)\b.{0,12}\b(an? )?(electric(al)? )?shock(ed|s)?\b/,
  /\b(live|exposed|bare) (electrical )?wir(es?|ing)\b|\bwir(es?|ing)\b.{0,15}\b(exposed|sticking out|hanging out)\b/,
  /\b(outlet|switch|socket|panel|breaker|cord|plug|power strip|wir(es?|ing))\b.{0,30}\b(melt\w*|scorch\w*|burned|burnt)\b/,
  /\bburned (plastic|rubber|wir(es?|ing))\b|\bexplo(ded?|ding|sion)\b/,
  /\bwater\b.{0,40}\b(outlet|socket|breaker|electrical|fuse box|light fixture|light|panel)\b/,
  /\b(downed|fallen) (power )?lines?\b|\bpower lines? (is |are )?down\b/,
  /\bpropane\b.{0,30}\b(leak\w*|smell\w*)\b|\bsmell\w*.{0,20}\bpropane\b/,
  /\bgas (line|pipe|main)\b.{0,20}\b(broke\w*|cut|burst|damaged)\b|\bgas (alarm|detector)\b.{0,30}\b(going off|went off|sounding|beep\w*|ringing)\b/,
  /\bgas\b.{0,40}\b(leak\w*|smell\w*|odou?r|hiss\w*|fumes|coming out|escaping)\b/,
  /\b(leak\w*|smell\w*|odou?r|hiss\w*|fumes)\b.{0,40}\bgas\b/,
  /\brotten eggs?\b|\bcarbon monoxide\b|\bco (leak|poisoning)\b/,
  /\bflood\w*\b|\bgushing\b|\bpipes? (has |have |just )?burst\b|\bburst pipes?\b/,
  /\bwater\b.{0,30}\b(pouring|rushing)\b|\b(pouring|rushing)\b.{0,20}\bwater\b/,
  /\b(pipe|wall|ceiling)s?\b.{0,20}\bspraying\b|\bspraying\b.{0,25}\b(pipe|wall|ceiling)s?\b/,
  /\bfill(ing|ed) (up )?with water\b/,
  /\b(ceiling|roof|floor|stairs?|staircase|balcony|wall)\b.{0,20}\b(collaps\w*|caving|caved|falling (down|in)|fell|came down)\b/,
  /\bemergency\b|\bimmediate danger\b/,
];
const pressing =
  /\bno heat\b|\bheat(er|ing)?\b.{0,20}\b(is out|not working at all)\b|\b(can't|cannot|won't|doesn't|will not) lock\b|\bactively leaking\b|\bsewage\b|\bno running water\b|\b(have|has|got|there's|is) no water( at all)?( in the \w+)?[.!]*$|\block(ed)? out\b|\bwater\b.{0,25}\b(through|from) the (ceiling|light)\b/;
const water = /\b(water|leak\w*|flood\w*|pipes?|gush\w*|burst|sewage|overflow\w*|drip\w*|puddles?)\b/;

const plain = (text: string) => text.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');

/** Someone could be hurt: get out and call 911. */
export function isDanger(text: string) {
  let rest = plain(text);
  const loud = sounding.test(rest);
  const beeping = /\bbeep\w*/.test(rest);
  // Carbon monoxide has no smell, so its alarm is believed unless the message is plainly about upkeep.
  if (
    rest.search(coAlarm) >= 0 &&
    (loud || beeping || /\bchirp\w*|\d/.test(rest) || !/\b(missing|install\w*|replac\w*|expired|need|needs|no|test\w*)\b/.test(rest))
  )
    return true;
  // A chirping smoke alarm needs a battery. One that is sounding is a danger.
  if (rest.search(smokeAlarm) >= 0 && (loud || (beeping && !/\bchirp\w*|\b(low|dead|needs?|replace|new) (a |an |the |new )*batter\w+|\bbattery (is |was )?(low|dead)|\bevery (few |\d+ )?(seconds?|minutes?|hours?)\b/.test(rest)))) return true;
  rest = rest.replace(coAlarm, ' ').replace(smokeAlarm, ' ');
  for (const re of harmless) rest = rest.replace(re, ' ');
  return dangers.some((re) => re.test(rest));
}
/** "The leak is fixed, thanks": only used once the landlord has already answered a danger. */
export const isAllClear = (text: string) =>
  /\b(fixed|gone|is out|was out|put out|cleaned up|false alarm|all clear|stopped|resolved)\b/.test(plain(text)) &&
  !/\b(still|again|back|not|isn't|now there|but)\b/.test(plain(text));
/** Cannot wait, but nobody needs to leave. */
export const isPressing = (text: string) => pressing.test(plain(text));
export const isWater = (text: string) => water.test(plain(text));

export const SAFETY = 'Get to safety first, then call 911. Do that before anything else.';
