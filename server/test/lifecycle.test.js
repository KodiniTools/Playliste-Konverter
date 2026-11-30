'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const os = require('os')
const path = require('path')

// Eigener Temp-Ordner, bevor config.js geladen wird
process.env.TEMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'plk-life-'))
const { SESSION_MAX_AGE } = require('../config')
const { sessions } = require('../sessions')
const { isExpired, periodicCleanup, ACTIVE_MAX_AGE } = require('../lifecycle')

test.after(() => fs.rmSync(process.env.TEMP_DIR, { recursive: true, force: true }))

const HOUR = SESSION_MAX_AGE

test('B5: laufende oder wartende Konvertierung wird nach 1 h nicht entfernt', () => {
  const now = Date.now()
  const old = now - HOUR - 1000
  assert.equal(isExpired({ status: 'converting', updatedAt: old }, now), false)
  assert.equal(isExpired({ status: 'queued', updatedAt: old }, now), false)
  // abgeschlossene oder liegengebliebene Sessions schon
  assert.equal(isExpired({ status: 'done', updatedAt: old }, now), true)
  assert.equal(isExpired({ status: 'uploading', updatedAt: old }, now), true)
  assert.equal(isExpired({ status: 'done', updatedAt: now - 1000 }, now), false)
  // Notbremse, falls ein Job nie endet
  assert.equal(isExpired({ status: 'converting', updatedAt: now - ACTIVE_MAX_AGE - 1 }, now), true)
  // ohne updatedAt zählt createdAt
  assert.equal(isExpired({ status: 'done', createdAt: old }, now), true)
})

test('B5: periodicCleanup lässt laufende Sessions stehen', async () => {
  const old = Date.now() - HOUR - 1000
  const running = 'a'.repeat(32)
  const finished = 'b'.repeat(32)
  sessions.set(running, { status: 'converting', createdAt: old, updatedAt: old })
  sessions.set(finished, { status: 'done', createdAt: old, updatedAt: old })
  await periodicCleanup()
  assert.equal(sessions.has(running), true)
  assert.equal(sessions.has(finished), false)
  sessions.delete(running)
})
