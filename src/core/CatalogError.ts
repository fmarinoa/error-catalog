import { inspect } from "node:util";

import type { BodyIssue } from "./issues.js";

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

  // the body a client sees: nothing about detail, statusCode or stack; no code key without a code
  toJSON(): { code?: string; message: string; issues?: readonly BodyIssue[] } {
    return {
      ...(this.code !== undefined && { code: this.code }),
      message: this.message,
      ...(this.issues?.length && { issues: this.issues }),
    };
  }

  // single-line JSON, one log event per error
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
