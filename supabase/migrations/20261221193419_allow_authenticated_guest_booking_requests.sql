-- Added by another tool; superseded by 20261221200136_secure_booking_flow, which drops this policy.
create policy "Users create own booking requests" on public.bookings for insert to authenticated with check ((select auth.uid()) = user_id);
