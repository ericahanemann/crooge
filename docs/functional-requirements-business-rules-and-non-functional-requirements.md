# Crooge — Functional Requirements, Business Rules and Non-Functional Requirements

## The project

Crooge is a personal finance app: account balance, monthly income/expenses, expense categorization, and credit cards (current bill, future bills, early bill payment). This document is the starting point for the back-end: an API in **Fastify** + **Prisma** + **PostgreSQL**, living in a `backend/` folder next to `frontend/` in this repo.

Each user has exactly one implicit account/balance — it isn't a modeled "bank account" the user creates or manages, just a running tally of what's coming in and going out. There's no separate account-creation step; it exists as soon as the user signs up.

---

## Functional Requirements

### Authentication and user

- [x] It should be possible to sign up (name, email, password)
- [x] It should be possible to sign in (email, password)
- [x] It should be possible to sign in with Google (ID-token flow via Google Identity Services — `POST /api/v1/sessions/google` creates an account on first use or signs into an existing one; see the business rules below for the account-linking policy) 
- [x] It should be possible to get the logged-in user's profile
- [x] It should be possible to edit the logged-in user's profile (`PATCH /api/v1/me` — name/email/preferences; `PATCH /api/v1/me/password` for password changes, kept separate)
- [x] It should be possible to log out

### Monthly summary, income and expenses

- [x] It should be possible to get the financial summary of a month
- [x] It should be possible to navigate to other months and get that month's summary/transactions
- [x] It should be possible to register a one-time income
- [x] It should be possible to register a one-time expense
- [x] It should be possible to register an installment expense
- [x] It should be possible to register a recurring expense
- [x] It should be possible to edit or delete a one-time/installment/recurring transaction (`PATCH`/`DELETE /api/v1/transactions/:id` — editing an installment/recurring occurrence is limited to description/category, see business rule below; deleting a recurring occurrence offers "this one" vs. "this and all future")
- [x] It should be possible to get the list of transactions for a month
- [x] It should be possible to search transactions by description (client-side, over the fetched month)
- [x] It should be possible to filter transactions by category (client-side, over the fetched month)

### Categories

- [x] It should be possible to get the list of a user's categories — seeded at signup with a starter set (13 expense + 5 income), persisted as real per-user `Category` rows; there's no separate hardcoded "built-in" list, a seeded category is just an ordinary row from that point on (see `frontend/DESIGN.md` "Categories"). The list also always includes the categories the app manages itself (credit card bill, shared expense repayment, savings envelope), created the first time it's requested
- [x] It should be possible to register, rename/re-icon, and delete a custom category (persisted, scoped to the creating user)

### Credit cards

- [x] It should be possible to register a credit card
- [x] It should be possible to edit or archive (soft-delete) a credit card
- [x] It should be possible to get the user's list of credit cards (a user may have multiple)
- [x] It should be possible to get a card's current bill
- [x] It should be possible to get a card's bill history
- [x] It should be possible to get the transactions for a specific bill/month of a card
- [x] It should be possible to register a purchase on a credit card
- [x] It should be possible to pay off one or more of a card's bills (current and/or future) — see business rule below for how this is actually modeled

### Shared expenses

A shared expense is a normal expense with one or more **shares**: what each friend owes the person who paid (the **owner**). It is a record-keeping tool. The app never moves money.

- [x] It should be possible to share an expense with one or more friends, both when registering it and later, when editing it
- [x] It should be possible to split an expense equally between the owner and the chosen friends, and to edit each amount
- [x] It should be possible to see the shares you owe and the shares owed to you, with the total of each side, on the Friends page
- [x] It should be possible for a friend to mark a share as paid, which registers an expense for them and an income for the owner
- [x] It should be possible for the owner to mark a share as received, and for the friend to then add the matching expense or dismiss the suggestion
- [x] It should be possible to undo a payment
- [x] It should be possible for a friend to decline a share, and for the owner to correct and resend it or drop it
- [x] It should be possible to see which expenses are shared in the transaction lists
- [x] It should be possible to see in the menu how many shares need attention

### Savings (Mattress / Colchão)

