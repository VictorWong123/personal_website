import assert from 'node:assert/strict';
import test from 'node:test';
import { getReducedMotionSampleTime } from './animationPose.js';

test('reduced motion samples completed one-shot poses', () => {
    assert.equal(getReducedMotionSampleTime('sit', 1.4), 1.4);
    assert.equal(getReducedMotionSampleTime('stand', 0.9), 0.9);
    assert.equal(getReducedMotionSampleTime('arrive', 2), 2);
});

test('reduced motion holds looping actions at a deterministic first frame', () => {
    assert.equal(getReducedMotionSampleTime('idle', 4), 0);
    assert.equal(getReducedMotionSampleTime('run', 0.8), 0);
});
