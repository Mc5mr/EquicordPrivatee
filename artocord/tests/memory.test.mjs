import test from 'node:test';
import assert from 'node:assert/strict';
import {memorySnapshot} from '../native/memory.mjs';
test('aggregate only process kinds, preserving the difference between private and resident KiB',()=>{
 const tab={type:'Tab',pid:235,name:'secret',memory:{workingSetSize:500,privateBytes:250}};
 assert.deepEqual(memorySnapshot([tab,tab,{type:'GPU',memory:{workingSetSize:2}}]),[{name:'Tab',count:2,resident:1000,privateKiB:500},{name:'GPU',count:1,resident:2,privateKiB:null}]);
});
import {summarizeAllocations} from '../native/allocation-report.mjs';
test('sample only attributable plugin bytes, deduplicate nested stacks and exclude unrelated frames',()=>{
 const frame=(col,bytes,children=[],url='kyvecord-plugins.js')=>({callFrame:{url,lineNumber:1,columnNumber:col},selfSize:bytes,children});
 const result=summarizeAllocations(frame(0,0,[frame(1,1024,[frame(8,400),frame(30,400)]),frame(8,8192,[],'other.js'),frame(13,256)]),{lines:[0,500],ranges:[[501,507,'A'],[507,513,'B']]});
 assert.deepEqual(result,{plugins:[{name:'A',bytes:1424},{name:'B',bytes:400}],assigned:1824,all:10272});
});
