import { io, type Socket } from "socket.io-client";

import { getCommentRoomId } from "./room.js";
import type { Comment, CommentClientConfig, CommentDeletedPayload } from "./types.js";

type ServerEventName =
  | "comments:initial"
  | "comment:created"
  | "comment:resolved"
  | "comment:restored"
  | "comment:deleted";

type ServerResult = {
  comment?: unknown;
  event?: {
    id?: string;
  };
  id?: string;
  comments?: unknown;
  payload?: unknown;
};

type SocketHandlers = {
  onOpen(): void;
  onClose(event: { clean: boolean }): void;
  onError(error: unknown): void;
  onInitial(comments: Comment[]): void;
  onCreated(comment: Comment): void;
  onResolved(comment: Comment): void;
  onRestored(comment: Comment): void;
  onDeleted(payload: CommentDeletedPayload): void;
};

type SocketConfig = Pick<
  CommentClientConfig,
  | "projectId"
  | "componentId"
  | "surfaceType"
  | "surfaceId"
  | "environment"
  | "socketUrl"
  | "token"
  | "reconnect"
  | "reconnectMinDelayMs"
  | "reconnectMaxDelayMs"
>;

export class CommentSocket {
  readonly roomId: string;

  private readonly config: SocketConfig;
  private readonly handlers: SocketHandlers;
  private socket: Socket | null = null;
  private latestEventId: string | null = null;

  constructor(config: SocketConfig, handlers: SocketHandlers) {
    this.config = config;
    this.handlers = handlers;
    this.roomId = getCommentRoomId(config);
  }

  connect() {
    this.disconnect();

    const socket = io(this.config.socketUrl, {
      autoConnect: false,
      reconnection: this.config.reconnect !== false,
      reconnectionDelay: this.config.reconnectMinDelayMs ?? 500,
      reconnectionDelayMax: this.config.reconnectMaxDelayMs ?? 10_000,
      ...(this.config.token ? { auth: { token: this.config.token } } : {}),
    });

    this.socket = socket;

    socket.on("connect", this.handleOpen);
    socket.on("disconnect", this.handleClose);
    socket.on("connect_error", this.handleError);
    socket.on("comment:error", this.handleError);
    socket.on("comments:initial", this.handleInitial);
    socket.on("comment:created", this.handleCreated);
    socket.on("comment:resolved", this.handleResolved);
    socket.on("comment:restored", this.handleRestored);
    socket.on("comment:deleted", this.handleDeleted);

    socket.connect();
  }

  disconnect() {
    if (!this.socket) {
      return;
    }

    this.socket.removeAllListeners();
    this.socket.disconnect();
    this.socket = null;
  }

  private handleOpen = () => {
    this.handlers.onOpen();
    this.subscribe();

    if (this.latestEventId) {
      this.sync();
    }
  };

  private handleClose = () => {
    this.handlers.onClose({ clean: false });
  };

  private handleError = (error: unknown) => {
    this.handlers.onError(error);
  };

  private handleInitial = (payload: unknown) => {
    this.handlers.onInitial(readComments(payload));
  };

  private handleCreated = (payload: unknown) => {
    this.rememberEvent(payload);
    this.handlers.onCreated(readComment(payload));
  };

  private handleResolved = (payload: unknown) => {
    this.rememberEvent(payload);
    this.handlers.onResolved(readComment(payload));
  };

  private handleRestored = (payload: unknown) => {
    this.rememberEvent(payload);
    this.handlers.onRestored(readComment(payload));
  };

  private handleDeleted = (payload: unknown) => {
    this.rememberEvent(payload);
    this.handlers.onDeleted(readDeleted(payload));
  };

  private subscribe() {
    this.socket?.emit("comment:subscribe", this.basePayload());
  }

  private sync() {
    this.socket?.emit(
      "comments:sync",
      {
        ...this.basePayload(),
        lastSeenEventId: this.latestEventId,
      },
      (response: unknown) => {
        if (!isRecord(response) || response.ok === false || !Array.isArray(response.events)) {
          return;
        }

        response.events.forEach((event) => this.applyMissedEvent(event));
      },
    );
  }

  private basePayload() {
    return {
      projectId: this.config.projectId,
      componentId: this.config.componentId,
      surfaceType: this.config.surfaceType,
      surfaceId: this.config.surfaceId,
      environment: this.config.environment,
    };
  }

  private rememberEvent(payload: unknown) {
    const result = readResult(payload);
    const eventId = result?.event?.id ?? result?.id;

    if (eventId) {
      this.latestEventId = eventId;
    }
  }

  private applyMissedEvent(event: unknown) {
    if (!isRecord(event) || typeof event.eventType !== "string") {
      return;
    }

    this.latestEventId = typeof event.id === "string" ? event.id : this.latestEventId;

    const payload = event.payload;

    switch (event.eventType as ServerEventName) {
      case "comment:created":
        this.handlers.onCreated(readComment(payload));
        break;
      case "comment:resolved":
        this.handlers.onResolved(readComment(payload));
        break;
      case "comment:restored":
        this.handlers.onRestored(readComment(payload));
        break;
      case "comment:deleted":
        this.handlers.onDeleted(readDeleted(payload));
        break;
      default:
        break;
    }
  }
}

function readResult(payload: unknown): ServerResult | null {
  return isRecord(payload) ? (payload as ServerResult) : null;
}

function readComments(payload: unknown) {
  const result = readResult(payload);
  const comments = result?.comments ?? result?.payload;

  if (Array.isArray(comments)) {
    return comments as Comment[];
  }

  if (isRecord(comments)) {
    const openComments = Array.isArray(comments.open) ? (comments.open as Comment[]) : [];
    const resolvedComments = Array.isArray(comments.resolved)
      ? (comments.resolved as Comment[])
      : [];

    return [...openComments, ...resolvedComments];
  }

  return [];
}

function readComment(payload: unknown) {
  const result = readResult(payload);

  if (isRecord(result?.comment)) {
    return result.comment as Comment;
  }

  if (isRecord(result?.payload) && isRecord(result.payload.comment)) {
    return result.payload.comment as Comment;
  }

  return payload as Comment;
}

function readDeleted(payload: unknown) {
  const result = readResult(payload);
  const deletedPayload = result?.payload ?? payload;

  if (isRecord(deletedPayload) && typeof deletedPayload.id === "string") {
    return deletedPayload as CommentDeletedPayload;
  }

  if (isRecord(deletedPayload) && isRecord(deletedPayload.comment)) {
    const comment = deletedPayload.comment as Comment;
    return { id: comment.id, comment };
  }

  const comment = readComment(payload);
  return { id: comment.id, comment };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
