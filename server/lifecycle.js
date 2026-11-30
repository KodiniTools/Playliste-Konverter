'use strict'

/** Sessions beenden und aufräumen (Abbruch, Download, Alter). */
const fsp = require('fs/promises')
const path = require('path')
const { TEMP_DIR, SESSION_MAX_AGE } = require('./config')
const { sessions, cancelledIds, sessionDirPath } = require('./sessions')
const { dequeue } = require('./queue')

async function removeSession(sessionId) {
  const session = sessions.get(sessionId)
  if (session) session.cancelled = true
  // procs: Stille-Analyse und Track-Encoder (laufen parallel)
  for (const proc of [session?.decoder, session?.proc, ...(session?.procs ?? [])]) {
    if (!proc) continue
    try {
      proc.kill('SIGKILL')
    } catch {
      /* ignore */
    }
  }
  sessions.delete(sessionId)
  dequeue(sessionId)
  await fsp.rm(sessionDirPath(sessionId), { recursive: true, force: true }).catch(() => {})
}

// Notbremse für laufende Jobs, falls der Watchdog abgeschaltet ist (B5)
const ACTIVE_MAX_AGE = 12 * 60 * 60 * 1000

/**
 * Darf eine Session beim periodischen Aufräumen entfernt werden?
 * Aktivität = letzter Upload, Start oder Ende der Konvertierung (updatedAt).
 * Wartende oder laufende Konvertierungen bleiben erhalten (B5).
 */
function isExpired(session, now, maxAge = SESSION_MAX_AGE) {
  const last = session.updatedAt || session.createdAt || 0
  if (session.status === 'queued' || session.status === 'converting') {
    return now - last > ACTIVE_MAX_AGE
  }
  return now - last > maxAge
}

/** Periodischer Cleanup: Sessions ohne Aktivität seit > 1 h entfernen. */
async function periodicCleanup() {
  const now = Date.now()
  for (const [id, cancelledAt] of cancelledIds) {
    if (now - cancelledAt > SESSION_MAX_AGE) cancelledIds.delete(id)
  }
  for (const [id, session] of sessions) {
    if (isExpired(session, now)) await removeSession(id)
  }
  // Verwaiste Verzeichnisse (z. B. nach Neustart) ebenfalls entfernen.
  try {
    const dirs = await fsp.readdir(TEMP_DIR, { withFileTypes: true })
    for (const d of dirs) {
      if (!d.isDirectory()) continue
      if (sessions.has(d.name)) continue
      const full = path.join(TEMP_DIR, d.name)
      try {
        const stat = await fsp.stat(full)
        if (now - stat.mtimeMs > SESSION_MAX_AGE) {
          await fsp.rm(full, { recursive: true, force: true })
        }
      } catch {
        /* ignore */
      }
    }
  } catch {
    /* ignore */
  }
}

module.exports = { removeSession, periodicCleanup, isExpired, ACTIVE_MAX_AGE }
