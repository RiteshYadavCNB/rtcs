export function getCommentRoomId({
  projectId,
  componentId,
}: {
  projectId: string;
  componentId: string;
}) {
  return `${projectId}:component:${componentId}`;
}
