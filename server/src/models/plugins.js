// Shared Mongoose plugin: clean JSON output for the API.
// - exposes `id` instead of `_id`, drops `__v`
// - converts Decimal128 money fields to plain numbers so the client never has
//   to know about BSON types (storage stays exact; this is display-only)
import mongoose from 'mongoose';

const { Decimal128 } = mongoose.Types;

function convert(value) {
  if (value instanceof Decimal128) return Number(value.toString());
  if (Array.isArray(value)) return value.map(convert);
  if (value && typeof value === 'object') {
    for (const k of Object.keys(value)) value[k] = convert(value[k]);
  }
  return value;
}

export function serializePlugin(schema) {
  schema.set('toJSON', {
    virtuals: true,
    versionKey: false,
    transform(_doc, ret) {
      ret.id = ret._id?.toString?.() ?? ret._id;
      delete ret._id;
      return convert(ret);
    },
  });
}

export default serializePlugin;
