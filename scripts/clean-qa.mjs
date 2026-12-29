// Removes test people (names starting ZZ) and any crew left empty.
import { execFileSync } from 'node:child_process';
console.log(execFileSync('node', ['scripts/sb.mjs', 'sql', `with p as (delete from runfast.people where name like 'ZZ%' returning 1) select count(*) as people_removed from p`]).toString());
console.log(execFileSync('node', ['scripts/sb.mjs', 'sql', `with c as (delete from runfast.crews c where not exists (select 1 from runfast.members m where m.crew_id = c.id) returning 1) select (select count(*) from c) as crews_removed, (select count(*) from runfast.people) as people_left`]).toString());
