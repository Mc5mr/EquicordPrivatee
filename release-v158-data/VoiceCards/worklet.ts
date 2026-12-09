/* Mc5mr Voice Cards — GPL-3.0-or-later */
export const WORKLET_SOURCE = `
class Mc5mrVoiceProcessor extends AudioWorkletProcessor {
    constructor(options) {
        super();
        this.alive = true;
        const deny = () => { throw new Error('DSP requested an unavailable host capability'); };
        try {
            const instance = new WebAssembly.Instance(options.processorOptions.module, {env:{abort:deny},wasi_snapshot_preview1:{proc_exit:deny,fd_write:deny,fd_close:deny,fd_seek:deny}});
            this.api = instance.exports;
            this.api._initialize?.();
            if (!this.api.audio_create(sampleRate)) throw new Error('Unsupported audio sample rate');
            this.input = new Float32Array(this.api.memory.buffer,this.api.audio_input_ptr(),128);
            this.left = new Float32Array(this.api.memory.buffer,this.api.audio_left_ptr(),128);
            this.right = new Float32Array(this.api.memory.buffer,this.api.audio_right_ptr(),128);
            this.eq = new Int32Array(this.api.memory.buffer,this.api.audio_eq_ptr(),7);
            this.apply(options.processorOptions.config);
            this.port.onmessage = event => {
                try {
                    if (event.data.type === 'stop') { this.alive = false; this.api.audio_dispose(); }
                    else if (event.data.type === 'config') this.apply(event.data.config);
                } catch { this.alive = false; this.port.postMessage({type:'error',message:'DSP configuration failed'}); }
            };
            this.port.postMessage({type:'ready',memoryBytes:this.api.memory.buffer.byteLength});
        } catch {
            this.alive = false;
            this.port.postMessage({type:'error',message:'Could not initialize the audio effect'});
        }
    }
    apply(config) {
        if (!config || !Array.isArray(config.eq) || config.eq.length !== 7) throw new Error('Invalid settings');
        for (let i=0;i<7;i++) this.eq[i] = Math.max(-12,Math.min(12,Math.round(config.eq[i] || 0)));
        if (!this.api.audio_set_eq(Math.max(0,Math.min(2,Number(config.level)))) || !this.api.audio_set_preset(config.room,config.amount)) throw new Error('Invalid DSP preset');
    }
    process(inputs,outputs) {
        if (!this.alive) return false;
        const source = inputs[0]?.[0], output = outputs[0];
        if (!output?.length) return true;
        try {
            for (let offset=0;offset<output[0].length;offset+=128) {
                const count = Math.min(128,output[0].length-offset);
                for (let i=0;i<count;i++) this.input[i]=source?.[offset+i] || 0;
                if (!this.api.audio_process(count)) throw new Error('Invalid audio block');
                for (let i=0;i<count;i++) {
                    output[0][offset+i]=this.left[i];
                    if (output[1]) output[1][offset+i]=this.right[i];
                }
            }
        } catch {
            this.alive=false;this.port.postMessage({type:'error',message:'Audio processing stopped'});
            for(const channel of output) channel.fill(0);
        }
        return this.alive;
    }
}
registerProcessor('mc5mr-voice-cards',Mc5mrVoiceProcessor);
`;



