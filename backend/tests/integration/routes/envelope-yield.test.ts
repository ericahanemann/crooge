import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { app } from "../../../src/app.ts";
import { Sentry } from "../../../src/lib/sentry.ts";
import { forgetCdiAttempts } from "../../../src/modules/envelopes/cdi-rates.ts";
import {
  CdiUnavailableError,
  fetchCdiRates,
} from "../../../src/modules/envelopes/cdi-source.ts";
import {
  createTestCdiRates,
  createTestEnvelope,
  createTestUser,
} from "../../setup/factories.ts";
import { prisma, resetDatabase } from "../../setup/test-db.ts";

// The one thing here that isn't ours: the Central Bank's API.
vi.mock("../../../src/modules/envelopes/cdi-source.ts", async (original) => ({
  ...(await original<
    typeof import("../../../src/modules/envelopes/cdi-source.ts")
  >()),
  fetchCdiRates: vi.fn(),
}));

// What gets reported, without a Sentry project.
vi.mock("../../../src/lib/sentry.ts", () => ({
  Sentry: { captureException: vi.fn(), flush: vi.fn() },
}));

function as(userId: string) {
  const headers = { authorization: `Bearer ${app.jwt.sign({ sub: userId })}` };
  return (
    method: "GET" | "POST" | "PATCH" | "DELETE",
    path: string,
    payload?: Record<string, unknown>,
  ) => app.inject({ method, url: `/api/v1${path}`, headers, payload });
}

type Request = ReturnType<typeof as>;

const CDB = { cdiPercent: 100, investment: "cdb" };

async function newEnvelope(
  request: Request,
  body: Record<string, unknown> = {},
): Promise<string> {
  const response = await request("POST", "/envelopes", {
    name: "Trip",
    starting: { amount: 10_000, date: "2026-03-02" },
    yield: CDB,
    ...body,
  });
  expect(response.statusCode).toBe(201);
  return response.json().id;
}

const detail = async (request: Request, id: string) =>
  (await request("GET", `/envelopes/${id}`)).json();

const goTo = (date: string) => vi.setSystemTime(new Date(`${date}T15:00:00Z`));

