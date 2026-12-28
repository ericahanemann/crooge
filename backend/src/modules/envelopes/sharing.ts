import type {
  Envelope,
  Prisma,
  SharedEnvelope,
} from "../../generated/prisma/client.ts";
import { MAX_ENVELOPE_PEOPLE } from "../../http/schemas/common.ts";
import { assertCanShareWith } from "../shared-expenses/shares.ts";
import { todayInBrazil } from "./calendar.ts";
import { newPartData } from "./create.ts";
import { lockEnvelope } from "./entries.ts";
import {
  envelopeArchived,
  inviteNotFound,
  memberNotFound,
  notManager,
  tooManyPeople,
} from "./envelope-error.ts";
import type { NewPart } from "./schemas.ts";

/**
 * Who shares an envelope with whom, and its name and goal.
 *
 * This is the second exception to per-user isolation (see the root
 * `AGENTS.md`): renaming a shared envelope, removing someone from it, and
 * being the last one left all write to other members' `Envelope` rows. Only
 * ever to their name, goal and membership, and to the name on the month's
 * rows. Never to an amount, an entry or a rate.
 *
 * Everything runs in a database transaction and locks the `SharedEnvelope`
 * before any of its members' envelopes. Always in that order, so that two
 * people acting at once wait for each other instead of deadlocking.
 */

type Tx = Prisma.TransactionClient;

type Goal = Pick<
  Prisma.SharedEnvelopeUncheckedCreateInput,
  "goalAmount" | "goalDate"
>;

async function lockShared(tx: Tx, id: string): Promise<SharedEnvelope | null> {
  await tx.$queryRaw`SELECT id FROM shared_envelopes WHERE id = ${id} FOR UPDATE`;
  return tx.sharedEnvelope.findUnique({ where: { id } });
}

/** One of the user's envelopes, locked, along with what it's shared through. */
export async function lockWithSharing(
  tx: Tx,
  userId: string,
  id: string,
): Promise<{ envelope: Envelope; shared: SharedEnvelope | null }> {
  const before = await tx.envelope.findFirst({
    where: { id, userId },
    select: { sharedEnvelopeId: true },
  });
  if (before?.sharedEnvelopeId) await lockShared(tx, before.sharedEnvelopeId);

  const envelope = await lockEnvelope(tx, userId, id);
  // Read again now that nobody else can change it: they may have just been
  // removed.
  const shared = envelope.sharedEnvelopeId
    ? await lockShared(tx, envelope.sharedEnvelopeId)
    : null;
  return { envelope, shared };
}

export function assertManages(shared: SharedEnvelope, userId: string): void {
  if (shared.managerId !== userId) throw notManager();
}

/**
 * Invites friends into one of the user's envelopes, which is what makes it
 * shared. Someone who's already in or invited is left as they are.
 */
export async function inviteFriends(
  tx: Tx,
  userId: string,
  id: string,
  friendIds: string[],
): Promise<void> {
  const { envelope, shared } = await lockWithSharing(tx, userId, id);
  if (envelope.archivedAt) throw envelopeArchived();
  if (shared) assertManages(shared, userId);
  await assertCanShareWith(tx, userId, friendIds);

  const { id: sharedEnvelopeId } = shared ?? (await startSharing(tx, envelope));
  const members = await tx.envelope.findMany({
    where: { sharedEnvelopeId },
    select: { userId: true },
  });
  const isMember = new Set(members.map((member) => member.userId));
  await tx.envelopeInvite.createMany({
    data: friendIds
      .filter((friendId) => !isMember.has(friendId))
      .map((friendId) => ({
        sharedEnvelopeId,
        userId: friendId,
        invitedById: userId,
      })),
    skipDuplicates: true,
  });

  const invited = await tx.envelopeInvite.count({
    where: { sharedEnvelopeId },
  });
  if (members.length + invited > MAX_ENVELOPE_PEOPLE) throw tooManyPeople();
}

/** The name and goal move up to what's shared, and the envelope becomes the first part of it. */
async function startSharing(
  tx: Tx,
  { id, userId, name, goalAmount, goalDate }: Envelope,
): Promise<SharedEnvelope> {
  const shared = await tx.sharedEnvelope.create({
    data: { name, goalAmount, goalDate, managerId: userId },
  });
  await tx.envelope.update({
    where: { id },
    data: {
      sharedEnvelopeId: shared.id,
      joinedAt: shared.createdAt,
      goalAmount: null,
      goalDate: null,
    },
  });
  return shared;
}

/** The invited person joins with a part of their own. Returns its id. */
export async function acceptInvite(
  tx: Tx,
  userId: string,
  inviteId: string,
  part: NewPart,
): Promise<string> {
  const { shared, invite } = await lockInvite(tx, inviteId);
  if (invite.userId !== userId) throw inviteNotFound();
  // Either may have changed since the invitation.
  await assertCanShareWith(tx, userId, [invite.invitedById]);

  const { id } = await tx.envelope.create({
    data: {
      ...(await newPartData(tx, userId, part)),
      name: shared.name,
      sharedEnvelopeId: shared.id,
      joinedAt: new Date(),
    },
  });
  await tx.envelopeInvite.delete({ where: { id: inviteId } });
  return id;
}

