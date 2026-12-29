import "server-only";
import { getProfile } from "@/features/auth/queries";
import type {
  EnvelopeDetail,
  EnvelopeInvite,
  EnvelopesOverview,
} from "@/lib/types";
import { BackendError, backendFetchJson } from "@/server/backend-fetch";

export async function getEnvelopes(): Promise<EnvelopesOverview> {
  return backendFetchJson<EnvelopesOverview>("/envelopes");
}

/**
 * The profile already says how many there are, and every page loads it, so
 * most visits don't need the request.
 */
export async function getEnvelopeInvites(): Promise<EnvelopeInvite[]> {
  const { pendingEnvelopeInvites } = await getProfile();
  if (pendingEnvelopeInvites === 0) return [];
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
