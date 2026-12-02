import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

process.env.ITOP_URL = "https://itop.example.test";
process.env.ITOP_USER = "test-user";
process.env.ITOP_PASSWORD = "test-password";

type ItopClient = typeof import("./itop-client.js");

const sentOperations: Record<string, unknown>[] = [];
const sentRequests: (RequestInit | undefined)[] = [];
let queuedReplies: unknown[] = [];
const realFetch = globalThis.fetch;
let moduleInstance = 0;

// The login latch is module state, so each test gets a fresh copy of the module.
function loadClient(): Promise<ItopClient> {
  moduleInstance += 1;
  return import(`./itop-client.js?instance=${moduleInstance}`);
}

beforeEach(() => {
  sentOperations.length = 0;
  sentRequests.length = 0;
  queuedReplies = [];
  globalThis.fetch = async (_url, init) => {
    sentRequests.push(init);
    const body = new URLSearchParams(String(init?.body));
    sentOperations.push(JSON.parse(body.get("json_data") ?? "{}"));
    const reply = queuedReplies.shift();
    assert.ok(reply, "unexpected call to iTop");
    return Response.json(reply);
  };
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

const foundUserRequest = {
  code: 0,
  message: "Found: 1",
  objects: {
    "UserRequest::15288": {
      code: 0,
      message: "",
      class: "UserRequest",
      key: "15288",
      fields: { friendlyname: "R-015307" },
    },
  },
};
const updatedUserRequest = {
  ...foundUserRequest,
  message: null,
};
const writeNotAllowed = {
  objects: null,
  code: 1,
  message:
    "The current user does not have enough permissions for modifying data of class UserRequest",
};
const loginRejected = { code: 1, message: "Error: Invalid login" };

test("updateObject sends the write to the object's real class", async () => {
  const { updateObject } = await loadClient();
  queuedReplies = [foundUserRequest, updatedUserRequest];

  await updateObject(
    "Ticket",
    { ref: "R-015307" },
    { private_log: { add_item: { message: "note" } } },
    "ref",
  );

  assert.deepEqual(sentOperations[0], {
    operation: "core/get",
    class: "Ticket",
    key: { ref: "R-015307" },
    output_fields: "friendlyname",
    limit: 2,
  });
  assert.equal(sentOperations[1]?.operation, "core/update");
  assert.equal(sentOperations[1]?.class, "UserRequest");
  assert.equal(sentOperations[1]?.key, "15288");
});

test("updateObject does not write when the key matches no object", async () => {
  const { updateObject, ItopKeyResolutionError } = await loadClient();
  queuedReplies = [{ code: 0, message: "Found: 0", objects: null }];

  await assert.rejects(
    updateObject("Ticket", { ref: "R-999999" }, { title: "x" }, "ref"),
    ItopKeyResolutionError,
  );
  assert.equal(sentOperations.length, 1);
});

test("a refused write does not block later calls", async () => {
  const { getObjects, updateObject, ItopApiError } = await loadClient();
  queuedReplies = [foundUserRequest, writeNotAllowed, foundUserRequest];

  await assert.rejects(
    updateObject("Ticket", 15288, { title: "x" }, "ref"),
    ItopApiError,
  );
  await getObjects("Ticket", 15288, "ref");
  assert.equal(sentOperations.length, 3);
});

test("requests do not follow redirects", async () => {
  const { getObjects } = await loadClient();
  queuedReplies = [foundUserRequest];

  await getObjects("Ticket", 15288, "ref");
  assert.equal(sentRequests[0]?.redirect, "manual");
});

test("a rejected login blocks later calls without calling iTop", async () => {
  const { getObjects, ItopApiError, ItopLoginBlockedError } =
    await loadClient();
  queuedReplies = [loginRejected];

  await assert.rejects(getObjects("Ticket", 1, "ref"), ItopApiError);
  await assert.rejects(getObjects("Ticket", 1, "ref"), ItopLoginBlockedError);
  assert.equal(sentOperations.length, 1);
});
