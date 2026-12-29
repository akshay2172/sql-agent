// Node.js 26 removed buffer.SlowBuffer. Some old dependencies
// (such as jsonwebtoken, through buffer-equal-constant-time) still read it.
import buffer = require('buffer');

const legacyBuffer = buffer as unknown as { SlowBuffer?: unknown };

if (typeof legacyBuffer.SlowBuffer !== 'function') {
  function SlowBuffer(size: number): Buffer {
    return Buffer.allocUnsafeSlow(size);
  }
  SlowBuffer.prototype = Buffer.prototype;
  legacyBuffer.SlowBuffer = SlowBuffer;
}