Money the user has put away, kept in **envelopes**. Like shared expenses, it is a record-keeping tool. The app never moves money.

- [x] It should be possible to create an envelope, optionally with money that was already saved and with a goal (an amount, and a date)
- [x] It should be possible to put money into an envelope and take it out, in part or completely
- [x] It should be possible to correct how much an envelope holds, recording the difference as yield
- [x] It should be possible to see everything saved, each envelope's total and history, and the progress towards its goal
- [x] It should be possible to see how much was saved in total at the end of each of the last 12 months. It is worked out from the history, so correcting an old entry changes it, and it only counts the user's own parts
- [x] It should be possible to edit or delete an entry of an envelope
- [x] It should be possible to edit, archive, reopen and delete an envelope
- [x] It should be possible to see on the monthly page how much was saved and taken out that month
- [x] It should be possible to have an envelope yield a percentage of the CDI by itself
- [x] It should be possible to see how much would be received after taxes, and the estimated tax of a withdrawal before recording it
- [x] It should be possible to note when the bank allows the money to be taken out
- [x] It should be possible to share an envelope with friends, who join by accepting an invitation
- [x] It should be possible to see how much everyone has saved together, how much each person has, and what each one put in and took out
- [x] It should be possible to leave a shared envelope, and for its manager to remove people and cancel invitations

### Dashboard

What can only be seen across months, or by combining the other pages. It doesn't repeat what they already show.

- [x] It should be possible to see how much of each of the next 6 months is already spoken for (installments, recurring expenses and card bills), compared with the user's typical income
- [x] It should be possible to have one emergency envelope, new or one that already exists, and to see how many months of spending it would cover
- [x] It should be possible to see which categories are furthest above and below the user's usual by this day of the month
- [x] It should be possible to see what each recurring expense costs per year, their total, and the annual charges coming up
- [x] It should be possible to see which credit card gives the longest time to pay for something bought today
- [x] It should be possible to see how many small purchases were made this month and what they add up to
- [x] It should be possible to see what the envelopes yielded this month, and which recurring expenses that covers

---

## Business Rules

### Authentication and user

- [x] The user must not be able to sign up with a duplicate email
- [x] The password must meet minimum security requirements: a minimum length, plus at least one number and one symbol (minimum length 8, at least one digit, at least one symbol)
- [x] A Google sign-in whose email matches an existing *passwordless* account (or has no match at all) is linked/created automatically; a Google sign-in whose email matches an existing account that **has** a password is refused (`409`) rather than auto-linked — this app's own signup never verifies email ownership, so an attacker could have pre-created an account under someone else's email, and auto-linking would hand the real owner into an account the attacker's password still unlocks. Completing that link requires proving the existing password first (`POST /api/v1/sessions`, then the authenticated `POST /api/v1/me/google`)
- [x] A user may have both a password and a linked Google account at once, in either order — a password account can link Google later (profile page), and a Google-only account can set a password later (same page, no `currentPassword` required since none exists yet)

### Income and expenses

