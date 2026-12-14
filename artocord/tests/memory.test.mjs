import test from 'node:test';
import assert from 'node:assert/strict';
import {memorySnapshot} from '../native/memory.mjs';
test('aggregate only process kinds, preserving the difference between private and resident KiB',()=>{
 const tab={type:'Tab',pid:235,name:'secret',memory:{workingSetSize:500,privateBytes:250}};
 assert.deepEqual(memorySnapshot([tab,tab,{type:'GPU',memory:{workingSetSize:2}}]),[{name:'Tab',count:2,resident:1000,privateKiB:500},{name:'GPU',count:1,resident:2,privateKiB:null}]);
});
