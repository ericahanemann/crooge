# TODO

## Next Features (after prod deploy)

- [ ] Add password recovery
- [ ] Add email verification
- [ ] Design and build the dashboard page. What it shows is decided: see
      "Dashboard" in the requirements doc.
- [ ] Shared recurring expenses (rent, subscriptions). Occurrences are only
      created when the owner opens a month, so a friend wouldn't see June's
      share until then. Needs a split stored on `RecurringSeries`, and
      occurrences also created when the friend reads their list.
- [ ] Shared expenses, further ideas: settling several shares at once,
      offsetting debts, partial payments, reminders, recording "I owe
      someone", and friends without an account.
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
