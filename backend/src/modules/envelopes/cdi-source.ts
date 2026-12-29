import { z } from "zod";
import { addDays } from "./calendar.ts";

/** Series 12 of the Central Bank's time series (SGS): the CDI in percent per day. Public, with no key. */
const URL_BASE = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.12/dados";

/** A page is waiting for this, and has the last known rate to fall back on. */
const TIMEOUT_MS = 4000;

/**
 * The API didn't give the rates. `blocked` when its firewall refused the
 * request, which it has done to some cloud networks since December 2026:
 * with a 403, or with a "Request Rejected" page and a 200. Asking again
 * minutes later won't help then.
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

/** The rates published from `from` to `to`, both included, at most ten years apart. Throws if the API doesn't answer as expected. */
export async function fetchCdiRates(
  from: string,
  to: string,
): Promise<PublishedRate[]> {
  let response = await request(from, to);
  // Its cache sometimes gets stuck answering "not modified", with no data, to
  // a request that never said it had any. That's per range, so asking for one
  // more day gets around it.
  if (response.status === 304) response = await request(addDays(from, -1), to);
  // How it says that nothing was published in the range.
  if (response.status === 404) return [];
  if (!response.ok) {
    // What their support asks for to look a request up.
    const ref = response.headers.get("x-azure-ref");
    throw new CdiUnavailableError(
      `Central Bank API answered ${response.status}${ref ? ` (x-azure-ref ${ref})` : ""}`,
      response.status === 403,
    );
  }
  const body = await response.text();
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    throw new CdiUnavailableError(
      `Central Bank API answered a page instead of data: ${body.slice(0, 80)}`,
      body.includes("Request Rejected"),
    );
  }
  return responseSchema
    .parse(json)
    .map(({ data, valor }) => ({ date: fromBrazilian(data), rate: valor }))
    .filter(({ date }) => date >= from);
}

function request(from: string, to: string): Promise<Response> {
  const query = new URLSearchParams({
    formato: "json",
    dataInicial: toBrazilian(from),
    dataFinal: toBrazilian(to),
  });
  return fetch(`${URL_BASE}?${query}`, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}
