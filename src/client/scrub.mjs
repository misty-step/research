// One owner for error-text scrubbing: the browser runs it before a beacon leaves
// the page, and the Worker runs it again before anything reaches Sentry.
export function scrub(text, max = 300) {
  return String(text ?? '')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .replace(/(https?:\/\/[^\s?#'")]+)[?#][^\s'")]*/gi, '$1')
    .replace(
      /\b((?:api[_-]?)?key|token|access[_-]?token|secret|password|passwd|pwd|auth|authorization|session|sid|sig|signature|code|dsn)(\s*[=:]\s*)[^\s&,;'")]+/gi,
      '$1$2[redacted]',
    )
    .replace(/\b(bearer|basic)\s+[^\s,;'")]+/gi, '$1 [redacted]')
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[redacted]')
    .replace(/(?=[A-Za-z0-9_-]*\d)(?=[A-Za-z0-9_-]*[A-Za-z])[A-Za-z0-9_-]{20,}/g, '[redacted]')
    .replace(/[A-Za-z0-9_-]{32,}/g, '[redacted]')
    .replace(/\d{6,}/g, '[number]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
}
