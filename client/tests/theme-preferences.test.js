import test from 'node:test'
import assert from 'node:assert/strict'
import { THEME_KEY, normalizeTheme, readTheme, writeTheme } from '../src/theme/preferences.js'

test('appearance accepts only system, light and dark', () => {
  for (const theme of ['system', 'light', 'dark']) assert.equal(normalizeTheme(theme), theme)
  for (const value of [null, undefined, '', 'DARK', 'invalid']) assert.equal(normalizeTheme(value), 'system')
})
test('appearance persists locally and rejects invalid persisted values', () => {
  const map = new Map(), storage = { getItem: key => map.get(key), setItem: (key, value) => map.set(key, value) }
  assert.equal(readTheme(storage), 'system')
  assert.equal(writeTheme(storage, 'dark'), 'dark')
  assert.equal(map.get(THEME_KEY), 'dark')
  assert.equal(readTheme(storage), 'dark')
  map.set(THEME_KEY, 'invalid')
  assert.equal(readTheme(storage), 'system')
})
test('appearance gracefully handles blocked local storage', () => {
  const storage = { getItem() { throw Error('blocked') }, setItem() { throw Error('blocked') } }
  assert.equal(readTheme(storage), 'system')
  assert.equal(writeTheme(storage, 'light'), 'light')
})
