import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import {
  applyStimulus,
  createObject,
  getObjects,
  type ItopObject,
  type ObjectKey,
  updateObject,
  zObjectKey,
} from "./itop-client.js";

const TICKET_SUMMARY_FIELDS =
  "ref,title,finalclass,operational_status,agent_id_friendlyname,team_id_friendlyname,caller_id_friendlyname,org_id_friendlyname,start_date,last_update";
const REQUEST_SUMMARY_FIELDS =
  "ref,title,status,priority,agent_id_friendlyname,team_id_friendlyname";
// "*+" returns every field of the object's real class, not only the queried parent class.
const ALL_FIELDS_OF_REAL_CLASS = "*+";

const zClassName = z
  .string()
  .regex(/^[A-Za-z][A-Za-z0-9_]*$/, "Not an iTop class name");
const zObjectId = z.int().positive();
const zTicketRef = z
  .string()
  .regex(/^[A-Z]{1,3}-\d+$/, "Expected a ticket ref such as R-000123");
const zFieldValues = z.record(z.string(), z.unknown());
const zLifecycleClass = z.enum(["UserRequest", "Incident"]);
const zStimulus = z.enum([
  "ev_assign",
  "ev_reassign",
  "ev_pending",
  "ev_resolve",
  "ev_reopen",
  "ev_close",
  "ev_wait_for_approval",
  "ev_approve",
  "ev_refuse",
]);

const ROLE_FIELD = { agent: "agent_id", caller: "caller_id" } as const;
const LOG_FIELD = { public: "public_log", private: "private_log" } as const;

const READ_ONLY = { readOnlyHint: true, openWorldHint: true };
const APPEND_ONLY = {
  readOnlyHint: false,
  destructiveHint: false,
  openWorldHint: true,
};
const OVERWRITES = {
  readOnlyHint: false,
  destructiveHint: true,
  openWorldHint: true,
};

function toResult(objects: ItopObject[], limit?: number) {
  const shown = limit === undefined ? objects : objects.slice(0, limit);
  const payload = {
    total: objects.length,
    shown: shown.length,
    objects: shown.map(({ class: className, key, fields }) => ({
      class: className,
      key,
      fields,
    })),
  };
  return {
    content: [
      { type: "text" as const, text: JSON.stringify(payload, null, 2) },
    ],
  };
}

function ticketKey(ticket: number | string): ObjectKey {
  return typeof ticket === "number" ? ticket : { ref: ticket };
}

export function registerTools(server: McpServer) {
  server.registerTool(
    "itop_my_tickets",
    {
      title: "My tickets",
      description:
        "List tickets where the signed-in iTop user is the assigned agent or the caller. Open tickets only unless include_resolved is true.",
      inputSchema: {
        role: z.enum(["agent", "caller"]).default("agent"),
        include_resolved: z.boolean().default(false),
      },
      annotations: READ_ONLY,
    },
    async ({ role, include_resolved }) => {
      const statusFilter = include_resolved
        ? "operational_status != 'closed'"
        : "operational_status = 'ongoing'";
      const oql = `SELECT Ticket WHERE ${ROLE_FIELD[role]} = :current_contact_id AND ${statusFilter}`;
      return toResult(await getObjects("Ticket", oql, TICKET_SUMMARY_FIELDS));
    },
  );

  server.registerTool(
    "itop_get_ticket",
    {
      title: "Get ticket",
      description:
        "Get one ticket with all fields, including the public and private logs. Pass a ref (R-000123) or a numeric id.",
      inputSchema: { ticket: z.union([zObjectId, zTicketRef]) },
      annotations: READ_ONLY,
    },
    async ({ ticket }) =>
      toResult(
        await getObjects("Ticket", ticketKey(ticket), ALL_FIELDS_OF_REAL_CLASS),
      ),
  );

  server.registerTool(
    "itop_search",
    {
      title: "Search with OQL",
      description:
        "Run an OQL query, e.g. SELECT UserRequest WHERE status = 'new' AND org_id_friendlyname LIKE '%ISW%'. Name the fields you need in output_fields: '*' includes the full case logs and can be very large.",
      inputSchema: {
        class: zClassName,
        oql: z.string().regex(/^\s*SELECT\s/i, "OQL must start with SELECT"),
        output_fields: z.string().min(1).default("friendlyname"),
        limit: z.int().min(1).max(200).default(25),
      },
      annotations: READ_ONLY,
    },
    async ({ class: className, oql, output_fields, limit }) =>
      toResult(await getObjects(className, oql, output_fields), limit),
  );

  server.registerTool(
    "itop_add_log",
    {
      title: "Add log entry",
      description:
        "Append an entry to a ticket's log. The private log is internal. The public log is visible to the caller and may trigger a notification email.",
      inputSchema: {
        ticket: z.union([zObjectId, zTicketRef]),
        message: z.string().min(1).max(20_000),
        visibility: z.enum(["private", "public"]).default("private"),
      },
      annotations: APPEND_ONLY,
    },
    async ({ ticket, message, visibility }) =>
      toResult(
        await updateObject(
          "Ticket",
          ticketKey(ticket),
          { [LOG_FIELD[visibility]]: { add_item: { message } } },
          "ref,title,last_update",
        ),
      ),
  );

  server.registerTool(
    "itop_apply_stimulus",
    {
      title: "Change ticket state",
      description:
        "Move a ticket through its lifecycle (assign, resolve, close and so on). Some stimuli need fields, e.g. ev_assign needs team_id and agent_id, ev_resolve needs solution.",
      inputSchema: {
        class: zLifecycleClass.default("UserRequest"),
        ticket: z.union([zObjectId, zTicketRef]),
        stimulus: zStimulus,
        fields: zFieldValues.default({}),
      },
      annotations: OVERWRITES,
    },
    async ({ class: className, ticket, stimulus, fields }) =>
      toResult(
        await applyStimulus(
          className,
          ticketKey(ticket),
          stimulus,
          fields,
          REQUEST_SUMMARY_FIELDS,
        ),
      ),
  );

  server.registerTool(
    "itop_create_user_request",
    {
      title: "Create user request",
      description:
        'Create a UserRequest. org and caller take an id, an OQL query, or a criteria object such as {"name": "ISW"}.',
      inputSchema: {
        org: zObjectKey,
        caller: zObjectKey,
        title: z.string().min(1).max(255),
        description: z.string().min(1),
        extra_fields: zFieldValues.default({}),
      },
      annotations: APPEND_ONLY,
    },
    async ({ org, caller, title, description, extra_fields }) =>
      toResult(
        await createObject(
          "UserRequest",
          {
            ...extra_fields,
            org_id: org,
            caller_id: caller,
            title,
            description,
          },
          REQUEST_SUMMARY_FIELDS,
        ),
      ),
  );

  server.registerTool(
    "itop_update",
    {
      title: "Update object fields",
      description:
        "Set fields on any iTop object. Use itop_apply_stimulus for status changes and itop_add_log for log entries.",
      inputSchema: {
        class: zClassName,
        id: zObjectId,
        fields: zFieldValues.refine(
          (fields) => Object.keys(fields).length > 0,
          "No fields given",
        ),
      },
      annotations: OVERWRITES,
    },
    async ({ class: className, id, fields }) =>
      toResult(
        await updateObject(className, id, fields, "friendlyname,last_update"),
      ),
  );
}