/** Declined by whoever was invited, or cancelled by the manager. */
export async function dropInvite(
  tx: Tx,
  userId: string,
  inviteId: string,
): Promise<void> {
  const { shared, invite } = await lockInvite(tx, inviteId);
  if (invite.userId !== userId && shared.managerId !== userId) {
    throw inviteNotFound();
  }
  await tx.envelopeInvite.delete({ where: { id: inviteId } });
  await endIfAlone(tx, shared);
}

async function lockInvite(tx: Tx, id: string) {
  const found = await tx.envelopeInvite.findUnique({ where: { id } });
  const shared = found && (await lockShared(tx, found.sharedEnvelopeId));
  // Read again: it may have been answered while waiting for the lock.
  const invite =
    shared && (await tx.envelopeInvite.findUnique({ where: { id } }));
  if (!invite) throw inviteNotFound();
  return { shared, invite };
}

/** When two people stop being friends: neither can join the other any more. What they already share isn't touched. */
export async function dropInvitesBetween(
  tx: Tx,
  userId: string,
  otherId: string,
): Promise<void> {
  await dropInvites(tx, {
    OR: [
      { userId, invitedById: otherId },
      { userId: otherId, invitedById: userId },
    ],
  });
}

async function dropInvites(
  tx: Tx,
  where: Prisma.EnvelopeInviteWhereInput,
): Promise<void> {
  const invites = await tx.envelopeInvite.findMany({
    where,
    select: { id: true, sharedEnvelopeId: true },
    orderBy: { sharedEnvelopeId: "asc" },
  });
  for (const { id, sharedEnvelopeId } of invites) {
    const shared = await lockShared(tx, sharedEnvelopeId);
    // Answered in the meantime.
    await tx.envelopeInvite.deleteMany({ where: { id } });
    if (shared) await endIfAlone(tx, shared);
  }
}

/** The user leaves (`memberId` is their own), or removes someone from an envelope they manage. */
export async function removeMember(
  tx: Tx,
  userId: string,
  id: string,
  memberId: string,
): Promise<void> {
  const { shared } = await lockWithSharing(tx, userId, id);
  if (!shared) throw memberNotFound();
  if (memberId !== userId) assertManages(shared, userId);
  const part = await tx.envelope.findFirst({
    where: { sharedEnvelopeId: shared.id, userId: memberId },
  });
  if (!part) throw memberNotFound();
  await detach(tx, shared, part);
}

/** Someone's part becomes a personal envelope again, with everything in it. */
export async function detach(
  tx: Tx,
  shared: SharedEnvelope,
  part: Envelope,
): Promise<void> {
  await tx.envelope.update({
    where: { id: part.id },
    data: { sharedEnvelopeId: null, joinedAt: null },
  });
  await tx.envelopeDeparture.create({
    data: {
      sharedEnvelopeId: shared.id,
      userId: part.userId,
      date: new Date(todayInBrazil()),
    },
  });
  // Nobody is left to vouch for the people they invited.
  await tx.envelopeInvite.deleteMany({
    where: { sharedEnvelopeId: shared.id, invitedById: part.userId },
  });

  const next = await tx.envelope.findFirst({
    where: { sharedEnvelopeId: shared.id },
    orderBy: [{ joinedAt: "asc" }, { id: "asc" }],
  });
  if (next && shared.managerId === part.userId) {
    await tx.sharedEnvelope.update({
      where: { id: shared.id },
      data: { managerId: next.userId },
    });
  }
  await endIfAlone(tx, shared);
}

/** With a single person left and nobody on the way, there's nothing shared any more: their part takes the goal back and becomes personal. */
async function endIfAlone(tx: Tx, { id }: SharedEnvelope): Promise<void> {
  const [members, invited] = [
    await tx.envelope.findMany({
      where: { sharedEnvelopeId: id },
      select: { id: true },
    }),
    await tx.envelopeInvite.count({ where: { sharedEnvelopeId: id } }),
  ];
  const [last] = members;
  if (members.length > 1 || (last && invited > 0)) return;

  if (last) {
    const { goalAmount, goalDate } = await tx.sharedEnvelope.findUniqueOrThrow({
      where: { id },
    });
    await tx.envelope.update({
      where: { id: last.id },
      data: { sharedEnvelopeId: null, joinedAt: null, goalAmount, goalDate },
    });
  }
  await tx.sharedEnvelope.delete({ where: { id } });
}

/** Changes the name or goal for everyone. */
export async function updateShared(
  tx: Tx,
  shared: SharedEnvelope,
  { name, goal }: { name?: string; goal?: Goal },
): Promise<void> {
  await tx.sharedEnvelope.update({
    where: { id: shared.id },
    data: { name, ...goal },
  });
  if (name === undefined || name === shared.name) return;
  await tx.envelope.updateMany({
    where: { sharedEnvelopeId: shared.id },
    data: { name },
  });
  await tx.transaction.updateMany({
    where: { envelopeEntry: { envelope: { sharedEnvelopeId: shared.id } } },
    data: { description: name },
  });
}

/** Before an account is deleted: leaves every shared envelope, and every invitation with it. */
export async function leaveEverything(tx: Tx, userId: string): Promise<void> {
  const parts = await tx.envelope.findMany({
    where: { userId, sharedEnvelopeId: { not: null } },
    select: { id: true },
    orderBy: { sharedEnvelopeId: "asc" },
  });
  for (const { id } of parts) {
    const { envelope, shared } = await lockWithSharing(tx, userId, id);
    if (shared) await detach(tx, shared, envelope);
  }
  await dropInvites(tx, { OR: [{ userId }, { invitedById: userId }] });
}
