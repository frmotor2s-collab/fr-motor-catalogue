import { ArrowDownUp, BarChart3, Bell, Bike, Contact, Gift, FileSpreadsheet, Globe, History, Image as ImageIcon, Landmark, MessageCircle, Tag, UserCog, Users } from "lucide-react"

export const ADMIN_NAV = [
  { href: "/admin", label: "Dashboard", Icon: BarChart3, ownerOnly: false },
  { href: "/admin/motor", label: "Motosikal", Icon: Bike, ownerOnly: false },
  { href: "/admin/susunan", label: "Susunan Katalog", Icon: ArrowDownUp, ownerOnly: false },
  { href: "/admin/promosi", label: "Promosi", Icon: Tag, ownerOnly: false },
  { href: "/admin/hadiah", label: "Hadiah Percuma", Icon: Gift, ownerOnly: false },
  { href: "/admin/poster", label: "Poster Quotation", Icon: ImageIcon, ownerOnly: false },
  { href: "/admin/peringatan", label: "Peringatan", Icon: Bell, ownerOnly: false },
  { href: "/admin/pelanggan", label: "Pelanggan", Icon: Contact, ownerOnly: false },
  { href: "/admin/pembiayaan", label: "Pelan Pembiayaan", Icon: Landmark, ownerOnly: true },
  { href: "/admin/import", label: "Import Excel", Icon: FileSpreadsheet, ownerOnly: true },
  { href: "/admin/whatsapp", label: "WhatsApp", Icon: MessageCircle, ownerOnly: true },
  { href: "/admin/laman", label: "Tetapan Laman", Icon: Globe, ownerOnly: true },
  { href: "/admin/pengguna", label: "Pengguna Admin", Icon: Users, ownerOnly: true },
  { href: "/admin/audit", label: "Log Audit", Icon: History, ownerOnly: true },
  { href: "/admin/akaun", label: "Akaun Saya", Icon: UserCog, ownerOnly: false },
] as const
