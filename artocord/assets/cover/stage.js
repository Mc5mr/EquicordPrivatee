// SPDX-License-Identifier: GPL-3.0-or-later
const image = document.querySelector("img");
window.stage.onPhoto(async (bytes) => {
    const url = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
    image.src = url;
    try {
        await image.decode();
        window.stage.ready(true);
    } catch {
        window.stage.ready(false);
    } finally {
        URL.revokeObjectURL(url);
    }
});
