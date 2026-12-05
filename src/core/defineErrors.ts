import { CatalogError } from "./CatalogError.js";
import { type BodyIssue, type Issue, toBodyIssues } from "./issues.js";
import { type BodySchema, bodySchema } from "./schema.js";

/** One entry of the catalog passed to `defineErrors`. */
export interface ErrorSpec {
  /** The HTTP status. A list (`[503, 504]`) makes the constructor require one of them. */
  statusCode: number | readonly number[];
  /** A business code, for organizations that have one. Without it, no code anywhere. */
  code?: string;
  /** The default message. Without it, the key is the message. */
  message?: string;
}

/** The catalog passed to `defineErrors`: error name to its spec. */
export type Specs = Record<string, ErrorSpec>;

type Status<C> = C extends readonly (infer N extends number)[]
  ? N
  : C extends number
    ? C
    : never;

type Props<C> = C extends readonly number[]
  ? {
      message?: string;
      detail?: unknown;
      issues?: readonly BodyIssue[];
      statusCode: C[number];
    }
  : { message?: string; detail?: unknown; issues?: readonly BodyIssue[] };

type CtorArgs<C> = {} extends Props<C> ? [props?: Props<C>] : [props: Props<C>];

/**
 * The class `defineErrors` builds for one key.
 *
 * @typeParam StatusCode The spec's `statusCode` as written, not a status: `404`, or `readonly [503, 504]` for a list.
 * `ErrorClass<number>` rejects a class with a list of statuses, because its constructor requires `statusCode`:
 * to take any class and call `fromIssues` on it, use `IssuesFactory`.
 *
 * @example
 * ```ts
 * const { NotFoundError, UpstreamError } = defineErrors({
 *   NotFoundError: { statusCode: 404 },
 *   UpstreamError: { statusCode: [503, 504] },
 * });
 *
 * const notFound: ErrorClass<404> = NotFoundError;
 * const upstream: ErrorClass<readonly [503, 504]> = UpstreamError;
 * ```
 */
export type ErrorClass<StatusCode> = {
  new (...args: CtorArgs<StatusCode>): CatalogError<Status<StatusCode>>;
  fromIssues(
    message: string,
    issues: readonly Issue[],
  ): CatalogError<Status<StatusCode>>;
  readonly prototype: CatalogError<Status<StatusCode>>;
};

/**
 * Any catalog class, seen only by its `fromIssues`: a single status or a list.
 *
 * @example A validation step that takes the error to throw
 * ```ts
 * const { BadRequestError, UpstreamError } = defineErrors({
 *   BadRequestError: { statusCode: 400 },
 *   UpstreamError: { statusCode: [503, 504] },
 * });
 *
 * const check = (issues: readonly Issue[], error: IssuesFactory = BadRequestError) => {
 *   if (issues.length) throw error.fromIssues("Invalid input", issues);
 * };
 *
 * check([{ path: ["username"], message: "Required" }]); // throws BadRequestError
 * check([], UpstreamError); // a list of statuses fits too
 * ```
 */
export type IssuesFactory = {
  fromIssues(message: string, issues: readonly Issue[]): CatalogError;
};

/** What `defineErrors` returns: one `ErrorClass` per key, plus `schema`. */
export type Catalog<T extends Specs> = {
  [K in keyof T & string]: ErrorClass<T[K]["statusCode"]>;
} & { readonly schema: BodySchema };

function errorClass(name: string, spec: ErrorSpec) {
  // with a list and no statusCode passed (JS callers), the first one wins
  const defaultStatus =
    typeof spec.statusCode === "number" ? spec.statusCode : spec.statusCode[0];
  return {
    [name]: class extends CatalogError {
      static fromIssues(message: string, issues: readonly Issue[]) {
        return new this({ message, issues: toBodyIssues(issues) });
      }

      constructor(
        props: {
          message?: string;
          detail?: unknown;
          issues?: readonly BodyIssue[];
          statusCode?: number;
        } = {},
      ) {
        super({
          name,
          code: spec.code,
          statusCode: props.statusCode ?? defaultStatus,
          message: props.message ?? spec.message ?? name,
          detail: props.detail,
          issues: props.issues,
        });
      }
    },
  }[name];
}

/**
 * Builds a typed error catalog: each key becomes an error class.
 *
 * Every class extends `CatalogError` (and `Error`), with `name` equal to its key, and has:
 * - `toJSON()`: the body a client sees, `{ code?, message, issues? }`; never `detail`, `statusCode` or `stack`.
 * - `toString()`: one line of JSON for logs, with `code`, `message`, `statusCode`, `issues` and `detail`, plus `stack` for a 5xx whose `detail` is not an `Error`.
 * - `fromIssues(message, issues)`: an error whose body carries the validation issues as `issues: [{ path?, message }]` (Standard Schema shape).
 *
 * The catalog also has `schema`, the JSON Schema of the body, so the key `schema` is reserved.
 *
 * @param specs One entry per error:
 * - `statusCode`: required. A list (`[503, 504]`) makes the constructor require one of them.
 * - `code`: optional business code. Without it, the body is `{ message }`.
 * - `message`: optional default message. Without it, the key is the message.
 * @returns One class per key, plus `schema`.
 * @throws {TypeError} When a key is named `schema`.
 *
 * @example Define and throw
 * ```ts
 * export const { NotFoundError, UpstreamError } = defineErrors({
 *   NotFoundError: { statusCode: 404, code: "0.4.0", message: "Not Found" },
 *   UpstreamError: { statusCode: [503, 504], message: "Upstream unavailable" },
 * });
 *
 * throw new NotFoundError({ message: "Conversation not found" });
 * // body: { code: "0.4.0", message: "Conversation not found" }
 *
 * throw new UpstreamError({ statusCode: 504, detail: err });
 * // detail goes to the log line, never to the client
 * ```
 *
 * @example Without code or message
 * ```ts
 * const { Forbidden } = defineErrors({ Forbidden: { statusCode: 403 } });
 *
 * new Forbidden().toJSON(); // { message: "Forbidden" }
 * ```
 *
 * @example Validation issues (zod, or any Standard Schema library)
 * ```ts
 * const result = LoginRequest.safeParse(body);
 * if (!result.success) {
 *   throw BadRequestError.fromIssues("Invalid login input", result.error.issues);
 *   // body: { message: "Invalid login input", issues: [{ path: "username", message: "Invalid input: expected string, received undefined" }] }
 * }
 * ```
 *
 * @example Express error handler
 * ```ts
 * import { errorHandler } from "@fmarinoa/error-catalog/express";
 *
 * app.use(
 *   errorHandler({
 *     fallback: (err) => new InternalError({ detail: err }),
 *     log: (error) => console.error(String(error)),
 *   }),
 * );
 * ```
 *
 * @example OpenAPI
 * ```ts
 * const errors = defineErrors({ ... });
 *
 * openapi.components.schemas.ErrorBody = errors.schema;
 * ```
 */
export function defineErrors<const T extends Specs>(
  specs: T & { schema?: never },
): Catalog<T> {
  if ("schema" in specs) {
    throw new TypeError('error key "schema" is reserved for errors.schema');
  }
  const catalog: Record<string, unknown> = {
    schema: bodySchema(Object.values(specs).map((spec) => spec.code)),
  };
  for (const [name, spec] of Object.entries(specs)) {
    catalog[name] = errorClass(name, spec);
  }
  return catalog as unknown as Catalog<T>;
}
