# TODO

## Next Features (after prod deploy)

- [ ] Add password recovery
- [ ] Add email verification
- [ ] Design and build the dashboard page
- [ ] Shared recurring expenses (rent, subscriptions). Occurrences are only
      created when the owner opens a month, so a friend wouldn't see June's
      share until then. Needs a split stored on `RecurringSeries`, and
      occurrences also created when the friend reads their list.
- [ ] Shared expenses, further ideas: settling several shares at once,
      offsetting debts, partial payments, reminders, recording "I owe
      someone", and friends without an account.
- [ ] Savings: automatic yield. Decided:
      - Each envelope yields a typed percentage of the CDI, or nothing.
        Changing the percentage only affects the days ahead.
      - The daily CDI comes from the Central Bank's public API (SGS series
        12), using the last known rate if it's down. It only makes sense for
        accounts in BRL.
      - An optional "available from" date warns about an early withdrawal
        but never blocks it.
      - Envelopes show the total before taxes and what would be received
        after them, and can be marked tax-free (LCI/LCA). The tax depends on
        the age of each deposit, oldest money out first.
      - The amount typed in a withdrawal is what the user receives, the tax
        leaves the envelope on top of it. "Update value" is before taxes.
        A goal's progress is after taxes.
      - Currency can't change while an envelope follows the CDI.
      - Before building: find official sources for the IOF table, and check
        whether LCI/LCA are taxed from 2027.
- [ ] Savings: shared envelopes. Decided:
      - Each person keeps their own part, with their own rate and yield, and
        can only change that. The total saved only counts the user's part.
      - Friends with the same currency join by accepting an invitation. They
        see each other's totals, deposits and withdrawals. What was saved
        before sharing shows as a single starting amount.
      - The creator manages the name, goal and invitations. If they leave,
        whoever joined first takes over.
      - Leaving turns the user's part into a personal envelope. Unfriending
        only warns. Currency can't change while in a shared envelope.
- [ ] Savings: a chart of the total over the last 12 months.
- [ ] Savings: a monthly reminder to save, recorded only once confirmed.
- [ ] Move Google OAuth config to production — flip the Google Auth
      platform's publishing status from Testing to "In production" once
      this needs to be open to more than the handful of people added as
      test users.

## Maintenance

- [ ] Drop the `overrides` in `backend/package.json` once Prisma ships
      patched dependencies. `prisma@7.10.1` pins `mysql2@3.24.4` and (via
      `@prisma/config`) `effect@3.20.0`, both flagged by `npm audit`, so the
      overrides force `mysql2@3.25.0` and `effect@3.22.6`. After a Prisma
      upgrade, remove them, run `npm install` and check `npm audit`. If it's
      clean, keep them out.
