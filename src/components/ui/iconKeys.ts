/**
 * Which icon an expense shows. Display only: nothing here is saved.
 *
 * Expenses added with the old quick chips start with an emoji ("🍕 Food").
 * That emoji is taken off the label, as before, and mapped to the matching
 * icon, so old entries look like new ones without rewriting any data.
 * Otherwise a few common words pick the icon; anything else gets a receipt.
 */
export type IconKey = 'food' | 'chai' | 'cab' | 'fuel' | 'groceries' | 'movie' | 'home' | 'trip' | 'party' | 'receipt';

/** One-tap descriptions in the add-expense form. The plain word is what gets saved. */
export const QUICK_EXPENSES: readonly { label: string; icon: IconKey }[] = [
  { label: 'Food', icon: 'food' },
  { label: 'Chai', icon: 'chai' },
  { label: 'Cab', icon: 'cab' },
  { label: 'Groceries', icon: 'groceries' },
  { label: 'Movie', icon: 'movie' },
  { label: 'Fuel', icon: 'fuel' },
];

/** Group name ideas (welcome screen shows the first three). The plain name is what gets saved. */
export const GROUP_PRESETS: readonly { label: string; icon: IconKey }[] = [
  { label: 'PG', icon: 'home' },
  { label: 'Goa trip', icon: 'trip' },
  { label: 'Office lunch', icon: 'food' },
  { label: 'Party', icon: 'party' },
];

const EMOJI: Record<string, IconKey> = {};
const add = (key: IconKey, list: string) => [...list].forEach((e) => e.trim() && (EMOJI[e] = key));
add('food', '🍕🍔🍟🌮🌯🍱🍛🍜🍲🍽🥘🍝🥗🥪🍳🥞🍗🍖🍣🍤');
add('chai', '☕🍵🧋🥤');
add('cab', '🚕🚖🚗🚘🛺🛵🏍🚲');
add('fuel', '⛽');
add('groceries', '🛒🧺🥦🥛🍎🥕');
add('movie', '🎬🍿🎟🎞📺');
add('home', '🏠🏡🏨🏢🛏');
add('trip', '🏖🏝✈🧳🚆🚌🗺🏔⛰');
add('party', '🎉🎂🥳🎁🎈🍻🍾');
add('receipt', '🧾💡💸💰');

// First match wins, so the more specific words come first ("Cab from airport" is a cab).
const WORDS: [IconKey, RegExp][] = [
  ['chai', /\b(chai|tea|coffee|cafe|café)\b/i],
  ['fuel', /\b(fuel|petrol|diesel|cng)\b/i],
  ['cab', /\b(cabs?|taxi|uber|ola|rapido|auto|rickshaw|ride|scooter|bike)\b/i],
  ['groceries', /\b(grocery|groceries|vegetables?|veggies|fruits?|milk|kirana|supermarket|blinkit|zepto|bigbasket|instamart)\b/i],
  ['movie', /\b(movies?|films?|cinema|netflix|concert)\b/i],
  ['party', /\b(party|birthday|celebration|cake|gifts?)\b/i],
  ['home', /\b(rent|pg|flat|room|hostel|deposit|villa|hotel|stay|airbnb|homestay|maintenance)\b/i],
  ['trip', /\b(trips?|travel|flights?|train|bus|tickets?|visa|holiday|vacation)\b/i],
  ['food', /\b(food|dinner|lunch|breakfast|brunch|meals?|restaurant|pizza|burger|biryani|snacks?|dosa|thali|swiggy|zomato|dhaba)\b/i],
];

const LEADING_EMOJI = /^(\p{Extended_Pictographic})️?\s*(.*)$/u;

export function expenseIcon(description: string): { key: IconKey; label: string } {
  const m = description.match(LEADING_EMOJI);
  if (m) return { key: EMOJI[m[1]!] ?? wordIcon(m[2]!) ?? 'receipt', label: m[2] || description };
  return { key: wordIcon(description) ?? 'receipt', label: description };
}

function wordIcon(text: string): IconKey | null {
  return WORDS.find(([, re]) => re.test(text))?.[0] ?? null;
}
