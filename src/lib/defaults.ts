import type { FormField, SiteSettings } from './types';

export const defaultSettings = (site_id: string): SiteSettings => ({
  site_id,
  heading: 'Tell us how we did',
  subheading: 'Write it, crumple it, toss it!',
  board_title: 'What our guests say',
  thank_you_text: 'Thank you!',
  tablet_bg_mode: 'black',
  tablet_wallpaper_url: null,
  board_wallpaper_url: null,
  paper_color_mode: 'random',
  paper_color: '#fdf6e3',
  board_count: 12,
  board_layout: 'scatter',
  moderation: 'auto',
  quality: 'high',
  exit_pin: '1234',
  form_font: 'caveat',
});

export const defaultFields = (site_id: string): Omit<FormField, 'id'>[] => [
  { site_id, key: 'name', label: 'Your name', type: 'text', required: true, options: [], sort_order: 0, show_on_board: true },
  { site_id, key: 'rating', label: 'Rating', type: 'rating', required: true, options: [], sort_order: 1, show_on_board: true },
  { site_id, key: 'review', label: 'Your review', type: 'textarea', required: true, options: [], sort_order: 2, show_on_board: true },
  { site_id, key: 'phone', label: 'Phone (optional)', type: 'phone', required: false, options: [], sort_order: 3, show_on_board: false },
];

/** Contact details must never reach the TV, whatever the dashboard says. */
export const isContactField = (f: Pick<FormField, 'type'>) => f.type === 'phone' || f.type === 'email';
export const boardFields = (fields: FormField[]) => fields.filter((f) => f.show_on_board && !isContactField(f));
