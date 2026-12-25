/** What signs say and in which colours: names come from the map, inks from what one expects of such a shop. */
const RED = [214, 40, 36], BLUE = [38, 84, 186], GREEN = [34, 128, 70], YELLOW = [246, 190, 36], ORANGE = [236, 118, 30], PURPLE = [112, 56, 150], WHITE = [246, 244, 236], TEAL = [30, 130, 140], BLACK = [40, 42, 46];
/** Chains people know by their colour, in the languages of the map. [names, letters, cloth and bands] */
const KNOWN = [
  [/target|giant eagle|cvs|walgreens|costco|staples|arby|kfc|chick-fil|tim horton|sheetz|speedway|keybank|bank of america|ace hardware|exxon|texaco|circle k|red lobster|raising cane|five guys|jersey mike|dairy queen|\bdq\b|wendy|advance auto|office depot|tractor supply|harris teeter|h-e-b|coles|coca|bunnings/i, RED, RED],
  [/kroger|chase|walmart|aldi|best buy|goodyear|ikea|lowe|aaa\b|sam's club|chevron|arco|ross\b|gap\b|old navy|petsmart|capital one|citi|domino|cinemark|amc\b|big w|kemba|ihop/i, BLUE, BLUE],
  [/mcdonald|shell|midas|buffalo wild|denny|waffle house|cosi|qdoba|sonic|noodles|jimmy john|subway|bob evans/i, YELLOW, [150, 34, 30]],
  [/starbucks|\bbp\b|publix|whole foods|holiday inn|td bank|huntington|fifth third|panera|citizens|dollar tree|sprouts|john deere|woolworths|safeway|valvoline|krispy|culver|petco|meijer|bibibop/i, GREEN, GREEN],
  [/home depot|pnc|dunkin|discount tire|getgo|popeyes|autozone|u-haul|nando|big lots|orange/i, ORANGE, ORANGE],
  [/taco bell|planet fitness|fedex|goodwill|yahoo/i, PURPLE, PURPLE],
];
const BY_CLASS = { bank: [[WHITE, BLUE], [WHITE, GREEN], [WHITE, RED]], pharmacy: [[RED, RED], [BLUE, BLUE]], fuel: [[RED, RED], [BLUE, BLUE], [GREEN, GREEN], [ORANGE, ORANGE]], grocery: [[RED, RED], [GREEN, GREEN]], ice_cream: [[TEAL, [214, 120, 150]]], lodging: [[BLUE, BLUE], [RED, RED], [GREEN, GREEN]], cafe: [[WHITE, [70, 48, 36]], [GREEN, GREEN]] };
const OTHERS = [[WHITE, BLACK], [RED, RED], [WHITE, [120, 36, 32]], [BLUE, BLUE], [GREEN, GREEN], [ORANGE, [120, 60, 24]], [WHITE, [34, 60, 90]], [YELLOW, BLACK], [TEAL, TEAL]];

/** { text, ink, cloth } of a name; r in 0..1 picks among what is likely. */
export function bannerOf(name, cls, r) {
  const known = KNOWN.find(([q]) => q.test(name)), list = BY_CLASS[cls] ?? OTHERS, [ink, cloth] = known ? [known[1], known[2]] : list[Math.min(list.length - 1, Math.floor(r * list.length))];
  return { text: name.length > 26 ? name.slice(0, 26).replace(/\s+\S*$/, '') : name, ink, cloth };
}
const WORDS = ['Nails', 'Pizza', 'Dental', 'Cleaners', 'Salon', 'Barber', 'Fitness', 'Subs', 'Tax', 'Tan', 'Optical', 'Pets', 'Florist', 'Books', 'Bakery', 'Liquor', 'Phones', 'Chiropractic', 'Gifts', 'Grill', 'Insurance', 'Karate', 'Massage', 'Shoes', 'Toys', 'Tacos', 'Vapor', 'Sushi'], LARGE = ['Market', 'Furniture', 'Outlet', 'Hardware', 'Fitness', 'Auto Parts', 'Garden', 'Grill', 'Diner', 'Pets'];
/** A shop the map does not name says what it sells. */
export const wordFor = (r, large = false) => { const l = large ? LARGE : WORDS; return l[Math.min(l.length - 1, Math.floor(r * l.length))]; };
