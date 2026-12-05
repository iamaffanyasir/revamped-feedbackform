export type Role = 'superadmin' | 'owner';
export type DeviceRole = 'kiosk' | 'board';
export type FieldType = 'text' | 'phone' | 'email' | 'textarea' | 'rating' | 'select';
export type ReviewStatus = 'submitted' | 'thrown' | 'approved' | 'hidden';

export interface Organization {
  id: string;
  name: string;
  active: boolean;
  plan_expires_at: string | null;
  max_sites: number;
  created_at?: string;
}

export interface Profile {
  id: string;
  org_id: string | null;
  role: Role;
  full_name: string | null;
  email?: string;
  org?: Organization | null;
}

export interface Site {
  id: string;
  org_id: string;
  name: string;
  pair_code: string | null;
}

export interface Device {
  id: string;
  site_id: string;
  role: DeviceRole;
  name: string;
  last_seen_at: string | null;
}

export interface SiteSettings {
  site_id: string;
  heading: string;
  subheading: string;
  board_title: string;
  thank_you_text: string;
  tablet_bg_mode: 'image' | 'black';
  tablet_wallpaper_url: string | null;
  board_wallpaper_url: string | null;
  paper_color_mode: 'fixed' | 'random';
  paper_color: string;
  board_count: number;
  board_layout: 'grid' | 'scatter';
  moderation: 'auto' | 'manual';
  quality: 'high' | 'low';
  exit_pin: string;
  /** Font the paper is written in, see lib/fonts.ts. */
  form_font: string;
  updated_at?: string;
}

export interface FormField {
  id: string;
  site_id: string;
  key: string;
  label: string;
  type: FieldType;
  required: boolean;
  options: string[];
  sort_order: number;
  show_on_board: boolean;
}

export type Answers = Record<string, string | number>;

export interface Review {
  id: string;
  site_id: string;
  device_id: string | null;
  answers: Answers;
  paper_color: string;
  status: ReviewStatus;
  created_at: string;
  thrown_at: string | null;
}

export interface OrgUsage {
  org: Organization;
  owner_email: string | null;
  owner_id: string | null;
  sites: number;
  reviews_this_month: number;
  last_activity: string | null;
}

export interface ClientSite {
  id: string;
  name: string;
  created_at: string | null;
  reviews_total: number;
  reviews_30d: number;
  devices: number;
  devices_online: number;
  last_activity: string | null;
}

/** One client in the super-admin dashboard. */
export interface ClientStats extends OrgUsage {
  owner_last_sign_in: string | null;
  site_list: ClientSite[];
  devices: number;
  devices_online: number;
  reviews_total: number;
  reviews_30d: number;
  reviews_prev_30d: number;
  /** Reviews per day for the last 30 days, oldest first. */
  daily: number[];
}

export interface SuperOverview {
  generated_at: string;
  /** Reviews per day across every client, last 30 days, oldest first. */
  daily: { day: string; reviews: number }[];
  clients: ClientStats[];
}
