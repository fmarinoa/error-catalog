import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { errors } from "../catalog.js";

const { BadRequestError } = errors;

describe("issues", () => {
  const error = BadRequestError.fromIssues("Validation failed", [
    { message: "Required", path: [0, "title"] },
    { message: "Too short", path: [{ key: "credentials" }, "password"] },
    { message: "Invalid body" },
  ]);

  test("fromIssues keeps the message and sends issues as an array with dotted paths", () => {
    assert.ok(error instanceof BadRequestError);
    assert.equal(error.statusCode, 400);
    assert.deepEqual(error.toJSON(), {
      code: "0.1.0",
      message: "Validation failed",
      issues: [
        { path: "0.title", message: "Required" },
        { path: "credentials.password", message: "Too short" },
        { message: "Invalid body" },
      ],
    });
  });

  test("the log line carries issues as an array", () => {
    assert.deepEqual(JSON.parse(String(error)).issues, error.issues);
  });

  test("no issues key in the body when there are none", () => {
    assert.equal(
      "issues" in BadRequestError.fromIssues("x", []).toJSON(),
      false,
    );
    assert.equal("issues" in new BadRequestError().toJSON(), false);
  });
});