- [x] The amount of an income or expense must be greater than zero
- [x] Description, date, and category are required on every transaction
- [x] An installment expense must have at least 2 installments
- [x] An installment expense automatically generates one installment on each of the following bills/months, for the total amount divided by the number of installments
- [x] A recurring expense repeats automatically every month (or year, depending on frequency) until canceled — no fixed horizon or cron infra: each occurrence is a real `Transaction` row materialized lazily (on the next `GET /api/v1/transactions`/`GET /api/v1/transactions/summary` read that needs it), computed directly from the series' rule rather than walking forward from the last occurrence, so it's correct arbitrarily far into the future or past. "Delete from here forward" on an occurrence sets the series' `endDate`, after which no later occurrence is ever materialized.
- [x] Every expense has a payment method: debit/pix (debits the account balance immediately) or credit (goes into the card's bill, doesn't affect the balance until the bill is paid)
- [x] The account balance is the sum of income minus debit/pix expenses minus credit card bills that have come due, minus what was put into envelopes, plus what was taken out of them (the bill materializes into a real, read-only, non-card `Transaction` once its due date passes — or earlier, if paid ahead of time — and is counted here from that point on; a still-open bill with no passed due date and no early payment doesn't affect the balance yet)
- [x] "Spent this month" (shown on the Spending Card) uses that same materialized-bill mechanism — a bill counts once due/paid, not before
- [x] The daily limit is the remaining monthly budget divided by the days left in the month being viewed (today included; every day, for a future month), where the budget is income times `(1 − savingsRate / 100)` — `savingsRate` is an optional per-user preference (`PATCH /api/v1/me`, default `0`%), so this is `income` unless the user has set one. Money put into envelopes doesn't lower it (the savings rate already sets that money aside). Money taken out raises it, but only what exceeds the month's deposits. A month that's over has no daily limit

### Categories

- [x] A custom category belongs only to the user who created it — other users can't see it (every `Category` row is scoped by `userId`)
- [x] A custom category can be edited (relabel/re-icon) and deleted after creation. One seeded category per kind (the "Other" fallback, `isFallback: true`) can be edited but never deleted — deleting any other category reassigns its transactions (and any `RecurringSeries` using it) to that kind's fallback, so it must always exist. A backend-managed category (`isSystem`, e.g. the "Credit Card Bill" category materialized bill transactions are filed under) can't be edited or deleted by the user at all.

### Credit cards

- [x] A purchase on a card must not exceed the available credit limit (checked against `getAvailableCredit` — the same figure exposed as `available` on the card summary; a purchase whose total amount, including all future installments, would exceed it is rejected with `422`)
- [x] A user can have multiple credit cards
- [x] A user can only see/edit their own cards, transactions, and categories (per-user isolation — every query is scoped by `userId`)
- [x] Paying the current bill and paying future bills early are the same underlying action — settling a bill. Implemented as `POST /api/v1/credit-cards/:id/bills/:month/pay`, one bill per call (an optional `amount` overrides the computed default). Only future bills can be paid ahead of their due date; the current bill can always be paid. The front-end's "pay" and "antecipar" dialogs are two entry points into this same endpoint — "antecipar" calls it once per selected future bill rather than in one batched request.

### Shared expenses

**Sharing**

- [x] Only accepted friends can be added to an expense, and only while both people use the same currency (amounts are never converted, so R$50 would show as $50)
- [x] One-time and installment expenses can be shared. Recurring expenses can't yet
- [x] Each friend has their own share, settled independently. A share must be greater than zero, and the shares of an expense can't add up to more than its total. A single share may cover the whole expense
- [x] "Split equally" divides the total by the friends plus the owner, and the owner absorbs the leftover cents
- [x] On an installment expense, each installment carries its own share. Because of rounding, the shares of one installment may exceed it by up to one cent per friend
- [x] A share needs no acceptance and doesn't affect the friend's balance until it is paid
- [x] A share counts as due, in the lists, totals and menu count, from the month of its expense. Later ones are only listed as upcoming
- [x] The friend sees the description, date, total and their own share, plus who shared it. They never see the owner's category or card, or the other friends in the split

**Paying**

- [x] A share is paid in full or not at all
- [x] When the friend marks a share as paid, they choose the date and one of their own expense categories. Their debit/pix expense and the owner's income are created together, immediately, with no confirmation by the owner
- [x] When the owner marks a share as received, only the owner's income is created. The friend is offered to add the matching expense, and nothing is written to their account unless they accept
- [x] The payment date can't be in the future
- [x] A payment is registered at most once, even if both people act at the same time. If the owner changed the amount in the meantime, the friend's payment is rejected and they see the new amount
- [x] A repayment counts as ordinary income everywhere, including the budget and daily limit, so the savings rate applies to it. The original expense still counts in full as spent
- [x] The income and expense created by a payment are read-only. The way to change them is to undo the payment
- [x] The owner can undo any payment. The friend can undo only a payment they marked themselves; if the owner marked it, the friend can still take back the expense they added. Undoing a payment removes the income and the friend's expense and reopens the share, or removes the share if its expense no longer exists. It isn't possible while the two people use different currencies

**Changing**

- [x] A paid share is locked until its payment is undone. An expense can't be edited to an amount below the sum of its shares (declined ones don't count)
- [x] Editing the description, date or amount of an expense updates what friends see on its unpaid shares
- [x] Declining a share leaves the owner's expense untouched. The owner sees the share as declined, and can resend it with a new amount or drop it
- [x] On installments, editing, resending, dropping or declining a share applies to that installment and the later unpaid ones. Paying is always one installment at a time
- [x] Deleting an expense removes its unpaid shares. Paid shares and the transactions they created stay, because the money did change hands

