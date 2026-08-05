// Keyword/regex rules that auto-assign a category to imported or manual
// transactions by matching against merchant/note (Phase 6). Higher `priority`
// wins when multiple rules match.
import mongoose from 'mongoose';
import { CATEGORIZATION_MATCH_TYPES } from '@finances/shared';
import { serializePlugin } from './plugins.js';

const categorizationRuleSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    matchType: { type: String, enum: CATEGORIZATION_MATCH_TYPES, default: 'contains' },
    pattern: { type: String, required: true, trim: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    priority: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

categorizationRuleSchema.plugin(serializePlugin);

export const CategorizationRule = mongoose.model('CategorizationRule', categorizationRuleSchema);
export default CategorizationRule;
