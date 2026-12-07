'use strict'

// In-memory replacement for console-files

const entries = []

const format = args => args
  .map(arg => (arg instanceof Error ? `${arg.name}: ${arg.message}` : typeof arg === 'string' ? arg : JSON.stringify(arg)))
  .join(' ')

module.exports = {
  log (...args) {
    entries.push({ level: 'log', line: format(args) })
  },
  error (...args) {
    entries.push({ level: 'error', line: format(args) })
  },
  entries,
  lines (level) {
    return entries.filter(entry => !level || entry.level === level).map(entry => entry.line)
  },
  find (pattern, level) {
    return module.exports.lines(level).find(line => pattern.test(line))
  },
  reset () {
    entries.length = 0
  }
}
