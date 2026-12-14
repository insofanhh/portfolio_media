import { CalendarDays, Mail, MapPin, Phone, UserRound } from "lucide-react";
import { formatDateOfBirth } from "@/lib/date-of-birth";
import type { Settings } from "@/lib/types";

export function AboutPersonalInfo({ settings }: { settings: Pick<Settings, "name" | "dateOfBirth" | "location" | "email" | "phone"> }) {
  const birthday = formatDateOfBirth(settings.dateOfBirth);
  const details = [
    { label: "Họ và tên", value: settings.name, Icon: UserRound },
    { label: "Ngày sinh", value: birthday, Icon: CalendarDays, date: settings.dateOfBirth },
    { label: "Khu vực làm việc", value: settings.location, Icon: MapPin },
    { label: "Email", value: settings.email, Icon: Mail, href: `mailto:${settings.email}` },
    { label: "Điện thoại", value: settings.phone, Icon: Phone, href: `tel:${settings.phone.replace(/[^+\d]/g, "")}` },
  ].filter(detail => detail.value.trim());

  return <aside className="about-personal-info" aria-labelledby="personal-info-title">
    <h2 id="personal-info-title">Thông tin cá nhân</h2>
    <dl>{details.map(({ label, value, Icon, href, date }) => <div key={label}>
      <dt><Icon size={16} aria-hidden="true" /><span>{label}</span></dt>
      <dd>{href ? <a href={href}>{value}</a> : date ? <time dateTime={date}>{value}</time> : value}</dd>
    </div>)}</dl>
  </aside>;
}
