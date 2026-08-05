// Income/expense categories. Sub-categories are modeled with parentCategoryId
// pointing at another Category of the same `type`.
import mongoose from 'mongoose';
import { CATEGORY_TYPES } from '@finances/shared';
import { serializePlugin } from './plugins.js';

const categorySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: CATEGORY_TYPES, required: true },
    parentCategoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: null },
    color: { type: String },
    icon: { type: String },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// A user can't have two categories with the same name+type at the same level.
categorySchema.index({ userId: 1, type: 1, name: 1, parentCategoryId: 1 }, { unique: true });

categorySchema.plugin(serializePlugin);

export const Category = mongoose.model('Category', categorySchema);
export default Category;
