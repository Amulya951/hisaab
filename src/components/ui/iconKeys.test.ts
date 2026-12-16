import { describe, expect, it } from 'vitest';
import { expenseIcon } from './iconKeys';

describe('expenseIcon', () => {
  it('maps the old emoji quick chips to icons and strips the emoji from the label', () => {
    expect(expenseIcon('🍕 Food')).toEqual({ key: 'food', label: 'Food' });
    expect(expenseIcon('☕ Chai')).toEqual({ key: 'chai', label: 'Chai' });
    expect(expenseIcon('🚕 Cab')).toEqual({ key: 'cab', label: 'Cab' });
    expect(expenseIcon('🛒 Groceries')).toEqual({ key: 'groceries', label: 'Groceries' });
    expect(expenseIcon('🎬 Movie')).toEqual({ key: 'movie', label: 'Movie' });
    expect(expenseIcon('⛽ Fuel')).toEqual({ key: 'fuel', label: 'Fuel' });
  });

  it('handles emoji with a variation selector', () => {
    expect(expenseIcon('🏖️ Goa')).toEqual({ key: 'trip', label: 'Goa' });
  });

  it('falls back to the words when the emoji is unknown', () => {
    expect(expenseIcon('🦄 Dinner')).toEqual({ key: 'food', label: 'Dinner' });
    expect(expenseIcon('🦄 Something')).toEqual({ key: 'receipt', label: 'Something' });
  });

  it('keeps an emoji-only description as its own label', () => {
    expect(expenseIcon('🍕')).toEqual({ key: 'food', label: '🍕' });
  });

  it('picks icons from common words, specific ones first', () => {
    expect(expenseIcon('Cab from airport').key).toBe('cab');
    expect(expenseIcon('Chai and bun maska').key).toBe('chai');
    expect(expenseIcon("Dinner at Britto's").key).toBe('food');
    expect(expenseIcon('Villa booking, 3 nights').key).toBe('home');
    expect(expenseIcon('Rent, this month').key).toBe('home');
    expect(expenseIcon('Movie tickets').key).toBe('movie');
    expect(expenseIcon('Train tickets').key).toBe('trip');
    expect(expenseIcon('Petrol').key).toBe('fuel');
    expect(expenseIcon('Groceries').key).toBe('groceries');
  });

  it('uses a receipt for anything else, and keeps the text as typed', () => {
    expect(expenseIcon('Parasailing')).toEqual({ key: 'receipt', label: 'Parasailing' });
    expect(expenseIcon('Electricity bill')).toEqual({ key: 'receipt', label: 'Electricity bill' });
  });

  it('matches whole words only', () => {
    expect(expenseIcon('Autograph book').key).toBe('receipt');
    expect(expenseIcon('Teak table').key).toBe('receipt');
  });
});
