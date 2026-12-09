/* Mc5mr Voice Cards — GPL-3.0-or-later */
export interface VoiceConfig {
    card: string;
    room: number;
    amount: number;
    eq: number[];
    level: number;
    microphone: string;
    output: string;
}
export const ROOMS = ["Auditorium", "Ball Park", "Bathroom", "Cathedral", "Chapel", "Church", "Concert Hall", "Garage", "Haunted Cavern", "Indoor Arena", "Jazz Club", "Living Room", "Opera House", "Small Room", "Theater"];
export const FREQUENCIES = [125, 250, 500, 1000, 2000, 4000, 8000];
export const CARDS = [
    { id: "silver", name: "الكرت الفضي", detail: "الفضي الوهمي · محاكاة Haunted Cavern من OctopusEAX", room: 8, amount: 20, eq: [0, 0, 0, 0, 0, 0, 0], color: "#bec6d9" },
    { id: "silver-soft", name: "فضي هادئ", detail: "نفس الطابع بكمية صدى أقل", room: 8, amount: 10, eq: [0, 0, 0, 0, 0, 0, 0], color: "#8eabd2" },
    { id: "studio", name: "استوديو", detail: "وضوح للكلام بصدى غرفة خفيف", room: 13, amount: 7, eq: [-2, -1, 0, 1, 2, 1, 0], color: "#a49bff" },
    { id: "warm", name: "دافئ", detail: "امتلاء بسيط مع تخفيف الحدة", room: 11, amount: 0, eq: [2, 1, -1, 0, 1, 0, -1], color: "#e4b48b" },
    { id: "broadcast", name: "إذاعي", detail: "حضور ووضوح بدون صدى", room: 13, amount: 0, eq: [2, 0, -2, 0, 2, 1, -1], color: "#93d6bd" },
    { id: "flat", name: "طبيعي", detail: "وزنية محايدة بدون صدى أو تعزيز", room: 13, amount: 0, eq: [0, 0, 0, 0, 0, 0, 0], color: "#aab0bf" }
];
export const DEFAULT_CONFIG: VoiceConfig = { card: "silver", room: 8, amount: 20, eq: [0, 0, 0, 0, 0, 0, 0], level: 0.85, microphone: "", output: "" };
export function normalizeConfig(value: Partial<VoiceConfig> | undefined): VoiceConfig {
    const bounded = (n: unknown, min: number, max: number, fallback: number) => typeof n === "number" && Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
    return {
        card: typeof value?.card === "string" && value.card.length < 80 ? value.card : "silver",
        room: Math.round(bounded(value?.room, 0, ROOMS.length - 1, 8)),
        amount: Math.round(bounded(value?.amount, 0, 100, 20)),
        eq: FREQUENCIES.map((_, index) => Math.round(bounded(value?.eq?.[index], -12, 12, 0))),
        level: bounded(value?.level, 0, 2, 0.85),
        microphone: typeof value?.microphone === "string" && value.microphone.length < 512 ? value.microphone : "",
        output: typeof value?.output === "string" && value.output.length < 512 ? value.output : ""
    };
}
export function isVirtualOutput(label: string) { return /(?:\bCABLE(?:-[A-D])?(?:\s+(?:Input|In)\b|$)|\bVoiceMeeter\b)/i.test(label); }
export function isVirtualInput(label: string) { return /(?:\bCABLE(?:-[A-D])?\b|\bVoiceMeeter\b|SteelSeries Sonar|VB-Audio.*(?:Cable|VAIO))/i.test(label); }


export function isFeedbackRoute(microphone: string, output: string) {
    const cable = (label: string) => /\bcable(?:-([a-d]))?\b/i.exec(label);
    const inputCable = cable(microphone), outputCable = cable(output);
    if (inputCable && outputCable) return (inputCable[1] ?? "").toUpperCase() === (outputCable[1] ?? "").toUpperCase();
    return /voicemeeter/i.test(microphone) && /voicemeeter/i.test(output);
}




