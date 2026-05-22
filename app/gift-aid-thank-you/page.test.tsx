import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

vi.mock('@/shared/api', () => ({
  createThankYouMail: vi.fn(),
}));

// next/navigation is not available in jsdom
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => ({ get: vi.fn() }),
}));

import GiftAidThankYouPage from './page';

const BASE_SESSION = {
  campaignTitle: 'Save the Bees',
  donationAmount: 23,
  giftAidBonus: 5.75,
  totalImpact: 28.75,
  donorName: 'Milton Jones',
  declarationId: 'decl_test_001',
  transactionId: 'in_test_001',
};

const seedSession = (data: object) => {
  sessionStorage.setItem('giftAidThankYou', JSON.stringify(data));
};

describe('GiftAidThankYouPage — email pre-fill', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('auto-opens receipt form pre-filled when donorEmail is in giftAidThankYou session', () => {
    seedSession({ ...BASE_SESSION, donorEmail: 'milton@example.com' });

    render(<GiftAidThankYouPage />);

    const input = screen.getByRole('textbox', { name: /email address/i });
    expect(input).toBeVisible();
    expect(input).toHaveValue('milton@example.com');
  });

  it('falls back to donorEmail sessionStorage key when giftAidThankYou has no email', () => {
    seedSession({ ...BASE_SESSION, donorEmail: null });
    sessionStorage.setItem('donorEmail', 'fallback@example.com');

    render(<GiftAidThankYouPage />);

    const input = screen.getByRole('textbox', { name: /email address/i });
    expect(input).toBeVisible();
    expect(input).toHaveValue('fallback@example.com');
  });

  it('does not open the receipt form when no email is available', () => {
    seedSession({ ...BASE_SESSION, donorEmail: null });

    render(<GiftAidThankYouPage />);

    expect(screen.queryByRole('textbox', { name: /email address/i })).toBeNull();
    expect(screen.getByRole('button', { name: /send receipt/i })).toBeVisible();
  });
});
