-- clotere-pro — migration 0036 : accompagnement SEO pour tous les métiers (extension de l'offre Visibilité, 0016).
-- Une seule table d'articles : « articles ».
--   - avocats / experts-comptables : cabinet_id (cabinets.offre_visibilite) — relecture dans leur espace, comme avant
--   - notaires : airtable_notaire_id (Airtable info-notaire dont « offre » contient « marketing ») — relecture par lien e-mail
-- Statuts : brouillon (préparé dans admin.clotere.fr, invisible du client) → a_relire → (modifs_demandees →) valide → publie | erreur
-- Publication automatique des articles validés selon seo_reglages (site Clotere ou WordPress) ; sans réglage : publication à la main.
-- À exécuter dans l'éditeur SQL Supabase APRÈS la 0035.

-- 1. Articles : notaires, brouillons, publication
alter table articles alter column cabinet_id drop not null;
alter table articles
  add column if not exists airtable_notaire_id text,                -- Airtable info-notaire (notaires)
  add column if not exists slug text,                                -- dernier segment de l'URL publiée
  add column if not exists meta_description text,
  add column if not exists image_url text,
  add column if not exists relecture_jeton uuid not null default gen_random_uuid(), -- lien de relecture sans connexion
  add column if not exists wp_post_id bigint,
  add column if not exists erreur_publication text,
  add column if not exists updated_at timestamptz not null default now();
create unique index if not exists articles_jeton_idx on articles (relecture_jeton);
create index if not exists articles_notaire_idx on articles (airtable_notaire_id, mois desc) where airtable_notaire_id is not null;
create index if not exists articles_statut_idx on articles (statut);

alter table articles drop constraint if exists articles_statut_check;
alter table articles add constraint articles_statut_check
  check (statut in ('brouillon', 'a_relire', 'modifs_demandees', 'valide', 'publie', 'erreur'));
alter table articles drop constraint if exists articles_proprietaire_check;
alter table articles add constraint articles_proprietaire_check
  check (cabinet_id is not null or airtable_notaire_id is not null);

create or replace function articles_maj_updated_at()
returns trigger as $$
begin
  new.updated_at := now();
  return new;
end;
$$ language plpgsql;
drop trigger if exists articles_updated_at on articles;
create trigger articles_updated_at before update on articles for each row execute function articles_maj_updated_at();

-- Le cabinet ne voit jamais les brouillons.
drop policy if exists "articles lus par le cabinet" on articles;
create policy "articles lus par le cabinet" on articles for select
  using (cabinet_id in (select my_cabinet_ids()) and statut <> 'brouillon');

-- 2. Réglages SEO par client (où publier, rythme, contact de relecture des notaires).
--    Un client = un cabinet (avocat / comptable) ou une fiche notaire Airtable.
create table if not exists seo_reglages (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid unique references cabinets(id) on delete cascade,
  airtable_notaire_id text unique,
  nom text,                                            -- notaires : nom affiché (repris d'Airtable)
  contact_prenom text,
  contact_email text,                                  -- notaires : reçoit les articles à relire
  cible text check (cible in ('clotere', 'wordpress', 'manuel')) default 'manuel',
  site_id uuid references sites(id) on delete set null, -- cible = clotere
  site_url text,                                       -- cible = wordpress
  wp_utilisateur text,
  wp_mot_de_passe_chiffre text,                        -- mot de passe d'application, AES-GCM (clé AGENDA_ENC_KEY)
  articles_par_mois int not null default 4 check (articles_par_mois between 1 and 20),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint seo_reglages_client check (cabinet_id is not null or airtable_notaire_id is not null)
);
drop trigger if exists seo_reglages_updated_at on seo_reglages;
create trigger seo_reglages_updated_at before update on seo_reglages for each row execute function articles_maj_updated_at();
alter table seo_reglages enable row level security;   -- aucune politique : serveurs uniquement (service_role)

notify pgrst, 'reload schema';
