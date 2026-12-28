import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../../../src/app.ts";
import { createTestFriendship, createTestUser } from "../../setup/factories.ts";
import { resetDatabase } from "../../setup/test-db.ts";

async function authHeader(userId: string) {
  return { authorization: `Bearer ${app.jwt.sign({ sub: userId })}` };
}

describe("friendships routes", () => {
  beforeAll(async () => {
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase();
  });

  it("says whether both people use the same currency, without saying which", async () => {
    const user = await createTestUser({ currency: "BRL" });
    const same = await createTestUser({ currency: "BRL" });
    const other = await createTestUser({ currency: "USD" });
    await createTestFriendship(user.id, same.id, { status: "ACCEPTED" });
    await createTestFriendship(other.id, user.id, { status: "ACCEPTED" });

    const response = await app.inject({
      method: "GET",
      url: "/api/v1/friendships",
      headers: await authHeader(user.id),
    });

    const byUser = new Map(
      response
        .json()
        .map((f: { user: { id: string }; sameCurrency: boolean }) => [
          f.user.id,
          f,
        ]),
    );
    expect(byUser.get(same.id)).toMatchObject({ sameCurrency: true });
    expect(byUser.get(other.id)).toMatchObject({ sameCurrency: false });
    expect(response.body).not.toContain("USD");
  });

  // ---- POST /friendships ----

  describe("POST /friendships", () => {
    it("sends a friend request", async () => {
      const userA = await createTestUser({ name: "Alice" });
      const userB = await createTestUser({ name: "Bob" });

      const response = await app.inject({
        method: "POST",
        url: "/api/v1/friendships",
        headers: await authHeader(userA.id),
        payload: { email: userB.email },
      });

      expect(response.statusCode).toBe(201);
      const body = response.json();
      expect(body).toMatchObject({
        status: "pending",
        direction: "sent",
        user: { id: userB.id, name: "Bob", email: userB.email },
      });
      expect(body.id).toBeDefined();
      expect(body.createdAt).toBeDefined();
    });

    it("finds the account whatever the case the email is typed in", async () => {
      const user = await createTestUser();
      const friend = await createTestUser({ email: "bob@example.test" });

      const response = await app.inject({
        method: "POST",
        url: "/api/v1/friendships",
        headers: await authHeader(user.id),
        payload: { email: "Bob@Example.TEST" },
      });

      expect(response.statusCode).toBe(201);
      expect(response.json().user.id).toBe(friend.id);
    });

    it("returns 404 for non-existent email", async () => {
      const user = await createTestUser();

      const response = await app.inject({
        method: "POST",
        url: "/api/v1/friendships",
        headers: await authHeader(user.id),
        payload: { email: "nobody@example.test" },
      });

      expect(response.statusCode).toBe(404);
    });

    it("returns 400 for self-request", async () => {
      const user = await createTestUser();

      const response = await app.inject({
        method: "POST",
        url: "/api/v1/friendships",
        headers: await authHeader(user.id),
        payload: { email: user.email },
      });

      expect(response.statusCode).toBe(400);
    });

    it("returns 409 already_sent for duplicate request", async () => {
      const userA = await createTestUser();
      const userB = await createTestUser();
      await createTestFriendship(userA.id, userB.id);

      const response = await app.inject({
        method: "POST",
        url: "/api/v1/friendships",
        headers: await authHeader(userA.id),
        payload: { email: userB.email },
      });

      expect(response.statusCode).toBe(409);
      expect(response.json().code).toBe("already_sent");
    });

    it("returns 409 pending_incoming when the other user already sent a request", async () => {
      const userA = await createTestUser();
      const userB = await createTestUser();
      await createTestFriendship(userB.id, userA.id);

      const response = await app.inject({
        method: "POST",
        url: "/api/v1/friendships",
        headers: await authHeader(userA.id),
        payload: { email: userB.email },
      });

      expect(response.statusCode).toBe(409);
      expect(response.json().code).toBe("pending_incoming");
    });

    it("returns 409 already_friends when already accepted", async () => {
      const userA = await createTestUser();
      const userB = await createTestUser();
      await createTestFriendship(userA.id, userB.id, { status: "ACCEPTED" });

      const response = await app.inject({
        method: "POST",
        url: "/api/v1/friendships",
        headers: await authHeader(userA.id),
        payload: { email: userB.email },
      });

      expect(response.statusCode).toBe(409);
      expect(response.json().code).toBe("already_friends");
    });

    it("returns 401 without auth", async () => {
      const response = await app.inject({
        method: "POST",
        url: "/api/v1/friendships",
        payload: { email: "someone@example.test" },
      });

      expect(response.statusCode).toBe(401);
    });
  });

  // ---- GET /friendships ----

  describe("GET /friendships", () => {
    it("returns friendships in both directions", async () => {
      const userA = await createTestUser({ name: "Alice" });
      const userB = await createTestUser({ name: "Bob" });
      const userC = await createTestUser({ name: "Carol" });
      await createTestFriendship(userA.id, userB.id, { status: "ACCEPTED" });
      await createTestFriendship(userC.id, userA.id);

      const response = await app.inject({
        method: "GET",
        url: "/api/v1/friendships",
        headers: await authHeader(userA.id),
      });

      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body).toHaveLength(2);

      const sent = body.find(
        (f: { direction: string }) => f.direction === "sent",
      );
      const received = body.find(
        (f: { direction: string }) => f.direction === "received",
      );

      expect(sent).toMatchObject({
        status: "accepted",
        direction: "sent",
        user: { name: "Bob" },
      });
      expect(received).toMatchObject({
        status: "pending",
        direction: "received",
        user: { name: "Carol" },
      });
    });

    it("does not leak other users' friendships", async () => {
      const userA = await createTestUser();
      const userB = await createTestUser();
      const userC = await createTestUser();
      await createTestFriendship(userA.id, userB.id);

      const response = await app.inject({
        method: "GET",
        url: "/api/v1/friendships",
        headers: await authHeader(userC.id),
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toHaveLength(0);
    });
  });

  // ---- PATCH /friendships/:id/accept ----

  describe("PATCH /friendships/:id/accept", () => {
    it("accepts an incoming pending request", async () => {
      const userA = await createTestUser({ name: "Alice" });
      const userB = await createTestUser({ name: "Bob" });
      const friendship = await createTestFriendship(userA.id, userB.id);

      const response = await app.inject({
        method: "PATCH",
        url: `/api/v1/friendships/${friendship.id}/accept`,
        headers: await authHeader(userB.id),
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({
        status: "accepted",
        direction: "received",
        user: { name: "Alice" },
      });
    });

    it("returns 404 when the requester tries to accept their own request", async () => {
      const userA = await createTestUser();
      const userB = await createTestUser();
      const friendship = await createTestFriendship(userA.id, userB.id);

      const response = await app.inject({
        method: "PATCH",
        url: `/api/v1/friendships/${friendship.id}/accept`,
        headers: await authHeader(userA.id),
      });

      expect(response.statusCode).toBe(404);
    });

    it("returns 404 for an already accepted friendship", async () => {
      const userA = await createTestUser();
      const userB = await createTestUser();
      const friendship = await createTestFriendship(userA.id, userB.id, {
        status: "ACCEPTED",
      });

      const response = await app.inject({
        method: "PATCH",
        url: `/api/v1/friendships/${friendship.id}/accept`,
        headers: await authHeader(userB.id),
      });

      expect(response.statusCode).toBe(404);
    });

    it("returns 404 for another user's request", async () => {
      const userA = await createTestUser();
      const userB = await createTestUser();
      const userC = await createTestUser();
      const friendship = await createTestFriendship(userA.id, userB.id);

      const response = await app.inject({
        method: "PATCH",
        url: `/api/v1/friendships/${friendship.id}/accept`,
        headers: await authHeader(userC.id),
      });

      expect(response.statusCode).toBe(404);
    });
  });

  // ---- DELETE /friendships/:id ----

  describe("DELETE /friendships/:id", () => {
    it("declines an incoming request (addressee deletes)", async () => {
      const userA = await createTestUser();
      const userB = await createTestUser();
      const friendship = await createTestFriendship(userA.id, userB.id);

      const response = await app.inject({
        method: "DELETE",
        url: `/api/v1/friendships/${friendship.id}`,
        headers: await authHeader(userB.id),
      });

      expect(response.statusCode).toBe(204);
    });

    it("cancels a sent request (requester deletes)", async () => {
      const userA = await createTestUser();
      const userB = await createTestUser();
      const friendship = await createTestFriendship(userA.id, userB.id);

      const response = await app.inject({
        method: "DELETE",
        url: `/api/v1/friendships/${friendship.id}`,
        headers: await authHeader(userA.id),
      });

      expect(response.statusCode).toBe(204);
    });

    it("removes an accepted friend", async () => {
      const userA = await createTestUser();
      const userB = await createTestUser();
      const friendship = await createTestFriendship(userA.id, userB.id, {
        status: "ACCEPTED",
      });

      const response = await app.inject({
        method: "DELETE",
        url: `/api/v1/friendships/${friendship.id}`,
        headers: await authHeader(userA.id),
      });

      expect(response.statusCode).toBe(204);
    });

    it("returns 404 for another user's friendship", async () => {
      const userA = await createTestUser();
      const userB = await createTestUser();
      const userC = await createTestUser();
      const friendship = await createTestFriendship(userA.id, userB.id);

      const response = await app.inject({
        method: "DELETE",
        url: `/api/v1/friendships/${friendship.id}`,
        headers: await authHeader(userC.id),
      });

      expect(response.statusCode).toBe(404);
    });
  });

  // ---- GET /me: pendingFriendRequests count ----

  describe("GET /me pendingFriendRequests", () => {
    it("returns the correct count of incoming pending requests", async () => {
      const userA = await createTestUser();
      const userB = await createTestUser();
      const userC = await createTestUser();
      const userD = await createTestUser();
      await createTestFriendship(userB.id, userA.id);
      await createTestFriendship(userC.id, userA.id);
      // A's own sent request should not count
      await createTestFriendship(userA.id, userD.id);

      const response = await app.inject({
        method: "GET",
        url: "/api/v1/me",
        headers: await authHeader(userA.id),
      });

      expect(response.statusCode).toBe(200);
      expect(response.json().pendingFriendRequests).toBe(2);
    });

    it("does not count accepted friendships", async () => {
      const userA = await createTestUser();
      const userB = await createTestUser();
      await createTestFriendship(userB.id, userA.id, { status: "ACCEPTED" });

      const response = await app.inject({
        method: "GET",
        url: "/api/v1/me",
        headers: await authHeader(userA.id),
      });

      expect(response.statusCode).toBe(200);
      expect(response.json().pendingFriendRequests).toBe(0);
    });
  });
});
