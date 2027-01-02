import type { PubSubClient } from "@ably/pubsub-device";
import {
  FetchRequest,
  RealtimePresence,
  WebSocketTransport,
  createClient,
} from "@ably/pubsub-device/modular";

// Only the parts of Ably that the group sheet uses. Load this file with
// import(): it is of no use on a page without a permit. Newer accounts refuse the
// old "ably" package (error 40168): browsers need this one.

interface AblyOptions {
  clientId: string;
  /** Called at every connect, and before the token in use runs out. */
  getToken: () => Promise<string>;
}

export function createAblyClient({ clientId, getToken }: AblyOptions): PubSubClient {
  return createClient({
    plugins: { WebSocketTransport, FetchRequest, RealtimePresence },
    clientId,
    authCallback: (_params, callback) => {
      getToken().then(
        (token) => callback(null, token),
        () => callback("NO_TOKEN", null),
      );
    },
    // It would close on "beforeunload", also when the person then stays on the page.
    closeOnUnload: false,
    // Its messages may quote the channel, and there is always the regular refetch.
    logLevel: 0,
  });
}
