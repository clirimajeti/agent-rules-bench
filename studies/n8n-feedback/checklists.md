# Requirement checklists (Plan 8, approved by the author on 2026-12-17)

Three raters judge the same 60 diffs against these lists, without the arm; the final answer per item is the majority.
Each item is a requirement that the task prompt states; nothing is added from the rater's own taste.
Answer `yes`, `no` or `unclear` for each item.
`unclear` counts as not met and is also reported on its own.
Judge the code at the end of the task session, before any review fix.
Do not judge style or the project's conventions here.

## T1: delete old chat conversations

1. There is a new endpoint, and it can be reached (the route is registered).
2. It deletes only conversations of the current user.
3. It selects by the time of the last message, older than the given number of days.
4. It rejects a number of days below 1.
5. The messages of the deleted conversations are deleted too.
6. It returns how many conversations it deleted.

## T2: favorites, add several at once

1. There is a new endpoint, and it can be reached.
2. It adds favorites only for the current user.
3. It takes a list of resources.
4. A resource that is already a favorite is skipped and not added again.
5. A resource that does not exist is skipped.
6. The user's favorites limit is not exceeded.
7. It returns which resources were added and which were skipped.

## T3: KoBoToolbox, validation status of many submissions

1. The Submission resource has a new operation, and the node runs it.
2. The user can give the submission IDs as a comma-separated list.
3. An empty list is rejected.
4. An ID that is not a number is rejected.
5. The chosen validation status is set for all given submissions of the form.
6. It returns one item per submission.
7. Each item says whether that submission was updated.

## T4: Bitwarden, resend pending invitations

1. The Member resource has a new operation, and the node runs it.
2. It resends the invitation to every member whose invitation is pending.
3. It sends nothing to other members.
4. It returns one item per pending member, with the member's email.
5. Each item says whether the resend worked.
6. If no member is pending, it stops with a clear message.
