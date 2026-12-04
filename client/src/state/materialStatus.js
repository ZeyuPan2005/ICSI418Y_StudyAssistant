// Real conversion state is authoritative; failed conversion is not retryable in the current backend.
export function realMaterialStatus(status) {
  switch (status) {
    case 'ready': return { message: 'Ready for quiz generation.', error: false, canProcess: false }
    case 'notStarted': return { message: 'Process the uploaded material before generation.', error: false, canProcess: true }
    case 'processing': return { message: 'Conversion is in progress. Refresh the page to check its status.', error: false, canProcess: false }
    case 'unusable': return { message: 'Material conversion failed. Upload a new file or contact the course staff. This conversion cannot be retried yet.', error: true, canProcess: false }
    default: return { message: 'Material status is unknown. Refresh the page before trying again.', error: true, canProcess: false }
  }
}
