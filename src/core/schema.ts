const issues = {
  type: "array",
  items: {
    type: "object",
    properties: { path: { type: "string" }, message: { type: "string" } },
    required: ["message"],
    additionalProperties: false,
  },
} as const;

/** The JSON Schema of the body, as `errors.schema` returns it. `code` is an enum of the catalog's codes. */
export interface BodySchema {
  type: "object";
  properties: {
    code?: { type: "string"; enum: string[] };
    message: { type: "string" };
    issues: typeof issues;
  };
  required: ("code" | "message")[];
  additionalProperties: false;
}

// one code per error, undefined for an error without one
export function bodySchema(codes: readonly (string | undefined)[]): BodySchema {
  const defined = codes.filter((code) => code !== undefined);
  if (!defined.length) {
    return {
      type: "object",
      properties: { message: { type: "string" }, issues },
      required: ["message"],
      additionalProperties: false,
    };
  }
  return {
    type: "object",
    properties: {
      code: { type: "string", enum: defined },
      message: { type: "string" },
      issues,
    },
    // required only when every error has one
    required:
      defined.length === codes.length ? ["code", "message"] : ["message"],
    additionalProperties: false,
  };
}
