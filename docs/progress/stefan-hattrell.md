# Progress — stefan-hattrell

## 2026-11-19

### Accomplished

- `itop_add_log` failed with "not enough permissions for modifying data of class Ticket". Cause: `core/update` was sent with `class: "Ticket"`, and iTop 2.7.1 checks write rights on the class named in the request. `updateObject` now reads the object first and sends the write to its real class.
- The login latch also fired on that permission error (both use code 1). It now fires only on login rejections, which iTop returns without an `objects` key.
- Added `pnpm test` (node:test) and a CI step.

### Decisions

- Tell a login rejection from an operation rejection by the reply shape (`objects` absent vs `null`), as `webservices/rest.php` and `RestResultWithObjects` in iTop 2.7.1 produce them. No message matching.
- `itop_apply_stimulus` is unchanged: its `class` input only allows UserRequest and Incident.

### Next Steps

- Live-test with a private log entry on a ticket the user picks, after approval.
