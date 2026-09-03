import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { requireEnv, optionalEnv, hasEnv } from '../env'

const KEY = '__ENV_TEST_KEY__'

describe('env helpers', () => {
  beforeEach(() => {
    delete process.env[KEY]
  })
  afterEach(() => {
    delete process.env[KEY]
  })

  it('requireEnv returns the value when set', () => {
    process.env[KEY] = 'value'
    expect(requireEnv(KEY)).toBe('value')
  })

  it('requireEnv throws with the variable name and hint when missing', () => {
    expect(() => requireEnv(KEY, 'needed for X')).toThrowError(
      /__ENV_TEST_KEY__ — needed for X/
    )
  })

  it('requireEnv treats an empty string as missing', () => {
    process.env[KEY] = ''
    expect(() => requireEnv(KEY)).toThrow()
  })

  it('optionalEnv returns the value or undefined', () => {
    expect(optionalEnv(KEY)).toBeUndefined()
    process.env[KEY] = 'v'
    expect(optionalEnv(KEY)).toBe('v')
  })

  it('hasEnv reflects presence', () => {
    expect(hasEnv(KEY)).toBe(false)
    process.env[KEY] = 'v'
    expect(hasEnv(KEY)).toBe(true)
  })
})
