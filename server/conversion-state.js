const { randomUUID } = require('node:crypto');
const MAX_CONTENT_BYTES = 8 * 1024 * 1024;
const conflict = () => Object.assign(new Error('Conversion is running or no longer retryable.'), { code: 'CONVERSION_CONFLICT', status: 409 });
const invalid = () => Object.assign(new Error('Invalid converted content.'), { code: 'AI_INVALID_OUTPUT', status: 502 });
const text = value => typeof value === 'string' && value.trim().length > 0;

// Project only the learning-content contract. Older document conversions have no transcript.
function contentFor(materialId, value) {
  if (!value || (value.materialId !== undefined && value.materialId !== materialId) ||
      !text(value.language) || !text(value.plainText) || !Array.isArray(value.sections) || !value.sections.length ||
      !value.sections.every(s => s && text(s.sectionId) && text(s.title) && text(s.text)) ||
      new Set(value.sections.map(s => s.sectionId)).size !== value.sections.length ||
      (value.warnings !== undefined && (!Array.isArray(value.warnings) || !value.warnings.every(w => typeof w === 'string')))) throw invalid();
  const result = {
    materialId, language: value.language, plainText: value.plainText,
    sections: value.sections.map(({ sectionId, title, text }) => ({ sectionId, title, text })),
    warnings: value.warnings ? [...value.warnings] : [],
  };
  if (value.transcript !== undefined) {
    const transcript = value.transcript;
    if (!transcript || !text(transcript.text) || !Array.isArray(transcript.segments)) throw invalid();
    let previous = 0;
    const ids = new Set();
    const segments = transcript.segments.map(s => {
      if (!s || !text(s.segmentId) || ids.has(s.segmentId) || !text(s.text) ||
          !Number.isFinite(s.startSeconds) || !Number.isFinite(s.endSeconds) ||
          s.startSeconds < previous || s.endSeconds < s.startSeconds || s.endSeconds > 601) throw invalid();
      previous = s.startSeconds;
      ids.add(s.segmentId);
      return { segmentId: s.segmentId, startSeconds: s.startSeconds, endSeconds: s.endSeconds, text: s.text };
    });
    result.transcript = { text: transcript.text, segments };
  }
  if (Buffer.byteLength(JSON.stringify(result)) > MAX_CONTENT_BYTES) throw invalid();
  return result;
}

function claimFields(now, leaseMs) {
  return { conversionStatus: 'processing', processingAttemptId: randomUUID(),
    processingStartedAt: new Date(now).toISOString(), processingLeaseUntil: new Date(now + leaseMs).toISOString(), conversionErrorCode: null };
}
function claimable(m, now) {
  // Legacy processing rows with no lease require operator inspection, not blind takeover.
  return !!m && (['notStarted', 'failed'].includes(m.conversionStatus) ||
    (m.conversionStatus === 'processing' && typeof m.processingLeaseUntil === 'string' &&
      Number.isFinite(Date.parse(m.processingLeaseUntil)) && Date.parse(m.processingLeaseUntil) <= now));
}
function owns(m, token, now) {
  return !!m && typeof token === 'string' && !!token && m.conversionStatus === 'processing' &&
    m.processingAttemptId === token && Date.parse(m.processingLeaseUntil) > now;
}
function failureCode(error) {
  return typeof error?.code === 'string' && /^(AI_[A-Z_]{1,64}|CONVERSION_CONFLICT|NOT_FOUND|FILE_TOO_LARGE|UNSUPPORTED_FILE_TYPE|MEDIA_INVALID)$/.test(error.code) ? error.code : 'AI_SERVICE_ERROR';
}
function leaseMs() {
  const timeout = Number(process.env.AI_INTERNAL_TIMEOUT_MS || 190000);
  const lease = Number(process.env.MATERIAL_PROCESSING_LEASE_MS || timeout + 20000);
  if (!Number.isSafeInteger(timeout) || timeout <= 0 || timeout > 600000 ||
      !Number.isSafeInteger(lease) || lease < timeout + 10000 || lease > 660000) throw Error('Invalid conversion timeout or lease');
  return lease;
}
module.exports = { contentFor, claimFields, claimable, owns, failureCode, leaseMs, conflict };
