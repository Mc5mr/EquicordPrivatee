# Mc5mr Voice Cards

Voice EQ and echo controls inside Discord. DSP is built from selected OctopusEAX math-only C++ headers, with a fixed 16 MiB WebAssembly memory budget. No supplied Windows executable is run or included.

The voice cards contain a silver-card Haunted Cavern room, a quieter version, studio, warm, broadcast and neutral presets. The room selector exposes the fifteen room tables from OctopusEAX. These are software effects and do not replace physical Creative hardware or promise a bit-exact hardware emulation.

Enable the plugin, join a voice call, open the top-right Voice Cards button, then refresh devices. Choose your physical microphone and a virtual playback endpoint such as CABLE Input or VoiceMeeter Input. In Discord's normal voice settings choose the corresponding CABLE Output or VoiceMeeter Output as the microphone. The plugin does not install drivers, change the Discord voice engine, or silently change Discord's selected input.

Processing starts only after the user presses Start. Stop, plugin disable, account changes and leaving the call release the microphone and close the audio context. Muting or deafening suspends processing. No background recording, transcription, AI model, sound history or external downloader is included.

Original DSP: OctopusEAX by Freemasonry, MIT. Source pinned to ba67b419905a15b87f532c35fab1707ad4d0124c. Integration and additional code: Mc5mr, GPL-3.0-or-later. Original license is retained in vendor/LICENSE.

Synthetic tests measure DSP output and CPU cost on the build runner and browser. Their memory figure describes the WebAssembly heap, not total Discord RAM. Actual routing and sound quality require a real microphone and a working virtual audio device.