**Friendship, currency and account**

- [x] Removing a friend keeps the shares between them, after a warning. Open ones can still be paid, declined or dropped, but no share can be created, changed or resent until they are friends again
- [x] A user can't change currency while they have unpaid shares on either side, upcoming ones included. Declined shares don't count
- [x] Deleting an account removes every share it is part of. The transactions the other person already has stay, and become ordinary editable ones
- [x] Paying and undoing are the only actions where one user changes another user's data, and only the transactions created by that share. This is one of the two exceptions to per-user isolation (the other is the name, goal and membership of shared envelopes). A share that doesn't involve the user returns 404, like any other resource

### Savings (Mattress / Colchão)

**The month**

- [x] Money put into an envelope lowers the balance of the month of its date, but doesn't count as spent. Money taken out raises it, but doesn't count as income
- [x] Both show up in the month's transactions, where they are read-only. They can only be changed on the savings page
- [x] The starting amount of an envelope and the corrections of its value don't touch any month
- [x] The savings rate in the profile has nothing to do with envelopes. It only affects the daily limit

**Envelopes**

- [x] An envelope's total, always before taxes, is what was put in (the starting amount included), minus what was taken out and its taxes, plus what it yielded
- [x] An entry can't be dated in the future
- [x] An envelope can never have held less than zero, on any date. Taking out more than there was that day is refused, and so is editing or deleting an entry if a later withdrawal depended on it
- [x] Taking everything out is the exception: the user types what they actually received, the envelope ends at zero, and the difference is recorded as yield
- [x] A correction can be deleted but not edited, since it is the difference to a value typed on that day
- [x] No deposit can be added before a date when everything was taken out: it would vanish with the rest
- [x] A goal is optional, and its date only makes sense with an amount. Its progress is after taxes, so 100% means the money can really be used. While the date is ahead, the app says how much to save per month to get there
- [x] Only an empty envelope can be archived. It keeps its history, and can't change until it is reopened
- [x] Deleting an envelope also removes its entries from the months, after a warning

**Yield and taxes**

