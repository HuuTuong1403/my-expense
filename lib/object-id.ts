// Ids of rows are made on the device, so that sending a row twice does not create
// it twice. Written here instead of importing bson, which is not meant for the browser.

const COUNTER_LIMIT = 0x1000000;

function randomHex(bytes: number): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

let device: string | undefined;
// Starts in the lower half, so that it does not wrap around while a page is open.
let counter = 0;

/**
 * A MongoDB ObjectId: seconds, 5 random bytes, a counter. Rows are ordered by id,
 * so a new one comes after `last` even when this device's clock is behind.
 */
export function newObjectId(now: number = Date.now(), last?: string): string {
  if (device === undefined) {
    device = randomHex(5);
    counter = parseInt(randomHex(3), 16) >> 1;
  }
  counter = (counter + 1) % COUNTER_LIMIT;
  const tail = device + counter.toString(16).padStart(6, "0");
  const at = (seconds: number) =>
    Math.min(seconds, 0xffffffff).toString(16).padStart(8, "0") + tail;
  const id = at(Math.floor(now / 1000));
  return last === undefined || id > last.toLowerCase()
    ? id
    : at(parseInt(last.slice(0, 8), 16) + 1);
}
