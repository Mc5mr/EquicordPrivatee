# SpatialAudio

## Description
Vencord plugin that positions voice participants on a 2D canvas and spatializes their audio with HRTF.
This is a client-only plugin that changes how other participants sound to you; it does not change how you sound to other partcipants.

## Installation
Use the official Vencord instructions for installing custom plugins: https://docs.vencord.dev/installing/custom-plugins/

## How to Use
- Join a voice chat, any voice chat
- You should see this "Spatial audio" button, <br/>![the spatial audio button positioned between the user's name and the audio input button](https://github.com/user-attachments/assets/f99c0eb1-e046-45e8-9dc9-85354865c15b) <br/>which opens a dialog <br/>![the spatial audio dialog with 3 other participants arranged around the "You" node](https://github.com/user-attachments/assets/9122cd79-aab6-4948-a5eb-3afc1d6797eb)
- Check `Spatial audio` to enable the effect. Uncheck it to disable. <br/>![the "Spatial audio" checkbox at the bottom-right of the spatial audio UI](https://github.com/user-attachments/assets/19179e7d-a802-4944-bf6d-7b99d2771918)
- You can reposition other participants in the call, relative to You <br/>![a particpant icon being dragged with the cursor](https://github.com/user-attachments/assets/1b54bcec-781b-4f18-a553-d611a31f3b06)
- Participant positions that you manually assign will be saved and used for future calls in that channel
- Default participant positions will shift as people join or leave the call
- `Reset positions` to reset positions for all participants to default <br/>![the "Reset positions" button at the bottom-left of the spatial audio UI](https://github.com/user-attachments/assets/6070ab71-10f7-4bfc-886a-00d52b611f5e)

## Compatibility
SpatialAudio patches the same line of code as the official plugin VolumeBooster. When VolumeBooster is enabled, SpatialAudio will attempt to find and patch VolumeBooster's modified version of the line. This works with Vencord [v1.14.15](https://github.com/Vendicated/Vencord/releases/tag/v1.14.15), but it might break if VolumeBooster's output ever changes.


## Misc
- Inspired by Chris Pratt's "[Feature Request: Static spatial audio for group voice chat (with example video)](https://support.discord.com/hc/en-us/community/posts/10858010590487-Feature-request-Static-spatial-audio-for-group-voice-chat-with-example-video)"
- This plugin was developed with assistance from AI coding tools, mostly Claude Sonnet 4.6.
