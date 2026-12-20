// SPDX-License-Identifier: GPL-3.0-or-later
const video = document.querySelector("video"),
    image = document.querySelector("img");
let generation = 0,
    pending = false;
function cover() {
    generation++;
    video.hidden = true;
    image.hidden = false;
    for (const t of video.srcObject?.getTracks() || []) t.stop();
    video.srcObject = null;
    document.title = "KyveCover · صورة الانتظار | Space لاختيار نافذة";
}
window.stage.onPhoto((data) => {
    cover();
    if (image.src) URL.revokeObjectURL(image.src);
    image.src = URL.createObjectURL(new Blob([data], { type: "image/png" }));
});
window.addEventListener("keydown", async (e) => {
    if (e.repeat || !e.isTrusted) return;
    if (e.key === "Escape") return cover();
    if (e.code !== "Space" || pending) return;
    if (video.srcObject) return cover();
    if (!image.naturalWidth) return;
    pending = true;
    const ticket = ++generation;
    try {
        const stream = await navigator.mediaDevices.getDisplayMedia({
            audio: false,
            video: true,
        });
        if (ticket !== generation) {
            stream.getTracks().forEach((t) => t.stop());
            return;
        }
        video.srcObject = stream;
        stream.getVideoTracks()[0].onended = () => {
            if (ticket === generation) cover();
        };
        await video.play();
        if (ticket === generation) {
            image.hidden = true;
            video.hidden = false;
            document.title = "KyveCover · بث مباشر | Space للعودة إلى الصورة";
        }
    } catch {
        if (ticket === generation) cover();
    } finally {
        pending = false;
    }
});
window.addEventListener("pagehide", cover);
