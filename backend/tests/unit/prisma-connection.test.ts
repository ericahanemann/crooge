import net from "node:net";
import { afterAll, beforeAll, expect, it } from "vitest";
import "../../src/lib/prisma.ts";

const server = net.createServer((socket) => socket.end());

beforeAll(async () => {
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve()),
  );
});

afterAll(() => {
  server.close();
});

/** Connects to a host with a working IPv4 address and an unreachable IPv6 one, while the CPU is busy for 400ms. */
function connectWhileBusy() {
  const { port } = server.address() as net.AddressInfo;
  return new Promise<string>((resolve) => {
    const socket = net.connect({
      port,
      host: "db.test",
      lookup: (_host, _options, callback) =>
        callback(null, [
          { address: "127.0.0.1", family: 4 },
          { address: "2001:db8::1", family: 6 },
        ]),
    });
    socket.on("connect", () => {
      socket.destroy();
      resolve("connected");
    });
    socket.on("error", (error: NodeJS.ErrnoException) =>
      resolve(`failed: ${error.code}`),
    );
    process.nextTick(() => {
      const start = Date.now();
      while (Date.now() - start < 400);
    });
  });
}

// Regression: in production, opening the connections for one page view on a
// small server failed some of its queries, with an error without a reason.
it("doesn't give up on a database connection that takes longer than Node's default 250ms", async () => {
  for (let i = 0; i < 5; i++) {
    expect(await connectWhileBusy()).toBe("connected");
  }
});
