import { RuleError } from "../../http/rule-error.ts";

/** A rule about envelopes was broken. */
export class EnvelopeError extends RuleError {}

export const envelopeNotFound = () =>
  new EnvelopeError(404, "envelope not found");

export const entryNotFound = () =>
  new EnvelopeError(404, "envelope entry not found");

export const envelopeArchived = () =>
  new EnvelopeError(409, "this envelope is archived", "envelope_archived");

export const envelopeNotEmpty = () =>
  new EnvelopeError(
    409,
    "only an empty envelope can be archived",
    "envelope_not_empty",
  );

export const entryNotEditable = () =>
  new EnvelopeError(
    409,
    "an adjustment can't be edited, only deleted",
    "entry_not_editable",
  );

export const insufficientFunds = () =>
  new EnvelopeError(
    422,
    "the envelope wouldn't have enough money on that date",
    "insufficient_funds",
  );

export const envelopeTooLarge = () =>
  new EnvelopeError(
    422,
    "the envelope would hold more than an amount can be",
    "envelope_too_large",
  );
