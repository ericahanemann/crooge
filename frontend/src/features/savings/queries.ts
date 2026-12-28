import "server-only";
import type {
  EnvelopeDetail,
  EnvelopeInvite,
  EnvelopesOverview,
} from "@/lib/types";
import { BackendError, backendFetchJson } from "@/server/backend-fetch";

export async function getEnvelopes(): Promise<EnvelopesOverview> {
  return backendFetchJson<EnvelopesOverview>("/envelopes");
}

export async function getEnvelopeInvites(): Promise<EnvelopeInvite[]> {
  return backendFetchJson<EnvelopeInvite[]>("/envelope-invites");
}

/** Null when there's no such envelope, or `id` (it comes from the URL) isn't even an id. */
export async function getEnvelope(
  id: string,
  entriesPageSize: number,
): Promise<EnvelopeDetail | null> {
  try {
    return await backendFetchJson<EnvelopeDetail>(
      `/envelopes/${encodeURIComponent(id)}?pageSize=${entriesPageSize}`,
    );
  } catch (error) {
    if (
      error instanceof BackendError &&
      (error.status === 404 || error.status === 400)
    ) {
      return null;
    }
    throw error;
  }
}
