# TODO

## Next Features (after prod deploy)

- [ ] Add password recovery
- [ ] Add email verification
- [ ] Design and build the dashboard page
- [ ] Shared bills — split a bill with one or more friends; track how much
      you owe each other. Likely needs a "friends" concept first (connecting
      two accounts).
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
