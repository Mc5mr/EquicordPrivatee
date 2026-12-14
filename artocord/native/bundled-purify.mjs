/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {inflateSync} from 'node:zlib';

// Offsets are specific to the exact 158 StereoHub archive already shipped in
// artocord.asar. Only read its eight voice-replacement resources as data.
// Do not launch the legacy installer, accept external paths or unpack its code.
const packageLength=26557613;
const packageHash='83ff876568ade0a9c5af3fcd8d94c968f262dd57630521f29e8772e39678c98f';
const members=new Map([
 ['discord_voice.node',[14294744,6006011]],
 ['gpu_encoder_helper.exe',[20300755,351591]],
 ['index.js',[20652346,15030]],
 ['manifest.json',[20667376,142]],
 ['mediapipe.dll',[20667518,3549095]],
 ['package.json',[24216613,33]],
 ['selfie_segmentation.tflite',[24217192,211248]],
 ['selfie_segmentation_landscape.tflite',[24428440,210364]]
]);

export function bundledPurify(coreDirectory,read=fs.readFileSync){
 const file=join(coreDirectory,'tools','ProdHallowStereo','StereoHub.exe');
 const bytes=read(file);
 if(bytes.length!==packageLength||createHash('sha256').update(bytes).digest('hex')!==packageHash)
  throw Error('حزمة الستيريو المدمجة غير مطابقة. لم تتغير ملفات الصوت.');
 // Inflate one member at a time, with bounds from the signed manifest.
 return (name,size)=>{
  const entry=members.get(name);
  if(!entry)throw Error('ملف غير معروف في حزمة الستيريو.');
  const [offset,length]=entry;
  return inflateSync(bytes.subarray(offset,offset+length),{maxOutputLength:size});
 };
}
