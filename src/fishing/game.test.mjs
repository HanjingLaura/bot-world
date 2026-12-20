import { test } from 'node:test'
import assert from 'node:assert/strict'
import { act, advance, initialRound, radius, pointer, fishNames, BITE_WINDOW, REEL_WINDOW } from './game.ts'

const cast = (probability = 0, counts = []) => act(initialRound, counts, () => probability)
const pull = (r) => act(advance(r, r.wait), [])

// Stepping frames here tests the meter and the judge together.
function aim(round, offset) {
  while (round.phase === 'reel' && pointer(round) < round.center + offset) {
    round = advance(round, 16)
  }
  return act(round, [])
}

test('a perfect pull lands each species, including the rarest', () => {
  const IDs = new Set()
  for (let i = 0; i < 100; i++) {
    const round = cast(i / 100)
    const result = aim(pull(round), 0)
    assert.equal(result.phase, 'landed')
    assert.equal(result.perfect, true)
    assert.equal(result.isNew, true)
    assert.equal(result.fish, round.fish)
    IDs.add(result.fish)
  }
  assert.equal(IDs.size, fishNames.length)
})

test('two green hits land a fish and a recast clears previous hits', () => {
  const r = pull(cast(0.1, Array(fishNames.length).fill(1)))
  const green = radius(r.fish) * 0.6
  const first = aim(r, green)
  assert.equal(first.phase, 'reel')
  assert.equal(first.hits, 1)
  const second = aim(first, green)
  assert.equal(second.phase, 'landed')
  assert.equal(second.perfect, false)
  assert.equal(second.isNew, false)
  const again = act(second, [])
  assert.equal(again.phase, 'cast')
  assert.equal(again.hits, 0)
})

test('one miss is recoverable, two lose the catch', () => {
  const fish = pull(cast(0.95))
  const miss = act(advance(fish, 215), [])
  assert.equal(miss.phase, 'reel')
  assert.equal(miss.misses, 1)
  assert.equal(aim(miss, 0).phase, 'landed')
  assert.equal(act(advance(miss, 215), []).phase, 'lost')
})

test('ignore double taps, reject early hooks, and enforce both deadlines', () => {
  const r = cast()
  assert.equal(act(advance(r, 120), []).phase, 'cast')
  assert.equal(act(advance(r, 700), []).phase, 'lost')
  const bite = advance(r, r.wait)
  assert.equal(bite.phase, 'bite')
  assert.equal(advance(bite, BITE_WINDOW).phase, 'lost')
  const reel = act(bite, [])
  assert.strictEqual(act(reel, []), reel)
  assert.equal(advance(reel, REEL_WINDOW).phase, 'lost')
})
