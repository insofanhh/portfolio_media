export type CvIconName = "map-pin" | "mail" | "phone" | "calendar" | "link" | "check" | "monitor" | "camera";

// Shared vector paths keep the web CV and PDF independent of icon fonts.
export const cvIconPaths: Record<CvIconName, string> = {
  "map-pin": "M20 10 C20 16 12 22 12 22 C12 22 4 16 4 10 C4 5.6 7.6 2 12 2 C16.4 2 20 5.6 20 10 Z M15 10 C15 14 9 14 9 10 C9 6 15 6 15 10 Z",
  mail: "M3 5 L21 5 L21 19 L3 19 Z M3 5 L12 12 L21 5",
  phone: "M5 3 L9 3 L11 8 L8 10 C9.5 13 11 14.5 14 16 L16 13 L21 15 L21 19 C21 20.5 19.5 21.5 18 21 C9.5 19.5 4.5 14.5 3 6 C2.5 4.5 3.5 3 5 3 Z",
  calendar: "M4 5 L20 5 L20 21 L4 21 Z M4 10 L20 10 M8 2 L8 7 M16 2 L16 7 M8 14 L10 14 M14 14 L16 14 M8 17 L10 17",
  link: "M10 13 C7 10 11 5 13 3 C17 -1 25 7 21 11 L17 15 M14 11 C17 14 13 19 11 21 C7 25 -1 17 3 13 L7 9",
  check: "M5 12 L10 17 L19 7",
  monitor: "M3 3 L21 3 L21 17 L3 17 Z M12 17 L12 22 M7 22 L17 22",
  camera: "M3 7 L7 7 L9 3 L15 3 L17 7 L21 7 L21 21 L3 21 Z M16 13 C16 18.3 8 18.3 8 13 C8 7.7 16 7.7 16 13 Z",
};
export function contactIcon(label: string): CvIconName {
  return ({ "Khu vực": "map-pin", "Email": "mail", "Điện thoại": "phone", "Ngày sinh": "calendar", "Portfolio": "link" } as Record<string, CvIconName>)[label] || "link";
}
