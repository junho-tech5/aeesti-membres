-- 1) Crée d'abord un utilisateur dans Supabase Dashboard > Authentication > Users.
-- 2) Copie son UUID (User UID) puis remplace l'UUID ci-dessous.
-- 3) Exécute cette requête dans SQL Editor.
-- Ne donne jamais le rôle administrateur à un compte public non vérifié.

insert into public.profils (user_id, role)
values ('REMPLACER-PAR-UUID-AUTH-USER', 'administrateur')
on conflict (user_id)
do update set role = excluded.role;
