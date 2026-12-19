/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';import assert from 'node:assert/strict';
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { createConfig } from '../server/setup.mjs';import { LicenseStore } from '../server/store.mjs';
import { LicenseClient, serviceOrigin } from '../common/license-client.mjs';import { sha256 } from '../common/protocol.mjs';
test('activation persists without raw codes; restarts require fresh online proof; monotonic expiry survives clock rollback', async () => {
    const { config } = createConfig(), store = new LicenseStore(':memory:', config), pair = generateKeyPairSync('ed25519');let now = 1000, saved = {}, lastEnvelope;
    const identity = { device: sha256('client'), publicKey: pair.publicKey.export({type:'spki',format:'der'}).toString('base64'), privateKey: pair.privateKey.export({type:'pkcs8',format:'pem'}) };
    const storage = { read: () => saved, write: value => saved = value };
    const fetch = async (url, options) => { const input = JSON.parse(options.body); try { const data = url.endsWith('/challenge') ? store.challenge(input) : store.activate(input, url.endsWith('/refresh') ? 'refresh' : 'activate');if(data.payload)lastEnvelope=data;return new Response(JSON.stringify(data)); } catch(e) {return new Response(JSON.stringify({error:e.code}),{status:e.status??500});} };
    const make = network => new LicenseClient({identity,publicKey:config.licensePublicKey,storage,fetch:network??fetch,monotonic:()=>now});
    try {
        const [record] = store.create(), client = make();await client.activate('https://license.example',record.code);assert.ok(client.valid());assert.equal(saved.license,record.id);assert.ok(!JSON.stringify(saved).includes(record.code));
        const restarted = make();assert.equal(restarted.valid(),false);await restarted.refresh();assert.ok(restarted.valid());
        const deadline=restarted.deadline;
        for(const status of [429,503,0]){
            restarted.fetch=async()=>{if(!status)throw Error('network down');return new Response('unavailable',{status});};
            await assert.rejects(()=>restarted.refresh(),{transient:true});
            assert.equal(restarted.valid(),true);assert.equal(restarted.deadline,deadline);
        }
        for(const status of [401,403,200]){
            const denied=make();await denied.refresh();
            denied.fetch=async()=>new Response('invalid',{status});
            await assert.rejects(()=>denied.refresh());assert.equal(denied.valid(),false);
        }
        now += 300001;assert.equal(restarted.valid(),false,'Changing the wall clock cannot extend the monotonic lease');
        await assert.rejects(()=>restarted.refresh());assert.equal(restarted.lease,undefined);
        const old = lastEnvelope;
        const replay = make(async (url,options) => url.endsWith('/challenge') ? fetch(url,options) : new Response(JSON.stringify(old)));
        await assert.rejects(()=>replay.refresh(),/Expired or mismatched/);assert.equal(replay.valid(),false,'A previously signed lease cannot answer a new client nonce');
        const offline = make(async()=>{throw Error('offline');});await assert.rejects(()=>offline.refresh(),{transient:true});assert.equal(offline.valid(),false);
        store.change(record.id,'revoke');await assert.rejects(()=>client.refresh());assert.equal(client.valid(),false);
    }finally{store.close();}
});
test('service endpoints enforce HTTPS except explicit local testing',()=>{assert.equal(serviceOrigin('http://127.0.0.1:17860'),'http://127.0.0.1:17860');assert.throws(()=>serviceOrigin('http://public.example'));assert.throws(()=>serviceOrigin('https://user:pass@example.com'));assert.throws(()=>serviceOrigin('https://example.com/elsewhere'));});
