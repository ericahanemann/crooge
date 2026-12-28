// Mirrors the backend's request bounds (`backend/src/http/schemas/common.ts`)
// so the dialogs can explain a rejected value instead of falling through to
// the generic "Something went wrong". Keep the two in sync by hand.
export const MAX_INSTALLMENTS = 120;
export const MAX_SHARES_PER_EXPENSE = 10;
export const MAX_DESCRIPTION_LENGTH = 200;
export const MAX_LABEL_LENGTH = 50;
export const MAX_CDI_PERCENT = 500;
export const MAX_ENVELOPE_PEOPLE = 10;
