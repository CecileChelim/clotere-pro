-- clotere-pro — migration 0037 : qui a validé un article, et publication sur le site Clotere par défaut.
-- À exécuter dans l'éditeur SQL Supabase APRÈS la 0036.

-- client (espace pro ou lien de relecture) | automatique (7 jours sans réponse) | clotere (publié sans validation)
alter table articles add column if not exists valide_par text check (valide_par in ('client', 'automatique', 'clotere'));
update articles set valide_par = case when valide_auto then 'automatique' else 'client' end
  where valide_par is null and valide_le is not null;

-- Les clients SEO publient sur leur site Clotere, sauf réglage contraire (WordPress, à la main).
alter table seo_reglages alter column cible set default 'clotere';

notify pgrst, 'reload schema';