describe("envelopes that follow the CDI", () => {
  beforeAll(async () => {
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase();
    forgetCdiAttempts();
    vi.mocked(fetchCdiRates).mockReset().mockResolvedValue([]);
    vi.useFakeTimers({ toFake: ["Date"] });
    // A Monday. 0.05% a day is 13.43% a year.
    goTo("2026-03-09");
    await createTestCdiRates("2026-01-02", "2026-03-09");
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("yield on business days, and show what would be left after taxes", async () => {
    const request = as((await createTestUser()).id);
    const id = await newEnvelope(request, { availableFrom: "2027-03-01" });

    const envelope = await detail(request, id);

    // Five business days of 0.05%.
    expect(envelope).toMatchObject({
      total: 10_025.03,
      deposited: 10_000,
      yielded: 25.03,
      yield: { ...CDB, annualPercent: 13.42 },
      availableFrom: "2027-03-01",
    });
    // Day 7: 76% of IOF, then 22.5% of the rest.
    expect(envelope.available).toBeCloseTo(10_000 + 25.03 * 0.24 * 0.775, 1);
    expect(envelope.entries.items).toMatchObject([
      { id: "yield-2026-03", kind: "yield", amount: 25.03 },
      { kind: "starting", amount: 10_000 },
    ]);
    const list = (await request("GET", "/envelopes")).json();
    expect(list).toMatchObject({
      total: 10_025.03,
      available: envelope.available,
    });
  });

  it("take the tax on top of what was received, which is what reaches the month", async () => {
    const request = as((await createTestUser()).id);
    const id = await newEnvelope(request);
    const before = await detail(request, id);

    const response = await request("POST", `/envelopes/${id}/entries`, {
      kind: "withdrawal",
      amount: 5000,
      date: "2026-03-09",
    });

    expect(response.statusCode).toBe(204);
    const after = await detail(request, id);
    expect(after.withdrawn).toBe(5000);
    expect(after.taxed).toBeGreaterThan(0);
    expect(after.total).toBeCloseTo(before.total - 5000 - after.taxed, 1);
    expect(after.available).toBeCloseTo(before.available - 5000, 2);
    const { withdrawn } = (
      await request("GET", "/transactions/summary?month=2026-03")
    ).json();
    expect(withdrawn).toBe(5000);
  });

  it("can't give out the part that is tax", async () => {
    const request = as((await createTestUser()).id);
    const id = await newEnvelope(request);
    const { available, total } = await detail(request, id);
    const take = (amount: number) =>
      request("POST", `/envelopes/${id}/entries`, {
        kind: "withdrawal",
        amount,
        date: "2026-03-09",
      });

    expect((await take(total)).json().code).toBe("insufficient_funds");
    expect((await take(available)).statusCode).toBe(204);
    expect((await detail(request, id)).total).toBe(0);
  });

  it("are corrected to the value before taxes, and go on from there", async () => {
    const request = as((await createTestUser()).id);
    const id = await newEnvelope(request);

    await request("POST", `/envelopes/${id}/value`, {
      value: 10_030,
      date: "2026-03-09",
    });
    expect((await detail(request, id)).total).toBe(10_030);

    goTo("2026-03-10");
    expect((await detail(request, id)).total).toBeCloseTo(10_035.02, 1);
  });

  it("stay at zero after being emptied, and don't take older deposits any more", async () => {
    const request = as((await createTestUser()).id);
    const id = await newEnvelope(request);
    const move = (body: Record<string, unknown>) =>
      request("POST", `/envelopes/${id}/entries`, body);

    await move({
      kind: "withdrawal",
      amount: 10_001,
      date: "2026-03-09",
      everything: true,
    });
    goTo("2026-03-20");
    expect((await detail(request, id)).total).toBe(0);

    const older = await move({
      kind: "deposit",
      amount: 100,
      date: "2026-03-05",
    });
    expect(older.statusCode).toBe(409);
    expect(older.json().code).toBe("emptied_later");
    await move({ kind: "deposit", amount: 100, date: "2026-03-20" });
    expect((await detail(request, id)).total).toBe(100);
  });

  it("don't let the emptying move past a later deposit", async () => {
    const user = await createTestUser();
    const request = as(user.id);
    const id = await newEnvelope(request);
    const move = (body: Record<string, unknown>) =>
      request("POST", `/envelopes/${id}/entries`, body);
    await move({
      kind: "withdrawal",
      amount: 10_000,
      date: "2026-03-04",
      everything: true,
    });
    await move({ kind: "deposit", amount: 100, date: "2026-03-05" });
    const emptying = await prisma.envelopeEntry.findFirstOrThrow({
      where: { everything: true },
    });

    const response = await request(
      "PATCH",
      `/envelopes/${id}/entries/${emptying.id}`,
      { amount: 10_000, date: "2026-03-06" },
    );

    expect(response.json().code).toBe("emptied_later");
  });

  it("say how much there was at the end of each month", async () => {
    const user = await createTestUser();
    const request = as(user.id);
    // One that yields, one that doesn't, and one that came and went.
    await newEnvelope(request, {
      starting: { amount: 10_000, date: "2026-01-29" },
    });
    await createTestEnvelope(user.id, {
      entries: [
        { kind: "DEPOSIT", amount: 100, date: "2025-04-10" },
        { kind: "WITHDRAWAL", amount: -40, date: "2026-02-28" },
      ],
    });
    await createTestEnvelope(user.id, {
      archivedAt: new Date(),
      entries: [
        { kind: "DEPOSIT", amount: 7, date: "2025-12-31" },
        { kind: "WITHDRAWAL", amount: -7, date: "2026-01-01" },
      ],
    });
    await createTestEnvelope((await createTestUser()).id, {
      entries: [{ kind: "DEPOSIT", amount: 999, date: "2025-01-01" }],
    });

    const { months, total } = (await request("GET", "/envelopes")).json();

    expect(months).toHaveLength(12);
    expect(months[0]).toEqual({ month: "2025-04", total: 100 });
    expect(months.at(-4)).toEqual({ month: "2025-12", total: 107 });
    // Two business days of yield: the 29th and the 30th.
    expect(months.at(-3)).toEqual({ month: "2026-01", total: 10_110 });
    expect(months.at(-1)).toEqual({ month: "2026-03", total });
  });

  describe("changing the percentage", () => {
    it("only affects the days ahead", async () => {
      const user = await createTestUser();
      const request = as(user.id);
      const id = await newEnvelope(request);
      const total = async () => (await detail(request, id)).total;
      goTo("2026-03-10");
      const before = await total();

      await request("PATCH", `/envelopes/${id}`, {
        yield: { cdiPercent: 200, investment: "cdb" },
      });
      expect(await total()).toBe(before);

      goTo("2026-03-11");
      expect(await total()).toBeCloseTo(before * 1.001, 1);

      await request("PATCH", `/envelopes/${id}`, { yield: null });
      const stopped = await total();
      goTo("2026-03-20");
      const envelope = await detail(request, id);
      expect(envelope.total).toBe(stopped);
      expect(envelope).not.toHaveProperty("yield");
      // It was still earned in a CDB.
      expect(envelope.available).toBeLessThan(stopped);
    });

    it("fixes a typo from the start on the day it was created", async () => {
      const request = as((await createTestUser()).id);
      const id = await newEnvelope(request, {
        yield: { cdiPercent: 10, investment: "cdb" },
      });

      await request("PATCH", `/envelopes/${id}`, { yield: CDB });

      expect((await detail(request, id)).total).toBe(10_025.03);
    });

    it("starts today for an envelope that didn't yield", async () => {
      const user = await createTestUser();
      const { id } = await createTestEnvelope(user.id, {
        entries: [{ kind: "STARTING", amount: 10_000, date: "2026-01-05" }],
      });
      await prisma.envelope.update({
        where: { id },
        data: { createdAt: new Date("2026-01-05") },
      });
      const request = as(user.id);

      await request("PATCH", `/envelopes/${id}`, { yield: CDB });

      expect((await detail(request, id)).total).toBe(10_000);
      goTo("2026-03-10");
      expect((await detail(request, id)).total).toBe(10_005);
    });

    it("keeps everything else when only the reminder changes", async () => {
      const request = as((await createTestUser()).id);
      const id = await newEnvelope(request);
      await request("PATCH", `/envelopes/${id}`, {
        availableFrom: "2027-01-01",
      });
      expect(await detail(request, id)).toMatchObject({
        yield: CDB,
        availableFrom: "2027-01-01",
      });
      await request("PATCH", `/envelopes/${id}`, { availableFrom: null });
      expect(await detail(request, id)).not.toHaveProperty("availableFrom");
    });
  });

  describe("the rates", () => {
    it("are only asked for the days that are missing, and stored", async () => {
      goTo("2026-03-12");
      vi.mocked(fetchCdiRates).mockResolvedValue([
        { date: "2026-03-09", rate: 0.1 },
        { date: "2026-03-10", rate: 0.1 },
        { date: "2026-03-11", rate: 0.1 },
      ]);
      const request = as((await createTestUser()).id);

      const id = await newEnvelope(request);
      await detail(request, id);

      expect(fetchCdiRates).toHaveBeenCalledExactlyOnceWith(
        // The day after the last one stored, a Friday.
        "2026-03-07",
        "2026-03-11",
      );
      const last = await prisma.cdiRate.findFirst({
        orderBy: { date: "desc" },
      });
      expect(last?.date).toEqual(new Date("2026-03-11"));
      expect((await detail(request, id)).total).toBeCloseTo(
        10_000 * 1.0005 ** 5 * 1.001 ** 3,
        1,
      );
    });

    it("are guessed from the last one while the API is down, without asking on every page", async () => {
      goTo("2026-03-11");
      vi.mocked(fetchCdiRates).mockRejectedValue(new Error("down"));
      const request = as((await createTestUser()).id);

      const id = await newEnvelope(request);
      const { total } = await detail(request, id);

      expect(total).toBeCloseTo(10_000 * 1.0005 ** 7, 1);
      expect(fetchCdiRates).toHaveBeenCalledTimes(1);
      expect(await prisma.cdiRate.count({ where: { rate: 0.05 } })).toBe(
        await prisma.cdiRate.count(),
      );
    });

    it("wait hours after a block, and keep quiet while only a day is missing", async () => {
      const blocked = new CdiUnavailableError("answered 403", true);
      vi.mocked(fetchCdiRates).mockRejectedValue(blocked);
      vi.mocked(Sentry.captureException).mockClear();
      goTo("2026-03-10");
      const request = as((await createTestUser()).id);
      const id = await newEnvelope(request);
      const at = (time: string) => vi.setSystemTime(new Date(time));

      await detail(request, id);
      at("2026-03-10T16:00:00Z");
      await detail(request, id);
      expect(fetchCdiRates).toHaveBeenCalledTimes(1);
      at("2026-03-10T21:30:00Z");
      await detail(request, id);

      expect(fetchCdiRates).toHaveBeenCalledTimes(2);
      expect(Sentry.captureException).not.toHaveBeenCalled();
    });

    it("tell someone once the missing days pile up", async () => {
      vi.mocked(fetchCdiRates).mockRejectedValue(
        new CdiUnavailableError("answered 403", true),
      );
      vi.mocked(Sentry.captureException).mockClear();
      // Monday the 9th to Thursday the 12th.
      goTo("2026-03-13");
      const request = as((await createTestUser()).id);

      await detail(request, await newEnvelope(request));

      expect(Sentry.captureException).toHaveBeenCalledExactlyOnceWith(
        expect.any(CdiUnavailableError),
        expect.objectContaining({ tags: { cdiMissingDays: 4 } }),
      );
    });

    it("stop amounts from being recorded when they're missing altogether", async () => {
      const request = as((await createTestUser()).id);
      const id = await newEnvelope(request);
      await prisma.cdiRate.deleteMany();
      vi.mocked(fetchCdiRates).mockRejectedValue(new Error("down"));
      forgetCdiAttempts();

      const response = await request("POST", `/envelopes/${id}/value`, {
        value: 10_100,
        date: "2026-03-09",
      });

      expect(response.statusCode).toBe(503);
      expect(response.json().code).toBe("cdi_unavailable");
      const envelope = await detail(request, id);
      expect(envelope.total).toBe(10_000);
      expect(envelope.yield).toEqual(CDB);
    });

    it("aren't needed by anyone who doesn't follow the CDI", async () => {
      goTo("2026-03-20");
      const request = as((await createTestUser()).id);
      const id = await newEnvelope(request, { yield: undefined });
      await detail(request, id);
      expect(fetchCdiRates).not.toHaveBeenCalled();
    });
  });

  describe("other currencies", () => {
    it("can't follow the CDI", async () => {
      const user = await createTestUser({ currency: "USD" });
      const request = as(user.id);
      const { id } = await createTestEnvelope(user.id);

      for (const response of [
        await request("POST", "/envelopes", { name: "Trip", yield: CDB }),
        await request("PATCH", `/envelopes/${id}`, { yield: CDB }),
      ]) {
        expect(response.statusCode).toBe(409);
        expect(response.json().code).toBe("cdi_requires_brl");
      }
    });

    it("can't be switched to until no open envelope follows it", async () => {
      const request = as((await createTestUser()).id);
      const id = await newEnvelope(request, { starting: undefined });
      const toDollars = () => request("PATCH", "/me", { currency: "USD" });

      const refused = await toDollars();
      expect(refused.statusCode).toBe(409);
      expect(refused.json().code).toBe("cdi_envelopes");

      await request("PATCH", `/envelopes/${id}`, { archived: true });
      expect((await toDollars()).statusCode).toBe(200);
      const reopened = await request("PATCH", `/envelopes/${id}`, {
        archived: false,
      });
      expect(reopened.json().code).toBe("cdi_requires_brl");
    });
  });

  it.each([0, 501, -5])("don't accept %i%% of the CDI", async (cdiPercent) => {
    const request = as((await createTestUser()).id);
    const response = await request("POST", "/envelopes", {
      name: "Trip",
      yield: { cdiPercent, investment: "cdb" },
    });
    expect(response.statusCode).toBe(400);
  });
});
