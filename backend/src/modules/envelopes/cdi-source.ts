import https from "node:https";
import { z } from "zod";
import { addDays } from "./calendar.ts";

/** Series 12 of the Central Bank's time series (SGS): the CDI in percent per day. Public, with no key. */
const URL_BASE = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.12/dados";

/** A page is waiting for this, and has the last known rate to fall back on. */
const TIMEOUT_MS = 4000;

/**
 * The API didn't give the rates. `blocked` when its firewall refused the
 * request, with every client, which it has done to some cloud networks since
 * December 2026: with a 403, or with a "Request Rejected" page and a 200.
 * Asking again minutes later won't help then.
 */
export class CdiUnavailableError extends Error {
  readonly blocked: boolean;

  constructor(message: string, blocked: boolean) {
    super(message);
    this.name = "CdiUnavailableError";
    this.blocked = blocked;
  }
}

export interface PublishedRate {
  date: string;
  rate: number;
}

const responseSchema = z.array(
  z.object({
    data: z.string().regex(/^\d{2}\/\d{2}\/\d{4}$/),
    // A whole percent in one day would be over 1000% a year: a wrong series
    // or unit, not a rate to multiply people's money by.
    valor: z.coerce.number().min(0).max(1),
  }),
);

const toBrazilian = (date: string) => date.split("-").reverse().join("/");
const fromBrazilian = (date: string) => date.split("/").reverse().join("-");

/** What either client gets back. */
interface Answer {
  status: number;
  /** What their support asks for to look a request up. */
  ref: string | null;
  body: string;
}

type Client = (url: string) => Promise<Answer>;

/** Node's own `fetch`. It says it's `node` and adds browser headers (`sec-fetch-mode`), which firewalls tend to count against a request. */
const viaFetch: Client = async (url) => {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  return {
    status: response.status,
    ref: response.headers.get("x-azure-ref"),
    body: await response.text(),
  };
};

/** A bare request, with only the headers a script would send. */
const viaHttps: Client = (url) =>
  new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: { accept: "application/json", "user-agent": "Crooge" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk: string) => {
          body += chunk;
        });
        res.on("end", () =>
          resolve({
            status: res.statusCode ?? 0,
            ref: [res.headers["x-azure-ref"]].flat()[0] ?? null,
            body,
          }),
        );
        res.on("error", reject);
      },
    );
    req.on("error", reject);
  });

const CLIENTS = { fetch: viaFetch, https: viaHttps };
type ClientName = keyof typeof CLIENTS;

/**
 * The client to try first. The API's firewall refuses some cloud networks,
 * possibly by how the request looks rather than where it comes from, so a
 * blocked request is tried again with the other client, and whichever gets
 * through is kept for the next ones.
 */
let preferred: ClientName = "fetch";

/** For tests. */
export function resetCdiClient(): void {
  preferred = "fetch";
}

const isBlocked = ({ status, body }: Answer) =>
  status === 403 || (status === 200 && body.includes("Request Rejected"));

/** The rates published from `from` to `to`, both included, at most ten years apart. Throws if the API doesn't answer as expected. */
export async function fetchCdiRates(
  from: string,
  to: string,
): Promise<PublishedRate[]> {
  const order: ClientName[] =
    preferred === "fetch" ? ["fetch", "https"] : ["https", "fetch"];
  const refused: string[] = [];
  for (const name of order) {
    const answer = await ask(CLIENTS[name], from, to);
    if (isBlocked(answer)) {
      refused.push(
        `${name} ${answer.status}${answer.ref ? ` (x-azure-ref ${answer.ref})` : ""}`,
      );
      continue;
    }
    if (name !== preferred) {
      // Worth knowing which one gets through: this is what tells a blocked
      // network apart from a blocked client.
      console.warn(
        `CDI: ${refused.join(", ")} was refused, ${name} got through`,
      );
      preferred = name;
    }
    return parse(answer, from);
  }
  throw new CdiUnavailableError(
    `Central Bank API refused every client: ${refused.join(", ")}`,
    true,
  );
}

async function ask(client: Client, from: string, to: string) {
  const answer = await client(url(from, to));
  // Its cache sometimes gets stuck answering "not modified", with no data, to
  // a request that never said it had any. That's per range, so asking for one
  // more day gets around it.
  return answer.status === 304 ? client(url(addDays(from, -1), to)) : answer;
}

function parse({ status, ref, body }: Answer, from: string): PublishedRate[] {
  // How it says that nothing was published in the range.
  if (status === 404) return [];
  if (status < 200 || status >= 300) {
    throw new CdiUnavailableError(
      `Central Bank API answered ${status}${ref ? ` (x-azure-ref ${ref})` : ""}`,
      false,
    );
  }
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    throw new CdiUnavailableError(
      `Central Bank API answered a page instead of data: ${body.slice(0, 80)}`,
      false,
    );
  }
  return responseSchema
    .parse(json)
    .map(({ data, valor }) => ({ date: fromBrazilian(data), rate: valor }))
    .filter(({ date }) => date >= from);
}

function url(from: string, to: string): string {
  const query = new URLSearchParams({
    formato: "json",
    dataInicial: toBrazilian(from),
    dataFinal: toBrazilian(to),
  });
  return `${URL_BASE}?${query}`;
}
