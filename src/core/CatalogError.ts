import { inspect } from "node:util";

import type { BodyIssue } from "./issues.js";

/**
 * The base class of every catalog error. `instanceof CatalogError` matches any of them.
 *
 * @typeParam N The status, narrowed to the spec's when it is known.
 */
export class CatalogError<N extends number = number> extends Error {
  readonly code: string | undefined;
  readonly statusCode: N;
  readonly detail: unknown;
  readonly issues: readonly BodyIssue[] | undefined;

  constructor({
    name,
    code,
    statusCode,
    message,
    detail,
    issues,
  }: {
    name: string;
    code?: string;
    statusCode: N;
    message: string;
    detail?: unknown;
    issues?: readonly BodyIssue[];
  }) {
    super(message);
    this.name = name;
    this.code = code;
    this.statusCode = statusCode;
    this.detail = detail;
    this.issues = issues;
  }

  /** The body a client sees: `{ code?, message, issues? }`. Never `detail`, `statusCode` or `stack`. */
  toJSON(): { code?: string; message: string; issues?: readonly BodyIssue[] } {
    return {
      ...(this.code !== undefined && { code: this.code }),
      message: this.message,
      ...(this.issues?.length && { issues: this.issues }),
    };
  }

  /** One line of JSON for logs, with `code`, `message`, `statusCode`, `issues`, `detail`, and `stack` for a 5xx whose `detail` is not an `Error`. */
  toString(): string {
    const { code, message, statusCode, detail, issues } = this;
    // where a server failure was thrown; an Error in detail already has its cause's stack, and a 4xx is no bug
    const stack =
      statusCode >= 500 && !(detail instanceof Error) ? this.stack : undefined;
    try {
      // Error props are non-enumerable, JSON.stringify would print {}
      return JSON.stringify(
        { code, message, statusCode, issues, detail, stack },
        replaceError,
      );
    } catch {
      // circular or BigInt in detail
      return JSON.stringify({
        code,
        message,
        statusCode,
        issues,
        detail: inspect(detail, { depth: null }),
        stack,
      });
    }
  }
}

const replaceError = (_: string, value: unknown) =>
  value instanceof Error
    ? { name: value.name, message: value.message, stack: value.stack }
    : value;
