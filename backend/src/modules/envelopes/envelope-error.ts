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

export const envelopeShared = () =>
  new EnvelopeError(
    409,
    "a shared envelope can't be archived",
    "envelope_shared",
  );

export const notManager = () =>
  new EnvelopeError(
    409,
    "only whoever manages the shared envelope can do this",
    "not_manager",
  );

export const tooManyPeople = () =>
  new EnvelopeError(
    422,
    "too many people in one shared envelope",
    "too_many_people",
  );

export const memberNotFound = () =>
  new EnvelopeError(404, "nobody with this id in the envelope");

export const inviteNotFound = () =>
  new EnvelopeError(404, "invitation not found");

export const cdiUnavailable = () =>
  new EnvelopeError(
    503,
    "the CDI rates this envelope needs couldn't be loaded",
    "cdi_unavailable",
  );

export const cdiRequiresBrl = () =>
  new EnvelopeError(
    409,
    "only an account in BRL can follow the CDI",
    "cdi_requires_brl",
  );

export const emptiedLater = () =>
  new EnvelopeError(
    409,
    "everything was taken out of the envelope after that deposit",
    "emptied_later",
  );

export const envelopeTooLarge = () =>
  new EnvelopeError(
    422,
    "the envelope would hold more than an amount can be",
    "envelope_too_large",
  );
