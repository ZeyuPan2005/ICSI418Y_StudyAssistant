// Retryability comes from the latest authoritative server state, not a rejected request.
const reasons = {
  AI_BUSY: 'The conversion worker is busy.', AI_SERVICE_TIMEOUT: 'Conversion timed out.',
  AI_PROVIDER_UNAVAILABLE: 'A required media tool or AI provider is unavailable.',
  AI_SERVICE_UNAVAILABLE: 'The AI service is unavailable.',
  AI_CONVERSION_INVALID: 'The file or converted content could not be processed.',
  AI_INVALID_OUTPUT: 'The converted content was invalid.', AI_INVALID_RESPONSE: 'The AI service returned an invalid response.',
  FILE_TOO_LARGE: 'The file exceeds the configured processing limit.',
  UNSUPPORTED_FILE_TYPE: 'The media type is unsupported.'
}
export function realMaterialStatus(status, retryable, errorCode) {
  switch (status) {
    case 'ready': return { message: 'Ready for quiz generation.', error: false, canProcess: false }
    case 'notStarted': return { message: 'Process the uploaded material before generation.', error: false, canProcess: retryable !== false }
    case 'processing': return retryable === true ? { message: 'The previous conversion expired. Retry the stored material.', error: true, canProcess: true } : { message: 'Conversion is in progress. Refresh the page to check its status.', error: false, canProcess: false }
    case 'unusable': return { message: 'Material conversion failed. ' + (reasons[errorCode] ? reasons[errorCode] + ' ' : '') + (retryable === true ? 'Retry the stored material when the problem is resolved.' : 'Refresh the page or contact the course staff.'), error: true, canProcess: retryable === true }
    default: return { message: 'Material status is unknown. Refresh the page before trying again.', error: true, canProcess: false }
  }
}