- [x] An envelope can yield a percentage of the CDI, compounded on business days, from the day of each deposit until the day before it is taken out. It's an estimate: "update value" is how the user makes it match the bank
- [x] Changing the percentage applies from that day on. What was already yielded stays, except on the day the envelope was created, when it's a correction
- [x] The CDI comes from the Central Bank. While a day isn't published, the last known rate is used. If older rates are missing, amounts are shown with a warning and can't be recorded
- [x] Only accounts in BRL can follow the CDI, and the currency can't change while an open envelope does
- [x] The yield shows in the history as one line per month, and isn't part of any month's income
- [x] Taxes only take from the yield, and depend on the age of each deposit. The oldest money leaves first
- [x] CDB and RDB (the banks' own savings boxes too): IOF in the first 30 days (Decreto 6.306/2007), then income tax on the rest, from 22.5% (up to 180 days) to 15% (over 720 days)
- [x] LCI and LCA: exempt if deposited until 2026, 5% from 2027 on (Lei 15.588/2026)
- [x] The amount of a withdrawal is what the user received, which is what reaches the month. The estimated tax leaves the envelope on top of it
- [x] The date from which the bank allows a withdrawal is a reminder. An earlier withdrawal gets a warning, but isn't blocked

**Shared envelopes**

- [x] Each person keeps their own part, with its own history, rate and taxes, and only they can change it. The total saved and the months only count the user's own part. The goal's progress counts everyone's
- [x] Only accepted friends with the same currency can be invited, and nobody is in until they accept. At most 10 people, invitations included
- [x] Members see each other's name, picture, total, and deposits and withdrawals since each one joined. What someone had before joining shows as a single starting amount. They never see each other's rate, taxes, corrections or release date
- [x] Whoever shared the envelope manages it: only they can change its name and goal, invite, cancel invitations and remove people. If they leave, whoever joined first takes over, and the invitations they sent are cancelled
- [x] Whoever leaves or is removed keeps their part as a personal envelope, without the goal. The others see that they left
- [x] With one person left and nobody invited, the envelope becomes personal again and keeps the goal
- [x] A shared envelope can't be archived. Deleting it only deletes the user's own part, and the others go on
- [x] Removing a friend doesn't end the envelopes shared with them, after a warning. Unanswered invitations between the two are cancelled
- [x] A user can't change currency while sharing an envelope
- [x] Deleting an account leaves every shared envelope and cancels its invitations

### Dashboard

**What counts**

- [x] Only the user's own part of a shared expense counts as spent, whether or not the friends have paid yet. A declined share counts as the user's again. Repayments aren't income. The totals therefore differ from "Spent this month" on the monthly page, and the cards' explanations say so
- [x] "Already spoken for" is the exception: it uses full amounts, since the whole expense leaves the user's account or card whatever the friends do
- [x] A card purchase counts on the day it was made, in its own category, and the bill's own transaction is left out. Again "Already spoken for" is the exception: it uses the month the bill is due
- [x] "Usual" and "typical" mean the median of up to 6 past months, and need about 3 months of history. Until then, whatever depends on them is left out. Months without anything don't count: the app wasn't being used

**Each part**

- [x] Already spoken for: always shown. The comparison is with a "typical income", because future income isn't known. It only counts what was already bought or repeats, never a guess at future purchases. A bill that was paid counts in the month it was paid
- [x] Emergency envelope: only shown to users who have one. At most one per user, and it otherwise works like any other envelope. If it's shared, only the user's own part counts, without the goal, which is everyone's. Without enough history, it shows the amount and not the months
- [x] Marking the emergency envelope: a new one is created from the savings page, with the name filled in and, when there's enough history, 6 months of typical spending suggested as the goal. An existing one is marked, and unmarked, on its own page. Marking a second one asks for confirmation and takes the mark off the first. In a shared envelope, each person's mark is their own. Archiving or deleting the envelope takes the mark off
- [x] Off your usual: compares with the same day of past months, in both directions. It's hidden in the first week of the month, and ignores small differences: under 20% of the usual, or 2% of a typical month. At most three categories, the furthest ones
- [x] Recurring expenses: the yearly cost of each one, most expensive first, with a small total. When the month's yield covers at least one of them, the yield's own card says which, at most two
- [x] Best card today: with two or more cards, always shown. With a single card to choose from, only when its bill closes within 5 days. Cards with less than 5% of their limit left are skipped
- [x] Small purchases: what counts as small is worked out from the user's own purchases and rounded, never set by hand. Only shown when the total is higher than usual by this day of the month, and not in the first week

---

## Non-Functional Requirements

- [x] The user's password needs to be encrypted (hash — bcrypt/argon2) (argon2, via `@node-rs/argon2`)
- [x] The application's data needs to be persisted in a PostgreSQL database, via Prisma
- [x] The API must be built with Fastify
- [x] The user must be identified by a JWT (access/refresh token pair, refresh tokens rotated and revocable)
- [x] Transaction and bill lists are paginated (`GET /api/v1/credit-cards/:id/bills` — max page size 60, 5 years of monthly cycles; `GET /api/v1/transactions` also accepts `page`/`pageSize`, plus `search` — a case-insensitive substring match against the description — and `category` — an exact category id — both scoped to the already-selected month, not all-time history; see `backend/src/modules/transactions/schemas.ts`)
- [x] Monetary amounts must be stored in a way that avoids floating-point errors (Prisma's `Decimal`, or integer cents) (`Decimal` throughout)
- [x] The API needs to allow CORS for the Next.js front-end to consume the routes
- [x] Authenticated routes must validate the JWT before running the handler (Fastify hook/middleware) (`app.authenticate`, applied via `onRequest` on every protected route)
