export type CommentStatus = "open" | "resolved";

export type CommentEnvironment = "localhost" | "preview" | "production";

export type CommentSurfaceType = "storybook" | "webpage" | "figma";

export type Comment = {
  id: string;

  projectId: string;
  componentId: string;

  surfaceType: CommentSurfaceType;
  surfaceId?: string;

  environment: CommentEnvironment;

  message: string;
  authorName: string;

  status: CommentStatus;

  resolvedAt?: string | null;
  resolvedBy?: string | null;
  deleteAfter?: string | null;

  createdAt: string;
  updatedAt: string;
};

export type CreateCommentInput = {
  message: string;
  authorName?: string;
};

export type NeedAuthorNameResult = {
  state: "NEED_AUTHOR_NAME";
};

export type SentCommentResult = {
  state: "SENT";
  comment: Comment;
};

export type CreateCommentResult = NeedAuthorNameResult | SentCommentResult;

export type CommentClientConfig = {
  projectId: string;
  componentId: string;
  surfaceType: CommentSurfaceType;
  surfaceId?: string;
  environment: CommentEnvironment;
  apiBaseUrl: string;
  socketUrl: string;
  /**
   * Auth token sent to the comment server. This may be the MVP PROJECT_TOKEN or
   * a JWT when the backend is configured for project-scoped JWT auth.
   */
  token?: string;
  reconnect?: boolean;
  reconnectMinDelayMs?: number;
  reconnectMaxDelayMs?: number;
  fetchImpl?: typeof fetch;
  WebSocketImpl?: typeof WebSocket;
};

export type CommentDeletedPayload = {
  id: string;
  comment?: Comment;
};

export type CommentSdkErrorCode =
  | "socket_disconnect"
  | "unauthorized"
  | "comment_create_failed"
  | "comment_restore_failed"
  | "comment_resolve_failed"
  | "comment_deleted"
  | "api_error"
  | "socket_error"
  | "author_name_invalid";

export type CommentSdkError = {
  code: CommentSdkErrorCode;
  message: string;
  cause?: unknown | undefined;
  status?: number | undefined;
};

export type CommentClientEventMap = {
  "comments:initial": Comment[];
  "comment:created": Comment;
  "comment:resolved": Comment;
  "comment:restored": Comment;
  "comment:deleted": CommentDeletedPayload;
  "socket:connected": { roomId: string };
  "socket:disconnected": { roomId: string; clean: boolean };
  error: CommentSdkError;
};

export type CommentClientEventName = keyof CommentClientEventMap;

export type CommentClientEventHandler<TEvent extends CommentClientEventName> = (
  payload: CommentClientEventMap[TEvent],
) => void;

export type Unsubscribe = () => void;

export type CommentClient = {
  connect(): void;
  disconnect(): void;
  fetchComments(): Promise<Comment[]>;
  createComment(input: CreateCommentInput): Promise<CreateCommentResult>;
  resolveComment(commentId: string): Promise<Comment>;
  restoreComment(commentId: string): Promise<Comment>;
  on<TEvent extends CommentClientEventName>(
    eventName: TEvent,
    callback: CommentClientEventHandler<TEvent>,
  ): Unsubscribe;
};
