export class CommandDispatcher {
  constructor(eventBus) {
    this._handlers = new Map();
    this._eventBus = eventBus;
  }

  register(commandType, handler) {
    this._handlers.set(commandType, handler);
  }

  dispatch(commandType, payload) {
    const handler = this._handlers.get(commandType);
    if (!handler) {
      return { ok: false, reason: `UNKNOWN_COMMAND:${commandType}` };
    }
    const result = handler(payload);
    this._eventBus.emit('COMMAND_EXECUTED', { commandType, payload, result });
    return result;
  }
}
