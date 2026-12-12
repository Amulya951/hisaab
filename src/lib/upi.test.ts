import { describe, expect, it } from 'vitest';
import { buildUpiLink, isValidVpa, upiAmount } from './upi';

describe('buildUpiLink', () => {
  it('builds a standard upi://pay link', () => {
    expect(buildUpiLink({ payeeVpa: 'rahul@okaxis', payeeName: 'Rahul Sharma', amount: 45050 })).toBe(
      'upi://pay?pa=rahul@okaxis&pn=Rahul%20Sharma&am=450.50&cu=INR',
    );
  });

  it('adds an encoded note when given', () => {
    const link = buildUpiLink({ payeeVpa: 'a.b@ybl', payeeName: 'A', amount: 100, note: 'Goa trip & more' });
    expect(link).toBe('upi://pay?pa=a.b@ybl&pn=A&am=1.00&cu=INR&tn=Goa%20trip%20%26%20more');
  });

  it('rejects invalid VPAs and amounts', () => {
    expect(() => buildUpiLink({ payeeVpa: 'not-a-vpa', payeeName: 'X', amount: 100 })).toThrow(/UPI ID/);
    expect(() => buildUpiLink({ payeeVpa: 'x@ybl', payeeName: 'X', amount: 0 })).toThrow();
  });
});

describe('isValidVpa', () => {
  it.each(['rahul@okaxis', '9876543210@paytm', 'first.last-1@oksbi'])('accepts %s', (v) => {
    expect(isValidVpa(v)).toBe(true);
  });
  it.each(['', '@ybl', 'rahul@', 'rahul@@ybl', 'ra hul@ybl', 'r@1bank'])('rejects %j', (v) => {
    expect(isValidVpa(v)).toBe(false);
  });
});

describe('upiAmount', () => {
  it('always has two decimals', () => {
    expect(upiAmount(5)).toBe('0.05');
    expect(upiAmount(120000)).toBe('1200.00');
  });
});
