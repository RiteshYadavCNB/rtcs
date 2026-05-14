type EventMap = Record<string, unknown>;

export class EventEmitter<TEvents extends EventMap> {
  private readonly handlers = new Map<keyof TEvents, Set<(payload: never) => void>>();

  on<TEvent extends keyof TEvents>(
    eventName: TEvent,
    callback: (payload: TEvents[TEvent]) => void,
  ) {
    const handlers = this.handlers.get(eventName) ?? new Set<(payload: never) => void>();
    handlers.add(callback as (payload: never) => void);
    this.handlers.set(eventName, handlers);

    return () => {
      handlers.delete(callback as (payload: never) => void);
      if (handlers.size === 0) {
        this.handlers.delete(eventName);
      }
    };
  }

  emit<TEvent extends keyof TEvents>(eventName: TEvent, payload: TEvents[TEvent]) {
    this.handlers.get(eventName)?.forEach((callback) => {
      callback(payload as never);
    });
  }

  clear() {
    this.handlers.clear();
  }
}
