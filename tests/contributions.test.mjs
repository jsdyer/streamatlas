import test from 'node:test';
import assert from 'node:assert/strict';
import {contribution} from '../web/radio-contributions/model.mjs';

test('A dollar above the threshold triggers the base and half a cent',()=>{
  assert.equal(contribution(0).total,0);
  assert.equal(contribution(1250000).total,0);
  assert.deepEqual(contribution(1250001),{
    excess:1,total:1000.005,community:150.00075,directed:450.00225,remaining:400.002
  });
});
test('The two minimum allocations leave 40 percent for eligible projects',()=>{
  assert.deepEqual(contribution(5000000),{
    excess:3750000,total:19750,community:2962.5,directed:8887.5,remaining:7900
  });
  assert.equal(contribution(5100000).total,20250);
  assert.equal(contribution(1000000000).total,4994750);
});
test('Reject out-of-range or non-whole revenue',()=>{
  for(const input of [-1,0.01,NaN,Infinity,1000000001,'5000000']) assert.equal(contribution(input),null);
});
