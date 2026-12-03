-- clotere-pro — migration 0035 : sites internet des notaires (site.clotere.fr/<slug>).
-- Les notaires n'ont pas d'espace pro clotere-pro (leur espace est sur notaire.clotere.fr) :
-- on autorise seulement le métier « notaire » sur les cabinets, professionnels et sites.
-- À exécuter dans l'éditeur SQL Supabase APRÈS la 0034.

-- Supprime les contraintes CHECK existantes sur la colonne profession (quel que soit leur nom).
do $$
declare r record;
begin
  for r in
    select conrelid::regclass as tbl, conname
    from pg_constraint
    where contype = 'c'
      and conrelid in ('public.cabinets'::regclass, 'public.professionals'::regclass, 'public.sites'::regclass)
      and pg_get_constraintdef(oid) ilike '%profession%'
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
  end loop;
end $$;

alter table cabinets add constraint cabinets_profession_check
  check (profession in ('avocat', 'comptable', 'notaire'));

alter table professionals add constraint professionals_profession_check
  check (profession in ('avocat', 'comptable', 'cgp', 'notaire'));

alter table sites add constraint sites_profession_check
  check (profession in ('avocat', 'comptable', 'notaire'));

-- Lien entre l'étude (Airtable de l'app notaire) et son cabinet clotere-pro.
alter table cabinets add column if not exists airtable_etude_id text;
create unique index if not exists cabinets_airtable_etude_idx on cabinets (airtable_etude_id) where airtable_etude_id is not null;

-- Prise de rdv hors clotere-pro (notaires : rendez-vous.clotere.fr/<étude>). Prioritaire sur /rdv/<slug du pro>.
alter table sites add column if not exists lien_rdv_externe text;
