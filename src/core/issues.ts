// one issue, shaped like zod's and Standard Schema's (path segments may be { key })
export interface Issue {
  message: string;
  path?: readonly (PropertyKey | { key: PropertyKey })[];
}

// an issue as the client sees it: path joined with "."
export interface BodyIssue {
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
