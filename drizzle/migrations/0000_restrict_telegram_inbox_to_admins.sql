DROP POLICY IF EXISTS "Authenticated users can view the inbox" ON public.telegram_inbox_messages;
DROP POLICY IF EXISTS "Authenticated users can review drafts" ON public.telegram_reply_drafts;
DROP POLICY IF EXISTS "Authenticated users can update draft status" ON public.telegram_reply_drafts;
DROP POLICY IF EXISTS "Authenticated users can view sent messages" ON public.telegram_sent_messages;
CREATE POLICY "Admins can view the inbox" ON public.telegram_inbox_messages FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins can review drafts" ON public.telegram_reply_drafts FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins can update draft status" ON public.telegram_reply_drafts FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins can view sent messages" ON public.telegram_sent_messages FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));