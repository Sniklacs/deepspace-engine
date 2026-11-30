// Browser shim for node:async_hooks in the capture bundle ONLY.
// alliance-transact (a server-side module) reaches the harness graph
// transitively through engine -> war/alliances; its AsyncLocalStorage
// use is inert on the surfaces this harness drives. The real app
// build never sees this file.
export class AsyncLocalStorage {
  getStore() {
    return undefined;
  }
  run(_store, fn) {
    return fn();
  }
  enterWith() {}
  disable() {}
  exit(fn) {
    return fn();
  }
}
export default { AsyncLocalStorage };
