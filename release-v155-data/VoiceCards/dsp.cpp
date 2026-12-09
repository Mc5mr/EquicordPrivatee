/* Mc5mr Voice Cards — GPL-3.0-or-later.
 * DSP components: OctopusEAX, Copyright 2026 Freemasonry, MIT (vendor/LICENSE).
 * No platform APIs, file access, networking, recorder or executable loading.
 */
#include <algorithm>
#include <cmath>
#include <memory>
#include "vendor/src/presets/card_presets.hpp"
#include "vendor/src/reverb/reverb_engine.hpp"
#include "vendor/src/mixing/amount_law.hpp"
#include "vendor/src/mixing/send_level.hpp"
#include "vendor/src/equalizer/graphic_equalizer.hpp"

namespace {
constexpr int BLOCK = 128;
float input[BLOCK] = {}, left[BLOCK] = {}, right[BLOCK] = {}, dry[BLOCK] = {}, loudInput[BLOCK] = {}, loudOutput[BLOCK] = {};
int bands[7] = {};
std::unique_ptr<eax::EAXReverb> room;
std::unique_ptr<eax::CardCore> core;
std::unique_ptr<eax::CardCore> coreLoud;
mix::SendLevel sendLevel;
eqb::GraphicEQ equalizer;
double rate = 48000;
int selected = -1, amount = 0;
float level = 1;
bool eqActive = false, loudActive = false;
long long loudIdle = 0;
float clip(float sample) {
    if (!std::isfinite(sample)) return 0;
    if (std::abs(sample) <= .97f) return sample;
    const float value = .97f + .03f * std::tanh((std::abs(sample) - .97f) / .03f);
    return std::copysign(value, sample);
}
}

extern "C" {
float* audio_input_ptr() { return input; }
float* audio_left_ptr() { return left; }
float* audio_right_ptr() { return right; }
int* audio_eq_ptr() { return bands; }
void audio_dispose() { room.reset(); core.reset(); coreLoud.reset(); selected = -1; amount = 0; loudActive = false; loudIdle = 0; }
int audio_create(int sampleRate) {
    if (sampleRate < 16000 || sampleRate > 96000) return 0;
    audio_dispose(); rate = sampleRate; level = 1;
    std::fill_n(bands, 7, 0); eqActive = false; equalizer.prepare(rate);
    sendLevel.prepare(sampleRate);
    std::fill_n(input, BLOCK, 0); std::fill_n(left, BLOCK, 0); std::fill_n(right, BLOCK, 0);
    return 1;
}
int audio_set_eq(float outputLevel) {
    if (!std::isfinite(outputLevel)) return 0;
    for (int& band : bands) band = std::clamp(band, -12, 12);
    const bool active = std::any_of(bands, bands + 7, [](int band) { return band != 0; });
    if (active != eqActive) equalizer.prepare(rate);
    eqActive = active;
    equalizer.set(bands, 0); level = std::clamp(outputLevel, 0.f, 2.f); return 1;
}
int audio_set_preset(int index, int effectsAmount) {
    if (index < 0 || index >= NUM_CARD_PRESETS) return 0;
    const int next = std::clamp(effectsAmount, 0, 100);
    if (!next) { audio_dispose(); return 1; }
    if (index != selected) {
        // Free the previous room first to keep peak memory bounded.
        room.reset(); core.reset(); coreLoud.reset(); loudActive = false; loudIdle = 0;
        if (index == HAUNTED_CAVERN_INDEX) {
            core.reset(new eax::CardCore(rate, HC_CORE));
            eax::CoreRoom loudRoom = HC_CORE; loudRoom.decayTime = HC_LOUD_DECAY;
            coreLoud.reset(new eax::CardCore(rate, loudRoom));
            sendLevel.prepare((int)rate);
        }
        else room.reset(new eax::EAXReverb(rate, CARD_PRESETS[index].p));
        selected = index;
    }
    amount = next; return 1;
}
int audio_process(int count) {
    if (count < 1 || count > BLOCK) return 0;
    for (int i = 0; i < count; ++i) {
        float l = std::isfinite(input[i]) ? std::clamp(input[i], -1.f, 1.f) : 0.f, r = l;
        if (eqActive) equalizer.process(l, r);
        dry[i] = l;
    }
    float direct = 1;
    if (core && amount > 0) {
        const float send = mix::AmountLaw::core(amount);
        bool loudSend = false;
        for (int i = 0; i < count; ++i) {
            const float keep = sendLevel.process(dry[i]);
            input[i] = dry[i] * keep * send;
            loudInput[i] = dry[i] * (1.f - keep) * send;
            loudSend |= loudInput[i] != 0.f;
        }
        core->process(input, left, count);
        if (loudSend) { loudActive = true; loudIdle = 0; }
        if (loudActive) {
            coreLoud->process(loudInput, loudOutput, count);
            if (!loudSend) {
                loudIdle += count;
                // Park only after three complete decay times and an inaudible block.
                if (loudIdle > (long long)(rate * HC_LOUD_DECAY * 3) && std::all_of(loudOutput, loudOutput + count, [](float x) { return std::abs(x) < 1e-12f; })) loudActive = false;
            }
        } else { coreLoud->advanceSilent(count); std::fill_n(loudOutput, count, 0); }
        for (int i = 0; i < count; ++i) left[i] += loudOutput[i];
        std::copy_n(left, count, right);
        direct = mix::AmountLaw::dry(amount);
    } else if (room && amount > 0) {
        room->process(dry, left, right, count);
        const float send = mix::AmountLaw::send(amount / 100.f);
        for (int i = 0; i < count; ++i) { left[i] *= send; right[i] *= send; }
    } else {
        std::fill_n(left, count, 0); std::fill_n(right, count, 0);
    }
    for (int i = 0; i < count; ++i) {
        left[i] = clip((dry[i] * direct + left[i]) * level);
        right[i] = clip((dry[i] * direct + right[i]) * level);
    }
    return 1;
}
}



