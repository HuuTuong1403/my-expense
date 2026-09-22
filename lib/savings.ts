/** Simple interest at maturity: principal * rate%/year * termMonths/12 */
export function expectedInterestAtMaturity(
  principal: number,
  interestRate: number,
  termMonths: number,
): number {
  if (principal <= 0 || interestRate <= 0 || termMonths <= 0) {
    return 0;
  }
  return Math.round((principal * interestRate * termMonths) / 100 / 12);
}

/** Pro-rata interest by calendar days held: principal * rate%/year * days/365 */
export function interestForDaysHeld(
  principal: number,
  interestRate: number,
  daysHeld: number,
): number {
  if (principal <= 0 || interestRate <= 0 || daysHeld <= 0) {
    return 0;
  }
  return Math.round((principal * interestRate * daysHeld) / 100 / 365);
}

export function computeMaturityDate(startDate: Date, termMonths: number): Date {
  const result = new Date(startDate);
  result.setMonth(result.getMonth() + termMonths);
  return result;
}

export function daysBetween(from: Date, to: Date): number {
  const msPerDay = 24 * 60 * 60 * 1000;
  const start = Date.UTC(
    from.getFullYear(),
    from.getMonth(),
    from.getDate(),
  );
  const end = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.max(0, Math.floor((end - start) / msPerDay));
}

export function daysRemainingUntil(maturityDate: Date, now = new Date()): number {
  return daysBetween(now, maturityDate);
}

/** Interest used when closing: full term if matured, else pro-rata by days held. */
export function settlementInterest(input: {
  principal: number;
  interestRate: number;
  termMonths: number;
  startDate: Date;
  maturityDate: Date;
  closedAt?: Date;
}): number {
  const closedAt = input.closedAt ?? new Date();
  if (closedAt >= input.maturityDate) {
    return expectedInterestAtMaturity(
      input.principal,
      input.interestRate,
      input.termMonths,
    );
  }
  const daysHeld = daysBetween(input.startDate, closedAt);
  return interestForDaysHeld(input.principal, input.interestRate, daysHeld);
}
