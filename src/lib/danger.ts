/**
 * Plain rules, never AI. They also run in the browser, so advice appears with no signal.
 * When unsure they lean towards safety. Add real phrases to issues.test.ts when one is missed.
 */

/** Words that name a danger only to say there isn't one, or that mean something ordinary. */
const harmless = [
  /\b(not|isn't|no|without|never)\s+(really\s+)?(an?\s+|any\s+)?(emergency|fires?|flames?|smoke|gas (smell|leak|odou?r)|sparks?|flood\w*|immediate danger|burning( smell)?)\b/g,
  /\b(won't|doesn't|don't|does not|will not|can't|not|no longer)\s+spark\w*/g,
  /\b(fire|smoke) (escape|extinguisher|door|pit|place|station|hydrant)s?\b|\bflood ?lights?\b|\bspark ?plugs?\b/g,
  /\bemergency (exit|light|door|contact|number|key|kit)s?\b/g,
  /\b(neighbou?rs?|people|someone|somebody|guests?|tenants?|kids|guys?|man|woman|they|he|she)( \w+)? (is|are|was|were|keeps?|been)( \w+)? smoking\b/g,
  /\b(cigarettes?|cigars?|weed|marijuana|pot) smok(e|ing)\b|\bsmok(es?|ing) (cigarettes?|cigars?|weed|marijuana|pot)\b/g,
];
const smokeAlarm = /\b(smoke|fire) (and carbon monoxide )?(detector|alarm)s?\b/g;
const coAlarm = /\b(carbon monoxide|co) (detector|alarm|monitor)s?\b/g;
const sounding =
  /\b(going off|goes off|went off|sounding|sounds|blaring|won't stop|non-?stop|dizzy|sick|nause\w*|headaches?)\b/;

const dangers = [
  /\b(on fire|fires?|flames?|smoke|smoking|smoky)\b/,
  /\b(smell\w*|something|it's|is|are|outlet|walls?|wir(es?|ing)|plastic|electrical)\b.{0,25}\bburning\b(?! (hot|out|through))/,
  /\b(burnt|burning|scorched)\b.{0,15}\b(smell|odou?r|plastic|rubber|wir(es?|ing))\b|\bsmell\w*.{0,20}\bburnt\b/,
  /\bspark(s|ed|ing|y)?\b|\barcing\b|\belectrocuted\b/,
  /\bshocked (me|him|her|us|my|by)\b|\b(got|get|getting|gave|gives|giving)\b.{0,12}\b(an? )?(electric(al)? )?shock(ed|s)?\b/,
  /\b(live|exposed|bare) (electrical )?wir(es?|ing)\b|\bwir(es?|ing)\b.{0,15}\b(exposed|sticking out|hanging out)\b/,
  /\b(outlet|switch|socket|panel|breaker|cord|plug)\b.{0,30}\b(melt\w*|scorch\w*)\b/,
  /\bgas\b.{0,40}\b(leak\w*|smell\w*|odou?r|hiss\w*|fumes|coming out|escaping)\b/,
  /\b(leak\w*|smell\w*|odou?r|hiss\w*|fumes)\b.{0,40}\bgas\b/,
  /\brotten eggs?\b|\bcarbon monoxide\b|\bco (leak|poisoning)\b/,
  /\bflood\w*\b|\bgushing\b|\bpipes? (has |have |just )?burst\b|\bburst pipes?\b/,
  /\bwater\b.{0,30}\b(pouring|rushing)\b|\b(pouring|rushing)\b.{0,20}\bwater\b/,
  /\b(pipe|wall|ceiling)s?\b.{0,20}\bspraying\b|\bspraying\b.{0,25}\b(pipe|wall|ceiling)s?\b/,
  /\bfill(ing|ed) (up )?with water\b/,
  /\bceiling\b.{0,30}\b(collaps\w*|caving|caved|falling)\b/,
  /\bemergency\b|\bimmediate danger\b/,
];
const pressing =
  /\bno heat\b|\bheat(er|ing)?\b.{0,20}\b(is out|not working at all)\b|\b(can't|cannot|won't|doesn't|will not) lock\b|\bactively leaking\b|\bsewage\b|\bno (running )?water\b|\block(ed)? out\b|\bwater\b.{0,25}\b(through|from) the (ceiling|light)\b/;
const water = /\b(water|leak\w*|flood\w*|pipes?|gush\w*|burst|sewage|overflow\w*|drip\w*|puddles?)\b/;

const plain = (text: string) => text.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');

/** Someone could be hurt: get out and call 911. */
export function isDanger(text: string) {
  let rest = plain(text);
  const loud = sounding.test(rest);
  const beeping = /\bbeep\w*/.test(rest);
  // Carbon monoxide has no smell: any sound from its alarm counts, low battery or not.
  if (rest.search(coAlarm) >= 0 && (loud || beeping || /\bchirp\w*/.test(rest))) return true;
  // A chirping smoke alarm needs a battery. One that is sounding is a danger.
  if (rest.search(smokeAlarm) >= 0 && (loud || (beeping && !/\b(chirp\w*|batter\w+|every)\b/.test(rest)))) return true;
  rest = rest.replace(coAlarm, ' ').replace(smokeAlarm, ' ');
  for (const re of harmless) rest = rest.replace(re, ' ');
  return dangers.some((re) => re.test(rest));
}
/** Cannot wait, but nobody needs to leave. */
export const isPressing = (text: string) => pressing.test(plain(text));
export const isWater = (text: string) => water.test(plain(text));

export const SAFETY = 'Get to safety first, then call 911. Do that before anything else.';
