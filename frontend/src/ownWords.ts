/** What a bench types in, fitted to the middle of the sentence it is said in. Nobody types it knowing where it will
 * stand, so it can open with a capital or an article of its own; and a name has to keep its capital there. */

/** The articles and the rest which come before a noun, so that it needs no "the". */
const BEFORE =
  'the a an this that these those all any both each every some several various certain another no his her their its your our my one two three four five six seven eight nine ten eleven twelve'

/** Words which are ordinary at the start of what is typed, and no part of a name. */
const ORDINARY = new Set(
  `${BEFORE} it he she they we you there who what when where while because as since if although after before during by in on at
  from for with without to not nobody nothing somebody someone anybody anyone anything everybody everyone everything other
  previous earlier past further repeated similar recent current many more most much such
  people person police officer staff neighbour resident customer child children partner parent mother father family friend member
  victim complainant witness shop store premises address home house flat school park station owner manager landlord occupier
  behaviour offence offending incident conduct evidence violence harassment drink alcohol drugs
  bicycle bike car van lorry vehicle motorcycle motorbike moped scooter trailer caravan boat television laptop tablet camera
  phone mobile telephone computer drive memory watch jewellery necklace bracelet earring handbag bag rucksack suitcase wallet
  purse cash money card clothes clothing shoes coat jacket trainers tool drill hammer screwdriver crowbar bolt cutter gloves mask
  balaclava spray paint aerosol can bottle spirits beer perfume cosmetics food meat goods item stock property contents equipment
  machine machinery knife knives blade sword machete axe bat baton gun air rifle shotgun pistol ammunition crossbow catapult
  fishing rod net grow lamp light tent hydroponic fan scales seed plant pipe grinder foil packaging lighter key number plate
  document passport licence paper false counterfeit stolen golf furniture sofa bed book toy game games console printer speaker
  headphones radio stereo lawnmower garden power electric electrical kitchen mountain chainsaw ladder copper lead scrap cable
  black white grey gray brown red blue green yellow orange pink purple silver gold golden tan brindle fawn cream ginger tabby
  tortoiseshell large small big little long short old young new used male female adult unknown wooden metal steel plastic leather
  remaining
  animal pet dog puppy cat kitten horse pony foal donkey mule cow cattle calf bull sheep lamb goat pig piglet hen chicken
  cockerel duck goose geese poultry bird parrot budgerigar pigeon rabbit hamster guinea gerbil rat mouse mice ferret tortoise
  snake lizard reptile spider fish exotic wild farm livestock bitch stray pit terrier bulldog mastiff rottweiler mongrel crossbreed
  cross spaniel collie greyhound lurcher whippet poodle`.split(/\s+/),
)
export const ordinary = (word: string): boolean => {
  const w = word.toLowerCase()
  return [w, w.replace(/s$/, ''), w.replace(/es$/, ''), w.replace(/ies$/, 'y')].some((form) => ORDINARY.has(form))
}

/** A kind of dog or other animal, and so no name of one. */
const KIND =
  /^(?:dog|puppy|cat|kitten|horse|pony|foal|donkey|cow|sheep|goat|pig|rabbit|parrot|bird|terrier|bull|bulldog|bully|mastiff|rottweiler|mongrel|crossbreed|cross|type|spaniel|collie|greyhound|lurcher|whippet|poodle|staffordshire|staffie|labrador|retriever|alsatian|shepherd|hound|bitch|tosa|dogo|fila|husky|akita|dobermann?|corso|xl)s?$/i
/** Those of them which are as likely to be a name where they stand alone. */
const NAMED_FOR = /^(?:bull|bully|shepherd|cross|type|xl)$/i

const ownStops = (text: string): string => text.trim().replace(/[.;,]+$/, '')
const down = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1)
const opening = (text: string): string => /^[^\s,.;:'’]+/.exec(text)?.[0] ?? ''

/** What can only be said in ordinary words, as what must not be done opens with a verb: taken down but where it opens
 * with initials, and without a "must not" of its own. */
export function lowered(text: string): string {
  const words = ownStops(text).replace(/^(?:you |the defendant |they )?(?:must|shall)(?: not)?\s+/i, '')
  return /^[A-Z](?![a-z ])/.test(words) ? words : down(words)
}

/** What can open with a name or a make, which keeps its capital. */
export function ownWords(text: string): string {
  const words = ownStops(text)
  return ordinary(opening(words)) ? down(words) : words
}

/** A person or a place. "The Red Lion" and "Park Road" are names all through. */
export function named(text: string): string {
  const words = ownStops(text)
  return /^\S+\s+[a-z]/.test(words) ? ownWords(words) : words
}

/** It is counted, or somebody's, or has an article already. */
const settled = (words: string): boolean =>
  /^[£\d]/.test(words) || BEFORE.split(' ').includes(opening(words).toLowerCase()) || /^(?:[^\s,]+\s){0,2}[^\s,]+(?:['’]s|s['’])\s/.test(words)

/** A thing before the court: "the spray paint", "the Samsung television", "Jane Smith’s bicycle". */
export function thing(text: string): string {
  const words = ownWords(text)
  return words === '' || settled(words) ? words : `the ${words}`
}

/** An animal, by its name or by what it looks like: "Rex", "the brown Staffordshire bull terrier", "the dog called
 * Bella". */
export function creature(text: string): string {
  const words = ownStops(text)
  // An article makes it a description, and this one is before the court.
  if (/^(?:a|an|the)\s/i.test(words)) return `the ${ownWords(words.replace(/^\S+\s+/, ''))}`
  if (settled(words)) return ownWords(words)
  const [head] = words.split(/\s*[,(–&]|\s+(?:-|and|an?|the|who|which|that|called|named|with)\s/i)
  const parts = head.split(/\s+/)
  const last = parts[parts.length - 1]
  const described = parts.length > 1 ? KIND.test(last) || /^[a-z]/.test(last) : KIND.test(last) && !NAMED_FOR.test(last)
  return described ? `the ${ownWords(words)}` : words
}

/** A name with something said of it after a comma, closed with another where the sentence goes on. */
export const aside = (text: string): string => (text.includes(',') ? `${text},` : text)
