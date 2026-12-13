export function startArtocord(options: { onReady(): void | Promise<void> }): Promise<void>;
export function isLicensed(): boolean;
export function showActivation(message?: string): void;
export function showArtocordUpdater(): void;
