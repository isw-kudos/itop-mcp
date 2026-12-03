import { z } from "zod";

import { config } from "./config.js";

const REST_API_VERSION = "1.3";
const REQUEST_TIMEOUT_MS = 30_000;
const CHANGE_COMMENT = "Updated via itop-mcp";

export class ItopHttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ItopHttpError";
  }
}

export class ItopApiError extends Error {
  constructor(
    public readonly code: number,
    message: string,
  ) {
    super(`iTop API error ${code}: ${message}`);
    this.name = "ItopApiError";
  }
}

export class ItopLoginBlockedError extends Error {
  constructor(public readonly rejection: ItopApiError | ItopHttpError) {
    super(
      `Not calling iTop: an earlier call was rejected (${rejection.message}). Fix the stored password (re-run set-password) or the account's REST Services User profile, then restart the MCP server.`,
    );
    this.name = "ItopLoginBlockedError";
  }
}

export class ItopKeyResolutionError extends Error {
  constructor(
    public readonly className: string,
    public readonly matchCount: number,
  ) {
    super(
      matchCount === 0
        ? `No ${className} object matches the key.`
        : `The key matches more than one ${className} object. Give a key that matches one object.`,
    );
    this.name = "ItopKeyResolutionError";
  }
}

/** iTop resolves a key as an object id, an OQL query, or a field-match criteria object. */
export const zObjectKey = z.union([
  z.int().positive(),
  z.string().regex(/^\s*SELECT\s/i, "OQL must start with SELECT"),
  z.record(z.string(), z.union([z.string(), z.number()])),
]);
export type ObjectKey = z.infer<typeof zObjectKey>;

export type FieldValues = Record<string, unknown>;

// Not .strict(): this is a third-party response and iTop adds fields between versions.
const zItopObject = z.object({
  code: z.number(),
  message: z.string().nullable(),
  class: z.string(),
  key: z.union([z.string(), z.number()]),
  fields: z.record(z.string(), z.unknown()),
});
const zItopResponse = z.object({
  code: z.number(),
  message: z.string().nullable(),
  objects: z.record(z.string(), zItopObject).nullable().optional(),
});

export type ItopObject = z.infer<typeof zItopObject>;

const UNAUTHORIZED_CODE = 1;
const LOGIN_REJECTED_HTTP_STATUSES = new Set([401, 403]);

// For an LDAP account every rejected call is a failed directory bind, so retries
// with a stale password can lock the domain account. Stop at the first rejection.
let loginRejection: ItopApiError | ItopHttpError | undefined;

// One call at a time, so a call queued behind a rejected one sees the latch
// instead of sending the same bad password in parallel.
let previousCall: Promise<unknown> = Promise.resolve();

function callItop(operation: Record<string, unknown>): Promise<ItopObject[]> {
  const call = previousCall.then(() => sendToItop(operation));
  // The caller still receives the rejection from `call`; the queue only needs to know it settled.
  previousCall = call.catch(() => undefined);
  return call;
}

async function sendToItop(
  operation: Record<string, unknown>,
): Promise<ItopObject[]> {
  if (loginRejection) {
    throw new ItopLoginBlockedError(loginRejection);
  }
  const body = new URLSearchParams({
    version: REST_API_VERSION,
    auth_user: config.user,
    auth_pwd: config.password,
    json_data: JSON.stringify(operation),
  });
  const response = await fetch(config.restUrl, {
    method: "POST",
    body,
    // fetch re-posts the body, password included, on a 307/308 even to an http:// Location.
    // A 3xx then fails as a non-ok response.
    redirect: "manual",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    const error = new ItopHttpError(
      response.status,
      `iTop returned HTTP ${response.status}`,
    );
    if (LOGIN_REJECTED_HTTP_STATUSES.has(response.status)) {
      loginRejection = error;
    }
    throw error;
  }
  // A bad password comes back as JSON code 1, but an SSO redirect or a proxy page arrives as HTML with HTTP 200.
  if (!response.headers.get("content-type")?.includes("json")) {
    throw new ItopHttpError(
      response.status,
      "iTop returned a non-JSON page instead of an API response.",
    );
  }
  const parsed = zItopResponse.parse(await response.json());
  if (parsed.code !== 0) {
    const error = new ItopApiError(parsed.code, parsed.message ?? "no message");
    // rest.php rejects a login before any operation runs, so that reply has no "objects" key.
    // An operation the profile does not allow also returns code 1, but with "objects": null.
    if (parsed.code === UNAUTHORIZED_CODE && parsed.objects === undefined) {
      loginRejection = error;
    }
    throw error;
  }
  return Object.values(parsed.objects ?? {});
}

export function getObjects(
  className: string,
  key: ObjectKey,
  outputFields: string,
) {
  return callItop({
    operation: "core/get",
    class: className,
    key,
    output_fields: outputFields,
  });
}

export function createObject(
  className: string,
  fields: FieldValues,
  outputFields: string,
) {
  return callItop({
    operation: "core/create",
    comment: CHANGE_COMMENT,
    class: className,
    fields,
    output_fields: outputFields,
  });
}

// iTop checks write rights on the class that the key searches, and profiles grant them on
// leaf classes such as UserRequest. A write sent to a parent class such as Ticket is refused,
// so look the object up and send the write to its real class.
async function findOneObject(className: string, key: ObjectKey) {
  // Two results are enough to tell one match from many.
  const matches = await callItop({
    operation: "core/get",
    class: className,
    key,
    output_fields: "friendlyname",
    limit: 2,
  });
  const [match] = matches;
  if (!match || matches.length > 1) {
    throw new ItopKeyResolutionError(className, matches.length);
  }
  return match;
}

export async function updateObject(
  className: string,
  key: ObjectKey,
  fields: FieldValues,
  outputFields: string,
) {
  const target = await findOneObject(className, key);
  return callItop({
    operation: "core/update",
    comment: CHANGE_COMMENT,
    class: target.class,
    key: target.key,
    fields,
    output_fields: outputFields,
  });
}

export function applyStimulus(
  className: string,
  key: ObjectKey,
  stimulus: string,
  fields: FieldValues,
  outputFields: string,
) {
  return callItop({
    operation: "core/apply_stimulus",
    comment: CHANGE_COMMENT,
    class: className,
    key,
    stimulus,
    fields,
    output_fields: outputFields,
  });
}
