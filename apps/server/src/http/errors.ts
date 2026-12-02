import type { FastifyError, FastifyReply, FastifyRequest } from "fastify";
import type { z } from "zod";
import type { ApiErrorBody } from "@kindwall/shared";

/** An error the person can act on. Everything else becomes a generic 500. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const invalid = (message: string, fields?: Record<string, string>) =>
  new ApiError(400, "invalid_input", message, fields);

/** A problem with one field, shown next to it in the form. */
export const invalidField = (field: string, message: string) =>
  new ApiError(400, "invalid_input", message, { [field]: message });

export const signedOut = () => new ApiError(401, "signed_out", "Sign in to continue.");

export const forbidden = (message = "You don't have permission to do that.") =>
  new ApiError(403, "forbidden", message);

export const notFound = (thing = "That") =>
  new ApiError(404, "not_found", `${thing} doesn't exist, or it was deleted.`);

export const conflict = (field: string, message: string) =>
  new ApiError(409, "conflict", message, { [field]: message });

export const tooLarge = (field: string, message: string) =>
  new ApiError(413, "too_large", message, { [field]: message });

export const unsupportedFile = (field: string, message: string) =>
  new ApiError(415, "unsupported_file", message, { [field]: message });

/** Validates input against a shared schema, turning problems into per-field messages. */
export function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input ?? {});
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.length ? issue.path.join(".") : "_";
    fields[key] ??= issue.message;
  }
  const only = Object.keys(fields);
  throw invalid(
    only.length === 1 && only[0] === "_" ? fields._! : "Check the highlighted fields.",
    fields,
  );
}

function body(code: string, message: string, fields?: Record<string, string>): ApiErrorBody {
  return { error: fields ? { code, message, fields } : { code, message } };
}

export function handleError(
  error: FastifyError | Error,
  request: FastifyRequest,
  reply: FastifyReply,
) {
  if (error instanceof ApiError) {
    return reply.status(error.status).send(body(error.code, error.message, error.fields));
  }
  const status = (error as FastifyError).statusCode ?? 500;
  const code = (error as FastifyError).code;
  if (code === "FST_REQ_FILE_TOO_LARGE" || status === 413) {
    return reply.status(413).send(body("too_large", "That file is too large."));
  }
  if (status === 429) {
    return reply
      .status(429)
      .send(body("rate_limited", "Too many requests. Wait a little and try again."));
  }
  if ((error as FastifyError).validation || (status >= 400 && status < 500)) {
    return reply
      .status(status === 404 ? 404 : 400)
      .send(body(status === 404 ? "not_found" : "invalid_input", "That request isn't valid."));
  }
  request.log.error({ err: error }, "Request failed");
  return reply.status(500).send(body("internal", "Something went wrong on the server."));
}
