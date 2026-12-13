import test from 'node:test';
import assert from 'node:assert/strict';
import { findHomeLocationAt, HOME_LOCATIONS } from './locations.js';

test('floor presses resolve a nearby beacon before becoming free-walk goals', () => {
    const projects = HOME_LOCATIONS.find(location => location.id === 'works');
    assert.equal(findHomeLocationAt(projects.position)?.id, 'works');
    assert.equal(findHomeLocationAt([projects.position[0] + 0.22, 0, projects.position[2]])?.id, 'works');
    assert.equal(findHomeLocationAt([projects.position[0] + 0.24, 0, projects.position[2]]), undefined);
});
