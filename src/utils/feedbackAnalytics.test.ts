import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampStarRating,
  computeRecordAverageRating,
  validateAndNormalizeFeedbackInput,
  computeFeedbackSummary,
  sanitizePollPopupConfig,
} from './feedbackAnalytics';

test('clampStarRating bounds values cleanly between 0 and 5', () => {
  assert.equal(clampStarRating(5), 5);
  assert.equal(clampStarRating(9), 5);
  assert.equal(clampStarRating(-2), 0);
  assert.equal(clampStarRating('4'), 4);
  assert.equal(clampStarRating(undefined), 0);
});

test('validateAndNormalizeFeedbackInput rejects submission with zero ratings', () => {
  const res = validateAndNormalizeFeedbackInput({
    designRating: 0,
    navigationRating: 0,
    speedRating: 0,
    mobileRating: 0,
    overallRating: 0,
    suggestion: 'छान आहे',
  });
  assert.equal(res.valid, false);
  assert.ok(res.error);
});

test('validateAndNormalizeFeedbackInput normalizes partial ratings and trims suggestion safely', () => {
  const res = validateAndNormalizeFeedbackInput({
    ratings: { design: 5, navigation: 4, speed: 0, mobile: 5, overall: 5 },
    suggestion: '   वेबसाइट अतिशय सुंदर आणि उपयुक्त आहे.   ',
    pagePath: '/membership',
    deviceType: 'mobile',
    pollVersion: 2,
    pollTitle: 'नवीन पोल',
  });
  assert.equal(res.valid, true);
  assert.ok(res.record);
  assert.equal(res.record.designRating, 5);
  assert.equal(res.record.navigationRating, 4);
  assert.equal(res.record.speedRating, 0);
  assert.equal(res.record.averageRating, 4.75);
  assert.equal(res.record.suggestion, 'वेबसाइट अतिशय सुंदर आणि उपयुक्त आहे.');
  assert.equal(res.record.pagePath, '/membership');
  assert.equal(res.record.deviceType, 'mobile');
  assert.equal(res.record.pollVersion, 2);
  assert.equal(res.record.pollTitle, 'नवीन पोल');
});

test('computeFeedbackSummary aggregates overall average, per-criterion averages, and star distribution', () => {
  const r1 = validateAndNormalizeFeedbackInput({
    designRating: 5,
    navigationRating: 4,
    speedRating: 5,
    mobileRating: 4,
    overallRating: 5,
    suggestion: 'अतिशय उत्तम',
  }).record!;
  const r2 = validateAndNormalizeFeedbackInput({
    designRating: 3,
    navigationRating: 4,
    speedRating: 3,
    mobileRating: 4,
    overallRating: 4,
    suggestion: '',
  }).record!;

  assert.equal(computeRecordAverageRating(r1), 4.6);
  const summary = computeFeedbackSummary([r1, r2]);
  assert.equal(summary.totalResponses, 2);
  assert.equal(summary.withSuggestionsCount, 1);
  assert.equal(summary.overallAverage, 4.1);
  assert.equal(summary.criteria.find((c) => c.key === 'design')?.average, 4);
  assert.equal(summary.criteria.find((c) => c.key === 'navigation')?.average, 4);
  assert.equal(summary.criteria.find((c) => c.key === 'overall')?.average, 4.5);
  assert.equal(summary.starDistribution[5], 1);
  assert.equal(summary.starDistribution[4], 1);
});

test('sanitizePollPopupConfig ensures at least one question stays enabled and preserves custom questions', () => {
  const cfg = sanitizePollPopupConfig({
    enabled: false,
    pollVersion: 3,
    title: '  मासिक दैनंदिनी सर्वेक्षण  ',
    criteria: [
      { key: 'design', enabled: false, labelMr: 'बंद प्रश्न' },
      { key: 'navigation', enabled: false, labelMr: 'बंद प्रश्न 2' },
      { key: 'speed', enabled: false, labelMr: 'बंद प्रश्न 3' },
      { key: 'mobile', enabled: false, labelMr: 'बंद प्रश्न 4' },
      { key: 'overall', enabled: false, labelMr: 'बंद प्रश्न 5' },
    ],
  });
  assert.equal(cfg.enabled, false);
  assert.equal(cfg.pollVersion, 3);
  assert.equal(cfg.title, 'मासिक दैनंदिनी सर्वेक्षण');
  // Fallback enables slot 0 if all disabled
  assert.equal(cfg.criteria.some((c) => c.enabled), true);

  const customCfg = sanitizePollPopupConfig({
    enabled: true,
    pollVersion: 4,
    title: 'अधिवेशन पोल',
    criteria: [
      { key: 'design', enabled: true, labelMr: 'पुणे अधिवेशनासाठी आपली पसंती किती?', shortLabelMr: 'पुणे पसंती' },
      { key: 'navigation', enabled: false, labelMr: 'निरोप' },
    ],
  });
  const sum = computeFeedbackSummary([], customCfg.criteria);
  assert.equal(sum.criteria[0].labelMr, 'पुणे अधिवेशनासाठी आपली पसंती किती?');
  assert.equal(sum.criteria[0].shortLabelMr, 'पुणे पसंती');
  assert.equal(sum.criteria[1].enabled, false);
});
