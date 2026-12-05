// Fonts the guest's paper can be written in: the form on the tablet and the card on the TV.
import '@fontsource/patrick-hand/400.css';
import '@fontsource/kalam/400.css';
import '@fontsource/kalam/700.css';
import '@fontsource/indie-flower/400.css';
import '@fontsource/permanent-marker/400.css';
import '@fontsource-variable/lora/wght.css';
import '@fontsource-variable/roboto/wght.css';
import '@fontsource-variable/open-sans/wght.css';
import '@fontsource-variable/montserrat/wght.css';
import '@fontsource-variable/playfair-display/wght.css';
import '@fontsource/poppins/500.css';
import '@fontsource/poppins/700.css';
import '@fontsource/lato/400.css';
import '@fontsource/lato/700.css';

export type PaperFontId =
  | 'caveat' | 'patrick' | 'kalam' | 'indie' | 'marker'
  | 'inter' | 'roboto' | 'opensans' | 'lato' | 'poppins' | 'montserrat' | 'lora' | 'playfair';

export interface PaperFont {
  id: PaperFontId;
  name: string;
  style: string;
  group: 'Handwritten' | 'Standard';
  family: string; // CSS font-family list
  load: string; // family name for document.fonts.load
  regular: number;
  bold: number;
  /** Size relative to Caveat, so every font fills the paper the same way. */
  scale: number;
}

const sans = 'system-ui, sans-serif';
export const PAPER_FONTS: PaperFont[] = [
  { id: 'caveat', name: 'Caveat', style: 'Relaxed handwriting', group: 'Handwritten', family: "'Caveat', 'Segoe Print', cursive", load: 'Caveat', regular: 500, bold: 700, scale: 1 },
  { id: 'patrick', name: 'Patrick Hand', style: 'Neat handwriting', group: 'Handwritten', family: "'Patrick Hand', 'Caveat', cursive", load: 'Patrick Hand', regular: 400, bold: 400, scale: 0.84 },
  { id: 'kalam', name: 'Kalam', style: 'Felt-tip pen', group: 'Handwritten', family: "'Kalam', 'Caveat', cursive", load: 'Kalam', regular: 400, bold: 700, scale: 0.8 },
  { id: 'indie', name: 'Indie Flower', style: 'Playful and round', group: 'Handwritten', family: "'Indie Flower', 'Caveat', cursive", load: 'Indie Flower', regular: 400, bold: 400, scale: 0.82 },
  { id: 'marker', name: 'Permanent Marker', style: 'Bold marker', group: 'Handwritten', family: "'Permanent Marker', 'Caveat', cursive", load: 'Permanent Marker', regular: 400, bold: 400, scale: 0.74 },
  { id: 'inter', name: 'Inter', style: 'Clean, like an app', group: 'Standard', family: `'Inter Variable', 'Inter', ${sans}`, load: 'Inter Variable', regular: 500, bold: 700, scale: 0.7 },
  { id: 'roboto', name: 'Roboto', style: 'Familiar, like Android', group: 'Standard', family: `'Roboto Variable', ${sans}`, load: 'Roboto Variable', regular: 400, bold: 700, scale: 0.72 },
  { id: 'opensans', name: 'Open Sans', style: 'Friendly and readable', group: 'Standard', family: `'Open Sans Variable', ${sans}`, load: 'Open Sans Variable', regular: 400, bold: 700, scale: 0.68 },
  { id: 'lato', name: 'Lato', style: 'Warm and simple', group: 'Standard', family: `'Lato', ${sans}`, load: 'Lato', regular: 400, bold: 700, scale: 0.74 },
  { id: 'poppins', name: 'Poppins', style: 'Round and modern', group: 'Standard', family: `'Poppins', ${sans}`, load: 'Poppins', regular: 500, bold: 700, scale: 0.66 },
  { id: 'montserrat', name: 'Montserrat', style: 'Wide and bold', group: 'Standard', family: `'Montserrat Variable', ${sans}`, load: 'Montserrat Variable', regular: 500, bold: 700, scale: 0.64 },
  { id: 'lora', name: 'Lora', style: 'Elegant serif', group: 'Standard', family: "'Lora Variable', Georgia, serif", load: 'Lora Variable', regular: 500, bold: 700, scale: 0.74 },
  { id: 'playfair', name: 'Playfair Display', style: 'Classic and stylish', group: 'Standard', family: "'Playfair Display Variable', Georgia, serif", load: 'Playfair Display Variable', regular: 500, bold: 700, scale: 0.74 },
];

export const paperFont = (id?: string | null) => PAPER_FONTS.find((f) => f.id === id) ?? PAPER_FONTS[0];
