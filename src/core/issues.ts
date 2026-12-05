/** A validation issue in the Standard Schema shape, as zod, Valibot and ArkType report it. */
export interface Issue {
  message: string;
  /** Segments to the failing field; a segment may be `{ key }`. */
  path?: readonly (PropertyKey | { key: PropertyKey })[];
}

/** An issue as the client sees it in the body. */
export interface BodyIssue {
  /** The path joined with `.` (`"address.zip"`); absent when the issue has none. */
  path?: string;
  message: string;
}

const segment = (part: PropertyKey | { key: PropertyKey }) =>
  String(typeof part === "object" ? part.key : part);

// no `path` key for an issue without a path
export const toBodyIssues = (issues: readonly Issue[]): BodyIssue[] =>
  issues.map(({ path, message }) =>
    path?.length ? { path: path.map(segment).join("."), message } : { message },
  );
