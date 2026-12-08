import mongoose from 'mongoose';

/**
 * The server offered this survey to this user (schedule and audience matched at that
 * moment). A response is accepted only for a survey that was offered, so a known id
 * cannot be answered from outside the targeted audience.
 */
const surveyOfferSchema = new mongoose.Schema({
  surveyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Survey', required: true },
  userId: { type: String, required: true },
  placement: { type: String, required: true },
  offeredAt: { type: Date, required: true },
});

surveyOfferSchema.index({ surveyId: 1, userId: 1 }, { unique: true });
surveyOfferSchema.index({ offeredAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export const SurveyOffer =
  mongoose.models.SurveyOffer || mongoose.model('SurveyOffer', surveyOfferSchema);
