export { createCommentClient } from "./client.js";
export { getCommentRoomId } from "./room.js";
export {
  clearStoredAuthorName,
  getStoredAuthorName,
  setStoredAuthorName,
  validateAuthorName,
} from "./storage.js";
export type {
  Comment,
  CommentClient,
  CommentClientConfig,
  CommentClientEventHandler,
  CommentClientEventMap,
  CommentClientEventName,
  CommentDeletedPayload,
  CommentEnvironment,
  CommentSdkError,
  CommentStatus,
  CommentSurfaceType,
  CreateCommentInput,
  CreateCommentResult,
} from "./types.js";
