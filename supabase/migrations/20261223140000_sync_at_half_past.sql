-- Run the bank sync at half past the hour (00:30, 04:30, 08:30, 12:30, 16:30, 20:30 UTC)
-- instead of on the hour. Safe to run again, and safe if the schedule was already
-- changed by hand: it only sets the schedule and leaves the job's URL and secret alone.
do $$
declare
  job bigint;
begin
  select jobid into job from cron.job where jobname = 'bank-sync-every-4h';
  if job is not null then
    perform cron.alter_job(job, schedule := '30 */4 * * *');
  end if;
end $$;
