import { CommentApi, CommentApiError } from "./api.js";
import { EventEmitter } from "./events.js";
import { getCommentRoomId } from "./room.js";
import { CommentSocket } from "./socket.js";
import { getStoredAuthorName, setStoredAuthorName, validateAuthorName } from "./storage.js";
import type {
  Comment,
  CommentClient,
  CommentClientConfig,
  CommentClientEventHandler,
  CommentClientEventMap,
  CommentClientEventName,
  CommentSdkError,
  CreateCommentInput,
  CreateCommentResult,
} from "./types.js";

export function createCommentClient(config: CommentClientConfig): CommentClient {
  const client = new CommentClientImpl(config);
  return client;
}

class CommentClientImpl implements CommentClient {
  private readonly config: CommentClientConfig;
  private readonly api: CommentApi;
  private readonly events = new EventEmitter<CommentClientEventMap>();
  private readonly socket: CommentSocket;

  constructor(config: CommentClientConfig) {
    this.config = config;
    this.api = new CommentApi(config);
    this.socket = new CommentSocket(config, {
      onOpen: () => {
        this.events.emit("socket:connected", { roomId: this.roomId });
      },
      onClose: ({ clean }) => {
        this.emitError({
          code: "socket_disconnect",
          message: "Comment socket disconnected.",
        });
        this.events.emit("socket:disconnected", { roomId: this.roomId, clean });
      },
      onError: (error) => {
        this.emitError({
          code: "socket_error",
          message:
            error instanceof Error && error.message
              ? error.message
              : "Comment socket error.",
          cause: error,
        });
      },
      onInitial: (comments) => {
        this.events.emit("comments:initial", comments);
      },
      onCreated: (comment) => {
        this.events.emit("comment:created", comment);
      },
      onResolved: (comment) => {
        this.events.emit("comment:resolved", comment);
      },
      onRestored: (comment) => {
        this.events.emit("comment:restored", comment);
      },
      onDeleted: (payload) => {
        this.events.emit("comment:deleted", payload);
      },
    });
  }

  private get roomId() {
    return getCommentRoomId({
      projectId: this.config.projectId,
      componentId: this.config.componentId,
    });
  }

  connect() {
    this.socket.connect();
  }

  disconnect() {
    this.socket.disconnect();
  }

  async fetchComments() {
    try {
      return await this.api.fetchComments();
    } catch (error) {
      this.emitError(toSdkError(error));
      throw error;
    }
  }

  async createComment(input: CreateCommentInput): Promise<CreateCommentResult> {
    const authorName = input.authorName?.trim() || getStoredAuthorName();

    if (!authorName) {
      return { state: "NEED_AUTHOR_NAME" };
    }

    const validationError = validateAuthorName(authorName);

    if (validationError) {
      this.emitError({
        code: "author_name_invalid",
        message: validationError,
      });
      return { state: "NEED_AUTHOR_NAME" };
    }

    if (input.authorName) {
      setStoredAuthorName(input.authorName);
    }

    try {
      const comment = await this.api.createComment({
        message: input.message,
        authorName,
      });
      return { state: "SENT", comment };
    } catch (error) {
      this.emitError(toSdkError(error, "comment_create_failed"));
      throw error;
    }
  }

  async resolveComment(commentId: string) {
    try {
      const comment = await this.api.resolveComment(commentId, getStoredAuthorName());
      return comment;
    } catch (error) {
      this.emitError(toSdkError(error, "comment_resolve_failed"));
      throw error;
    }
  }

  async restoreComment(commentId: string) {
    try {
      const comment = await this.api.restoreComment(commentId, getStoredAuthorName());
      return comment;
    } catch (error) {
      this.emitError(toSdkError(error, "comment_restore_failed"));
      throw error;
    }
  }

  on<TEvent extends CommentClientEventName>(
    eventName: TEvent,
    callback: CommentClientEventHandler<TEvent>,
  ) {
    return this.events.on(eventName, callback);
  }

  private emitError(error: CommentSdkError) {
    this.events.emit("error", error);
  }
}

function toSdkError(error: unknown, fallbackCode: CommentSdkError["code"] = "api_error") {
  if (error instanceof CommentApiError) {
    return {
      code: error.code,
      message: error.message,
      cause: error.cause,
      status: error.status,
    };
  }

  if (error instanceof Error) {
    return {
      code: fallbackCode,
      message: error.message,
      cause: error,
    };
  }

  return {
    code: fallbackCode,
    message: "Unknown comment SDK error.",
    cause: error,
  };
}
