const text = value => typeof value === 'string' && value.trim().length > 0
export function formatTimestamp(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0 || seconds > 601) return null
  const ms = Math.round(seconds * 1000)
  const pad = (value, length = 2) => String(value).padStart(length, '0')
  return `${pad(Math.floor(ms / 60000))}:${pad(Math.floor(ms / 1000) % 60)}.${pad(ms % 1000, 3)}`
}
export function lectureContentView(content) {
  if (!content || !text(content.language) || !text(content.plainText) || !Array.isArray(content.sections) || !content.sections.length || !content.sections.every(s => s && text(s.sectionId) && text(s.title) && text(s.text)) || new Set(content.sections.map(s=>s.sectionId)).size !== content.sections.length) return null
  const view = { language: content.language, plainText: content.plainText, sections: content.sections.map(({sectionId,title,text})=>({sectionId,title,text})), warnings: Array.isArray(content.warnings) ? content.warnings.filter(w => typeof w === 'string') : [], transcript: null }
  if (content.transcript !== undefined) {
    const transcript = content.transcript
    if (!transcript || !text(transcript.text) || !Array.isArray(transcript.segments)) return null
    let previous = 0; const ids = new Set()
    const segments = []
    for (const segment of transcript.segments) {
      if (!segment || !text(segment.segmentId) || ids.has(segment.segmentId) || !text(segment.text)) return null
      const start = formatTimestamp(segment.startSeconds), end = formatTimestamp(segment.endSeconds)
      if (start === null || end === null || segment.startSeconds < previous || segment.endSeconds < segment.startSeconds) return null
      previous = segment.startSeconds; ids.add(segment.segmentId)
      segments.push({ segmentId: segment.segmentId, label: `${start} – ${end}`, text: segment.text })
    }
    view.transcript = { text: transcript.text, segments }
  }
  return view
}
