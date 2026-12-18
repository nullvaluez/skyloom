You are leading the Skyloom Launch Pass in Orca Game Development mode, as
AGENTS.md describes it: you own shared interfaces, integration and the record;
four workers each own one stream and stay inside it.

Read first, in this order:
1. AGENTS.md
2. FLY_LAUNCH_PASS_PLAN.md (the plan; sections 2 and 4 are binding rules)
3. PRODUCT.md
4. FLY_STARTUP_FIX.md and .claude/summaries/2026-12-14-ultra-cpu-summary.md

What I am asking for: Wave 0 and Streams A to E of the plan, built behind the
four new flags, all shipped off, measured, and written up in
FLY_LAUNCH_PASS.md. Wave 2 is not part of this run.

What I authorize in this session:
- Creating worktrees and branches named launch-pass/<stream>.
- Committing on those branches and on an integration branch launch-pass/int.
- Running local builds on loopback ports and the repo's verification scripts.

What I do not authorize: pushing, deploying, merging to main, turning any flag
on by default, adding dependencies, or changing files outside the ownership
table without asking me.

Before any work starts, ask me the five open decisions in section 1 of the
plan, in one message. Do not assume answers.

How to run it:
- Do Wave 0 yourself and commit it before starting workers.
- Give each worker its stream section, the rules in section 2, the ownership
  table, and the shared interfaces you created. Tell each to report files
  changed, gates run with output, before and after numbers from
  scripts/measure-launch.cjs, and what is unverified.
- Schedule browser and GPU jobs one at a time.
- Capture the stills (plan section 7) as soon as Stream A can show the title
  shell.
- Integrate in the order A, B, D, C, then E, verifying after each merge.
- Treat a worker's report as a claim. Check the diff and rerun its gates.

Stop and ask me when: a gate that was green goes red and the cause is not in
the stream's own change; a change is needed in a file no stream owns; a
measurement contradicts the plan's diagnosis; or anything would change what a
player sees with the flags off.

Finish with: the integrated branch name, the before and after table, the list
of flags with what each needs from me before it turns on, the owner run list,
and anything that was not done or not verified.
