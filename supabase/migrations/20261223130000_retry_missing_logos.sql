-- The first version of the logo look-up misread Logo.dev's answer and recorded
-- every shop as "no logo". Forget those answers so each shop is looked up again.
delete from public.merchant_logos where status = 'missing';
