// ============================================================
//  config.js — Supabase client + constantes globales
// ============================================================
// ⚠️  Remplacez VOTRE_SUPABASE_URL par l'URL de votre projet
//      (Settings → API dans le dashboard Supabase)
// ⚠️  La clé anon/publishable fournie est déjà intégrée.
// ============================================================

const SUPABASE_URL  = 'https://lhelfggczeybornhemsf.supabase.co'; // ex: https://abcdefgh.supabase.co
const SUPABASE_ANON = 'sb_publishable_rvOSgbkjsZRcwGCenkzY_g_5am-b6dk';

const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON, {
  auth: {
    persistSession: true,
    storageKey: 'lf-bds-session',
    autoRefreshToken: true,
    detectSessionInUrl: true,
  }
});

// Channels type/status labels
const EVENT_TYPES = {
  sensibilisation: { label: 'Sensibilisation', emoji: '💜', css: 'type-sensibilisation' },
  inscription:     { label: 'Inscription',     emoji: '✅', css: 'type-inscription' },
  reunion:         { label: 'Réunion',          emoji: '📅', css: 'type-reunion' },
  communication:   { label: 'Communication',   emoji: '📢', css: 'type-communication' },
  autre:           { label: 'Autre',            emoji: '📌', css: 'type-autre' },
};

const EVENT_STATUSES = {
  planned:   { label: 'Planifié',  css: 'status-planned' },
  confirmed: { label: 'Confirmé', css: 'status-confirmed' },
  cancelled: { label: 'Annulé',   css: 'status-cancelled' },
  completed: { label: 'Terminé',  css: 'status-completed' },
};

const CHANNELS = {
  email:    { label: 'Email',     emoji: '📧', css: 'channel-email' },
  sms:      { label: 'SMS',       emoji: '💬', css: 'channel-sms' },
  whatsapp: { label: 'WhatsApp',  emoji: '📱', css: 'channel-whatsapp' },
  social:   { label: 'Réseaux',   emoji: '📣', css: 'channel-social' },
};

const CONTACT_TYPES = {
  student: 'Étudiant',
  media:   'Média',
  partner: 'Partenaire',
  staff:   'Personnel',
  other:   'Autre',
};

const ROLES = {
  ambassador:     'Ambassadeur',
  bds_admin:      'Admin BDS',
  laurette_admin: 'Admin Laurette',
};

const FAQ_CATS = {
  general:      'Général',
  don:          'Le don',
  eligibilite:  'Éligibilité',
  processus:    'Processus',
  bds:          'BDS',
  ambassadeur:  'Ambassadeur',
};

const MONTHS_FR = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
const DAYS_FR   = ['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'];
