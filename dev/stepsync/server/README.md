# Backend for Sync clips

Receives the videos of players who turned on "Help train Sync" and deletes them again on request or after 24 months. The game never contacts it unless it was built with its address.

**Use a new Supabase project for this.** Player videos do not belong in a project that also holds customers, orders or payments.

## Set up

1. Create a Supabase project. Choose the region with care: it decides in which country the clips are stored, which the privacy policy has to match.
2. In this folder run:

   ```sh
   supabase link --project-ref <the new project>
   supabase db push
   supabase secrets set SYNC_CLEANUP_KEY=<a long random text>
   supabase functions deploy sync --no-verify-jwt
   ```

   The function checks its own keys, which is why Supabase's check is off.

3. Delete old clips every night. Turn on the `pg_cron` and `pg_net` extensions, then run in the SQL editor:

   ```sql
   select cron.schedule('sync-cleanup', '17 3 * * *', $$
     select net.http_post(
       url := 'https://<project>.supabase.co/functions/v1/sync/cleanup',
       headers := '{"x-cleanup-key": "<the same random text>"}'::jsonb
     )
   $$);
   ```

4. Build the game with `VITE_SYNC_URL=https://<project>.supabase.co/functions/v1/sync`.

## Look at the clips

Table `sync_clips` in the dashboard lists every clip. The videos are in the private storage folder `sync-clips`. Set `usable` to `false` for a clip that shows a child, another person or anything private, then delete it. `tools/sync/fetch.mjs` downloads the clips for training.
