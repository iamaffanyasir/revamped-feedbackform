-- Font the guest's paper is written in (tablet form and TV card). See src/lib/fonts.ts.
alter table public.site_settings
  add column if not exists form_font text not null default 'caveat'
  check (form_font in ('caveat', 'patrick', 'kalam', 'indie', 'marker',
                       'inter', 'roboto', 'opensans', 'lato', 'poppins', 'montserrat', 'lora', 'playfair'));
