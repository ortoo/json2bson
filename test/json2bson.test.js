const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const indexPath = require.resolve('../index.js');

const objectIdHex = '507f1f77bcf86cd799439011';
const timestamp = '2016-09-22T17:20:08.743Z';

// json2bson requires 'bson' by name, so point that name at each bson copy in turn.
function loadWithBson(bsonAlias) {
  const resolveFilename = Module._resolveFilename;
  Module._resolveFilename = function (request, ...args) {
    return resolveFilename.call(this, request === 'bson' ? bsonAlias : request, ...args);
  };

  delete require.cache[indexPath];
  try {
    return require(indexPath);
  } finally {
    Module._resolveFilename = resolveFilename;
  }
}

describe('json2bson', () => {
  Object.entries({ bson6: 'bson 6', bson7: 'bson 7' }).forEach(([bsonAlias, label]) => {
    describe(`with ${label}`, () => {
      const { ObjectId, serialize } = require(bsonAlias);
      let jsonToBson;

      beforeEach(() => {
        jsonToBson = loadWithBson(bsonAlias);
      });

      afterEach(() => {
        delete require.cache[indexPath];
      });

      describe('when a value is a 24 character hex string', () => {
        it('converts it to an ObjectId from the same bson copy', () => {
          const { _id } = jsonToBson({ _id: objectIdHex });
          assert.ok(_id instanceof ObjectId);
        });

        it('keeps the id value', () => {
          const { _id } = jsonToBson({ _id: objectIdHex });
          assert.equal(_id.toHexString(), objectIdHex);
        });
      });

      describe('when a value is an ISO timestamp', () => {
        it('converts it to a Date', () => {
          const { createdAt } = jsonToBson({ createdAt: timestamp });
          assert.deepEqual(createdAt, new Date(timestamp));
        });
      });

      describe('when values are nested in objects and arrays', () => {
        it('converts every level', () => {
          const result = jsonToBson({ $or: [{ owner: objectIdHex }, { owner: { $in: [objectIdHex] } }] });
          assert.ok(result.$or[0].owner instanceof ObjectId);
          assert.ok(result.$or[1].owner.$in[0] instanceof ObjectId);
        });

        it('keeps arrays as arrays', () => {
          assert.ok(Array.isArray(jsonToBson({ ids: [objectIdHex] }).ids));
        });
      });

      describe('when a value is any other string, number or boolean', () => {
        it('leaves it unchanged', () => {
          const input = { name: 'plain', short: 'abc123', count: 3, flag: false };
          assert.deepEqual(jsonToBson(input), input);
        });
      });

      describe('when the result is serialized', () => {
        it('produces the same bytes under bson 6 and bson 7', () => {
          const input = { _id: objectIdHex, createdAt: timestamp, tags: [objectIdHex, 'x'] };
          const bytes = Buffer.from(serialize(jsonToBson(input))).toString('hex');
          const reference = require('bson6');
          const referenceBytes = Buffer.from(
            reference.serialize(loadWithBson('bson6')(input))
          ).toString('hex');
          assert.equal(bytes, referenceBytes);
        });
      });
    });
  });
});
