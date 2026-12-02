import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BudgetAllocationSection } from './budget-allocation-section';
import type { BudgetReport } from '../schemas';

const year = (fiscalYear: string, totalExpenditure: number) => ({
  fiscalYear,
  revenueReceipts: 1,
  capitalReceipts: 1,
  totalReceipts: 2,
  revenueExpenditure: totalExpenditure / 2,
  capitalExpenditure: totalExpenditure / 2,
  totalExpenditure,
  documentUrl: `https://budget.uk.gov.in/${fiscalYear}.pdf`,
  provenance: null,
});

const BUDGET: BudgetReport = {
  fiscalYear: '2026-27',
  total: 1117032100,
  departmentTotal: 1117032100,
  summary: year('2026-27', 1117032100),
  history: [year('2026-27', 1117032100), year('2025-26', 1011753300)],
  availableYears: ['2026-27', '2025-26'],
  departments: [],
};

describe('BudgetAllocationSection', () => {
  it('gives each year its own public address on the budget pages', () => {
    render(<BudgetAllocationSection budget={BUDGET} basePath="/budget" />);

    expect(screen.getByRole('link', { name: '2026-27' }).getAttribute('href')).toBe('/budget');
    expect(screen.getByRole('link', { name: '2025-26' }).getAttribute('href')).toBe(
      '/budget/2025-26'
    );
    expect(screen.queryByRole('button', { name: 'View year' })).toBeNull();
  });

  it('keeps the workspace reloading itself with the chosen year', () => {
    render(<BudgetAllocationSection budget={BUDGET} />);

    expect(screen.getByRole('link', { name: '2025-26' }).getAttribute('href')).toBe(
      '/governance?budgetYear=2025-26#budget-allocation-heading'
    );
    expect(screen.getByRole('button', { name: 'View year' })).toBeTruthy();
  });
});
