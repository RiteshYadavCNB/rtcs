# RTCS Comment SDK

This repository contains the local comment SDK used by the Storybook component comment panel.

## Package

The SDK package is:

```txt
packages/comment-sdk
```

Package name:

```txt
@rtcs/comment-sdk
```

From this repo locally, the component library can consume it with:

```json
"@rtcs/comment-sdk": "file:/Users/riteshyadav/Dev/rtcs/packages/comment-sdk"
```

After this repository is pushed, devs can consume it directly from git with:

```json
"@rtcs/comment-sdk": "git+https://github.com/<org>/<repo>.git"
```

The repository root is the installable package. During a git install, npm runs
the root `prepare` script and builds the SDK from `packages/comment-sdk/src` into
`packages/comment-sdk/dist`.

## Responsibilities

The SDK owns:

- REST API calls
- Socket.IO connection
- realtime event subscription
- room generation
- author-name local storage
- author-name validation
- typed comment client API

Storybook owns only rendering, story metadata, and calling the SDK.

## Runtime Contract

Create a client with:

```ts
createCommentClient({
  projectId: "wanderon",
  componentId,
  surfaceType: "storybook",
  surfaceId,
  environment: "localhost",
  apiBaseUrl: "http://localhost:4000",
  socketUrl: "http://localhost:4000",
  token,
});
```

The SDK sends the configured token as:

- `Authorization: Bearer <token>` for REST
- `auth.token` for Socket.IO

The token can be either:

- the backend `PROJECT_TOKEN` for MVP deployment testing
- a signed JWT when the backend is configured with `JWT_SECRET`

## Server Integration

The SDK matches the `comment-sync-server` contract:

- `GET /api/comments` can return `{ comments: { open, resolved } }`; the SDK flattens this into `Comment[]`.
- Resolve and restore actions send `{ actorName }`.
- Socket.IO events handled by the SDK:
  - `comments:initial`
  - `comment:created`
  - `comment:resolved`
  - `comment:restored`
  - `comment:deleted`

Rooms are generated as:

```txt
${projectId}:component:${componentId}
```

## Storybook Integration Guide

Install the SDK in the Storybook project:

```json
"@rtcs/comment-sdk": "file:/Users/riteshyadav/Dev/rtcs/packages/comment-sdk"
```

Register a Storybook manager addon that imports the SDK only from manager-side
code. Storybook should own the panel, bell UI, story metadata, and name modal;
the SDK should own REST, Socket.IO, room generation, and author-name storage.

Each comment-enabled story must include:

```ts
parameters: {
  comments: {
    componentId: "components/search-filter",
    displayName: "Search Filter",
  },
}
```

Panel flow:

1. Read `context.parameters.comments?.componentId`.
2. If missing, show the disabled warning and do not create a client.
3. Create one SDK client for the current story and call `fetchComments()`.
4. Subscribe to `comments:initial`, `comment:created`, `comment:resolved`, `comment:restored`, and `comment:deleted`.
5. Call SDK actions for create, resolve, and restore.

Notification flow:

1. Read the Storybook story index in the manager.
2. Build one SDK client per unique `componentId`.
3. Use `comments:initial` and `fetchComments()` only to calculate unresolved counts.
4. Add an unread notification on every `comment:created` event.
5. Keep notifications in the Storybook project until the user opens them.
6. Remove deleted comments from unread notifications when `comment:deleted` arrives.

The SDK intentionally does not render notifications or sidebar markers. Those are
Storybook-manager responsibilities.

## Build

```sh
cd /Users/riteshyadav/Dev/rtcs
npm install
npm run build
```

The build emits ESM and type declarations into `packages/comment-sdk/dist`.

After rebuilding the SDK, refresh the component library dependency:

```sh
cd /Users/riteshyadav/Wanderon/wanderon-dev/wanderon-component-library
npm install
```

## Dependencies

- `socket.io-client` is required because the backend uses Socket.IO, not raw browser WebSocket.
- `typescript` builds the SDK.
