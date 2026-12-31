-- Runs inside a transaction that check.mjs rolls back.
do $$
declare a jsonb; b jsonb; x jsonb; ta text; tb text; tx text; ida uuid; crew jsonb; h jsonb; act uuid := gen_random_uuid(); priv uuid := gen_random_uuid();
  t date := current_date; g uuid; code text; ok boolean;
begin
  a := runfast_signup('ZZTest A', '#2347F5', 3, t); b := runfast_signup('ZZTest B', '#FF6B1A', 4, t); x := runfast_signup('ZZTest X', '#7B2FF2', 2, t);
  ta := a->>'token'; tb := b->>'token'; tx := x->>'token'; ida := (a->'me'->>'id')::uuid;
  h := runfast_home(ta, null, t);
  assert h->'crew' = 'null'::jsonb and jsonb_array_length(h->'people') = 1, 'alone before a crew';
  crew := runfast_crew_new(ta, 'ZZ crew');
  assert runfast_peek(crew->>'code')->>'name' = 'ZZ crew', 'peek';
  perform runfast_join(tb, lower(crew->>'code')); perform runfast_join(tb, crew->>'code');
  assert (runfast_home(tb, null, t)->'crew'->>'size')::int = 2, 'joining twice is one member';

  perform runfast_save(ta, act, jsonb_build_object('day', t, 'minutes', 30, 'miles', 2.5, 'effort', 5, 'note', ' hi ', 'private', false));
  perform runfast_save(ta, act, jsonb_build_object('day', t, 'minutes', 31.7, 'miles', 2.5, 'effort', 5, 'note', 'hi', 'private', false, 'title', '5k', 'started', now(), 'elapsed', 2000, 'gain', 14, 'high', 106, 'steps', null, 'bests', '{"1mi":600}'::jsonb, 'mini', 'M1 2L3 4', 'mine', 'M9 9L3 4',
    'track', '{"line":[[[1,2],[3,4]]],"marks":{"1mi":[1,2]},"shared":{"line":[],"marks":{}},"series":[],"splits":[]}'::jsonb));
  perform runfast_save(ta, priv, jsonb_build_object('day', t, 'minutes', 40, 'miles', 3, 'effort', null, 'note', null, 'private', true, 'bests', null, 'mini', null));
  -- maps: mine whole, a friend's without the home end, a stranger's not at all, and an edit keeps the map
  assert runfast_run(ta, act)->'track' ? 'line' and runfast_run(ta, act)->>'title' = '5k', 'I get my whole route';
  perform runfast_save(ta, act, jsonb_build_object('day', t, 'minutes', 31, 'miles', 2.5, 'effort', 5, 'note', 'hi', 'private', false));
  assert runfast_run(ta, act)->'track' ? 'line', 'an edit keeps the map';
  assert not (runfast_run(tb, act)->'track' ? 'line') and not (runfast_run(tb, act)->'track' ? 'marks') and runfast_run(tb, act)->'track' ? 'shared', 'a friend never gets the whole route';
  assert runfast_run(ta, act)->>'mini' = 'M9 9L3 4' and runfast_run(tb, act)->>'mini' = 'M1 2L3 4' and runfast_home(tb, null, t)::text not like '%M9 9%' and runfast_person(tb, ida)::text not like '%M9 9%', 'the whole shape is mine only, and an edit keeps both';
  ok := false; begin perform runfast_run(tx, act); exception when others then ok := true; end; assert ok, 'a stranger gets no run';
  ok := false; begin perform runfast_run(tb, priv); exception when others then ok := true; end; assert ok, 'nor a friend a private one';
  assert not has_table_privilege('anon', 'runfast.tracks', 'select') and not has_table_privilege('authenticated', 'runfast.tracks', 'select'), 'maps table is closed';
  ok := false; begin perform runfast_update_me(ta, 'ZZTest A', null, 'https://x.test/a.jpg'); exception when others then ok := true; end; assert ok, 'a photo is a photo, never a link';
  perform runfast_update_me(ta, 'ZZTest A', null, 'data:image/jpeg;base64,AAAA'); perform runfast_update_me(ta, 'ZZTest A', null, null);
  assert runfast_home(tb, null, t)::text like '%base64,AAAA%', 'a photo stays through a rename and friends see it';

  assert jsonb_array_length(runfast_home(ta, null, t)->'activities') = 2, 'I see both of mine, retried save lands once';
  assert jsonb_array_length(runfast_home(tb, null, t)->'activities') = 1, 'friend never sees the private one';
  assert jsonb_array_length(runfast_person(tb, ida)->'activities') = 1, 'nor on my page';
  assert jsonb_array_length(runfast_home(tx, null, t)->'activities') = 0, 'a stranger sees nothing';

  ok := false; begin perform runfast_person(tx, ida); exception when others then ok := true; end; assert ok, 'stranger blocked from my page';
  ok := false; begin perform runfast_cheer(tx, act, true); exception when others then ok := true; end; assert ok, 'stranger cannot cheer';
  ok := false; begin perform runfast_comment(tb, priv, 'x'); exception when others then ok := true; end; assert ok, 'friend cannot comment on private';
  ok := false; begin perform runfast_save(tb, act, jsonb_build_object('day', t, 'minutes', 5, 'miles', 1)); exception when others then ok := true; end; assert ok, 'friend cannot edit mine';
  perform runfast_delete(tb, act);
  assert exists (select 1 from runfast.activities where id = act and minutes = 31), 'friend cannot delete mine';
  ok := false; begin perform runfast_home('0123456789012345678901234567', null, t); exception when others then ok := true; end; assert ok, 'bad token refused';

  perform runfast_cheer(tb, act, true); perform runfast_cheer(tb, act, true); perform runfast_comment(tb, act, 'go');
  h := (select e from jsonb_array_elements(runfast_home(ta, null, t)->'activities') e where e->>'id' = act::text);
  assert jsonb_array_length(h->'cheers') = 1 and h->'comments'->0->>'body' = 'go', 'cheer once, comment shows';

  -- goals: changed inside its first week it is edited; later the old one is ended and kept
  g := (runfast_home(ta, null, t)->'people'->0->'goals'->0->>'id')::uuid;
  perform runfast_goal_set(ta, g, 'times', null, 5, t);
  assert (select count(*) from runfast.goals where person_id = ida) = 1, 'same week edits in place';
  update runfast.goals set started_on = t - 20 where id = g;
  perform runfast_goal_set(ta, g, 'miles', 'run', 6, t);
  assert (select count(*) from runfast.goals where person_id = ida and ended_on is null) = 1 and (select ended_on from runfast.goals where id = g) = t, 'old goal kept';
  ok := false; begin perform runfast_goal_end(ta, (select id from runfast.goals where person_id = ida and ended_on is null), t); exception when others then ok := true; end; assert ok, 'last goal stays';

  perform runfast_challenge_new(tb, (crew->>'id')::uuid, 'Jan', 'together', 'miles', null, 40, t, t + 30);
  assert jsonb_array_length(runfast_home(ta, null, t)->'challenges') = 1, 'challenge shows';
  ok := false; begin perform runfast_challenge_new(tx, (crew->>'id')::uuid, 'no', 'most', 'miles', null, null, t, t + 3); exception when others then ok := true; end; assert ok, 'stranger cannot start one';
  ok := false; begin perform runfast_challenge_delete(ta, (select id from runfast.challenges where crew_id = (crew->>'id')::uuid)); exception when others then ok := true; end; assert ok, 'only the starter removes it';

  code := runfast_link_code(ta);
  assert runfast_home(runfast_redeem_code(code)->>'token', null, t)->'me'->>'id' = ida::text, 'second device is me';
  ok := false; begin perform runfast_redeem_code(code); exception when others then ok := true; end; assert ok, 'a code works once';

  -- notes: only the writer's; editable until Dixon starts; a question comes back answered
  perform runfast_note_send(tb, priv, 'too small', 'Crew page', '{}'); perform runfast_note_send(tb, priv, 'text is too small', 'Crew page', '{}');
  assert jsonb_array_length(runfast_notes(tb)) = 1 and runfast_notes(tb)->0->>'words' = 'text is too small', 'a note edits in place';
  assert jsonb_array_length(runfast_notes(ta)) = 0, 'nobody else in the crew sees it';
  ok := false; begin perform runfast_note_send(ta, priv, 'mine now', 'x', '{}'); exception when others then ok := true; end; assert ok, 'cannot take over a note';
  perform runfast_note_remove(ta, priv); assert exists (select 1 from runfast.notes where id = priv), 'cannot remove hers';
  assert (runfast_home(tb, null, t)->>'news')::int = 0, 'nothing new yet';
  update runfast.notes set stage = 'question', reply = 'Which text?', options = '["All of it","The dates"]', desk_at = clock_timestamp() where id = priv;
  assert (runfast_home(tb, null, t)->>'news')::int = 1 and (runfast_home(ta, null, t)->>'news')::int = 0, 'the question is news to her only';
  perform runfast_note_answer(tb, priv, 'All of it');
  ok := false; begin perform runfast_note_answer(tb, priv, 'again'); exception when others then ok := true; end; assert ok, 'answered once';
  update runfast.notes set stage = 'working' where id = priv;
  perform runfast_note_send(tb, priv, 'text is too small', 'Crew page', '{}');
  ok := false; begin perform runfast_note_send(tb, priv, 'changed', 'Crew page', '{}'); exception when others then ok := true; end; assert ok, 'words are locked once started, a retry is not an error';
  ok := false; begin perform runfast_note_remove(tb, priv); exception when others then ok := true; end; assert ok, 'and it cannot be pulled out';
  assert not has_table_privilege('anon', 'runfast.notes', 'select'), 'notes table is closed';
  assert not has_function_privilege('anon', 'public.runfastdesk()', 'execute') and not has_function_privilege('authenticated', 'public.runfastdesk()', 'execute')
    and has_function_privilege('service_role', 'public.runfastdesk()', 'execute'), 'only the server key reads everyone''s notes';
  assert jsonb_typeof(runfastdesk()) = 'array', 'and it answers';

  -- the coach: friends see the race and nothing else about it, and only I can change it
  assert runfast_home(ta, null, t)->'plan' = 'null'::jsonb and runfast_home(ta, null, t)->'log' = '[]'::jsonb, 'no plan to start with';
  perform runfast_plan_set(ta, jsonb_build_object('race', '10k', 'day', t + 70, 'starts', t, 'off', '[{"why":"sick"}]'::jsonb));
  perform runfast_plan_set(ta, jsonb_build_object('race', '10k', 'day', t + 77, 'starts', t, 'off', '[{"why":"sick"}]'::jsonb));
  h := runfast_home(ta, null, t);
  assert h->'plan'->>'day' = (t + 77)::text and jsonb_array_length(h->'log') = 2 and h->'people'->0->'race'->>'race' = '10k', 'my plan, and all my runs for it, private ones too';
  h := runfast_home(tb, null, t);
  assert h->'plan' = 'null'::jsonb and h->'log' = '[]'::jsonb and h::text not like '%sick%' and runfast_person(tb, ida)::text not like '%sick%' and runfast_person(tb, ida)->'race'->>'race' = '10k', 'a friend sees the race, never that I was sick';
  ok := false; begin perform runfast_plan_set(ta, jsonb_build_object('race', 'ultra', 'day', t + 70, 'starts', t)); exception when others then ok := true; end; assert ok, 'only races it can coach';
  ok := false; begin perform runfast_plan_set('0123456789012345678901234567', null); exception when others then ok := true; end; assert ok, 'bad token refused';
  perform runfast_plan_set(tb, null); assert runfast_home(ta, null, t)->'plan'->>'race' = '10k', 'taking down mine leaves theirs';
  assert not has_table_privilege('anon', 'runfast.plans', 'select') and not has_table_privilege('authenticated', 'runfast.plans', 'select'), 'plans table is closed';

  perform runfast_leave(tb, (crew->>'id')::uuid);
  ok := false; begin perform runfast_person(tb, ida); exception when others then ok := true; end; assert ok, 'leaving closes the door';
  perform runfast_delete_me(ta);
  assert not exists (select 1 from runfast.activities where id in (act, priv)) and not exists (select 1 from runfast.crews where id = (crew->>'id')::uuid), 'delete me takes everything';
  assert not exists (select 1 from runfast.plans where person_id = ida), 'the plan too';
  assert not has_function_privilege('anon', 'runfast.who(text)', 'execute') and not has_schema_privilege('anon', 'runfast', 'usage')
    and not has_table_privilege('anon', 'runfast.activities', 'select') and has_function_privilege('anon', 'public.runfast_home(text,uuid,date)', 'execute'), 'only the front door is open';
end $$;
select 'all passed' as result;
