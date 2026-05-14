import type { Comment, CommentClientConfig, CommentSdkError } from "./types.js";

type RequestBody = Record<string, unknown>;

export class CommentApiError extends Error {
  readonly code: CommentSdkError["code"];
  readonly status: number | undefined;
  readonly cause?: unknown;

  constructor({
    code,
    message,
    status,
    cause,
  }: {
    code: CommentSdkError["code"];
    message: string;
    status?: number;
    cause?: unknown;
  }) {
    super(message);
    this.name = "CommentApiError";
    this.code = code;
    this.status = status;
    this.cause = cause;
  }
}

type ApiConfig = Pick<
  CommentClientConfig,
  | "apiBaseUrl"
  | "token"
  | "projectId"
  | "componentId"
  | "surfaceType"
  | "surfaceId"
  | "environment"
  | "fetchImpl"
>;

export class CommentApi {
  private readonly config: ApiConfig;
  private readonly fetchImpl: typeof fetch;

  constructor(config: ApiConfig) {
    const fetchImpl = config.fetchImpl ?? globalThis.fetch;

    if (!fetchImpl) {
      throw new CommentApiError({
        code: "api_error",
        message: "No fetch implementation is available.",
      });
    }

    this.config = config;
    this.fetchImpl = fetchImpl.bind(globalThis);
  }

  async fetchComments() {
    const searchParams = new URLSearchParams({
      projectId: this.config.projectId,
      componentId: this.config.componentId,
      surfaceType: this.config.surfaceType,
      environment: this.config.environment,
    });

    if (this.config.surfaceId) {
      searchParams.set("surfaceId", this.config.surfaceId);
    }

    const response = await this.request(`/api/comments?${searchParams.toString()}`, {
      method: "GET",
    });
    const data = await parseJson(response);

    return normalizeCommentsResponse(data);
  }

  async createComment({ message, authorName }: { message: string; authorName: string }) {
    const response = await this.request("/api/comments", {
      method: "POST",
      body: {
        projectId: this.config.projectId,
        componentId: this.config.componentId,
        surfaceType: this.config.surfaceType,
        surfaceId: this.config.surfaceId,
        environment: this.config.environment,
        message,
        authorName,
      },
      errorCode: "comment_create_failed",
    });

    return unwrapComment(await parseJson(response));
  }

  async resolveComment(commentId: string, actorName?: string | null) {
    const response = await this.request(`/api/comments/${encodeURIComponent(commentId)}/resolve`, {
      method: "PATCH",
      body: {
        actorName,
      },
      errorCode: "comment_resolve_failed",
    });

    return unwrapComment(await parseJson(response));
  }

  async restoreComment(commentId: string, actorName?: string | null) {
    const response = await this.request(`/api/comments/${encodeURIComponent(commentId)}/restore`, {
      method: "PATCH",
      body: {
        actorName,
      },
      errorCode: "comment_restore_failed",
    });

    return unwrapComment(await parseJson(response));
  }

  private async request(
    path: string,
    {
      method,
      body,
      errorCode = "api_error",
    }: {
      method: string;
      body?: RequestBody;
      errorCode?: CommentSdkError["code"];
    },
  ) {
    const requestInit: RequestInit = {
      method,
      headers: this.headers(body),
    };

    if (body) {
      requestInit.body = JSON.stringify(body);
    }

    const response = await this.fetchImpl(
      `${trimTrailingSlash(this.config.apiBaseUrl)}${path}`,
      requestInit,
    );

    if (!response.ok) {
      const status = response.status;
      const message = await readErrorMessage(response);

      throw new CommentApiError({
        code: status === 401 || status === 403 ? "unauthorized" : errorCode,
        message,
        status,
      });
    }

    return response;
  }

  private headers(body?: RequestBody) {
    const headers: Record<string, string> = {
      Accept: "application/json",
    };

    if (body) {
      headers["Content-Type"] = "application/json";
    }

    if (this.config.token) {
      headers.Authorization = `Bearer ${this.config.token}`;
    }

    return headers;
  }
}

function normalizeCommentsResponse(data: unknown) {
  if (Array.isArray(data)) {
    return data as Comment[];
  }

  if (isRecord(data) && Array.isArray(data.comments)) {
    return data.comments as Comment[];
  }

  if (isRecord(data) && isRecord(data.comments)) {
    const openComments = Array.isArray(data.comments.open)
      ? (data.comments.open as Comment[])
      : [];
    const resolvedComments = Array.isArray(data.comments.resolved)
      ? (data.comments.resolved as Comment[])
      : [];

    return [...openComments, ...resolvedComments];
  }

  if (isRecord(data)) {
    const openComments = Array.isArray(data.open) ? (data.open as Comment[]) : [];
    const resolvedComments = Array.isArray(data.resolved)
      ? (data.resolved as Comment[])
      : [];

    return [...openComments, ...resolvedComments];
  }

  return [];
}

function trimTrailingSlash(value: string) {
  return value.replace(/\/+$/, "");
}

async function parseJson(response: Response) {
  if (response.status === 204) {
    return null;
  }

  const text = await response.text();

  if (!text) {
    return null;
  }

  return JSON.parse(text) as unknown;
}

async function readErrorMessage(response: Response) {
  const fallback = `Comment API request failed with status ${response.status}.`;

  try {
    const data = await parseJson(response);

    if (isRecord(data) && typeof data.message === "string") {
      return data.message;
    }

    if (
      isRecord(data) &&
      isRecord(data.error) &&
      typeof data.error.message === "string"
    ) {
      return data.error.message;
    }
  } catch {
    return fallback;
  }

  return fallback;
}

function unwrapComment(data: unknown) {
  if (isRecord(data) && isRecord(data.comment)) {
    return data.comment as Comment;
  }

  if (isRecord(data)) {
    return data as Comment;
  }

  throw new CommentApiError({
    code: "api_error",
    message: "Comment API response did not include a comment.",
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
