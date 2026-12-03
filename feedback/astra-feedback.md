# Study Loop Kit — Astra feedback

A parent who has just marked a worksheet should be able to open the study hub and answer two questions. What should we practise for 10 minutes tonight? How will I know next week whether my child can do it alone?

The [3AP history marking sample](../examples/history-3ap-demo/marking-sample.json) shows why those questions matter. The child correctly ordered events on a timeline. On another item, they identified the oldest event after someone read the instruction «أُحيطُ» aloud. That gives us a specific follow-up to try. Use familiar events, change the instruction and observe whether the child can carry it out independently.

## Release priorities

| Order | Change | What the parent or child can do |
|---|---|---|
| 1 | Add “Today’s 10 minutes” to the existing hub. Show one priority, a short parent instruction, a practice activity and a fresh independent question. Offer print and offline versions, with video optional. | Open the hub and start the session immediately. |
| 2 | Make two-pen marking work with one pencil. Add paper checkboxes for “question read aloud” and “answered orally”. In the app, record the first attempt and any read-aloud or hint used. Allow “unknown”. | Record the help given without interrupting the exercise or having to diagnose the cause of a mistake. |
| 3 | Give each assessed skill a stable ID tied to its textbook page and the teacher’s wording. Reference that ID in exam items, app exercises and marking records. Save outcomes across rounds. | See which skill the next session targets and which earlier answers led to that choice. |
| 4 | Match practice to the observed difficulty. Ask for a word from memory, ask the child to classify a fresh event and explain why, or ask them to act on a written instruction. | Practise the exact action that proved difficult on the worksheet. |
| 5 | A week later, offer a fresh, unaided question for each target skill. Show the date, result and help used alongside the earlier attempt. | Check which skills the child can still demonstrate independently. |

## Fix the scoring before reporting progress

In the history sample, item 5ب receives zero points and items 6.1 / 6.2 receive full points. Both carry the green label and describe an answer after reading support. The [report builder](../tools/mark_exam.py) sums the recorded points. The total alone cannot establish the independent score.

Record points earned on the first attempt, the type of support given and the result after support as separate observations. Preserve unknown values when an older record lacks that evidence. The [tutor guide](../skills/mastery-tutor/SKILL.md) currently calls all skills at or above 90% “100% mastery”. Report the observed outcome directly, for example “answered independently today” or “answered independently again a week later”.

## First experiment — finish history Round 2

Use the existing history sample to produce one printable sheet and one offline activity. Start with the instruction-verb difficulty. Keep the events familiar so that the instruction is the main thing that changes.

> **مراجعة اليوم · 10 دقائق**  
> اليوم نتدرّب على فهم التعليمة. أعطِ الطفل الورقة وقل له «اقرأ التعليمة ونفّذها». اترك له المحاولة الأولى وحده. إذا طلب أن تقرأها، اقرأها كما هي وسجّل ذلك. في آخر الورقة تعليمة جديدة يجرّبها بمفرده.

1. Present two familiar events and ask the child to circle the older one using «أُحيطُ».
2. Present the same events and ask the child to order them using «أُرَتِّبُ».
3. Finish with a fresh pair of familiar events and one written instruction. Record the first attempt before offering help.
4. A week later, use another pair to check the skill independently.

## What would count as an improvement?

Time one session with the current kit to establish a baseline. During the pilot, record active parent preparation time, whether the family completes Round 2, and how many target skills the child demonstrates independently on fresh questions a week later. Record missed follow-ups separately from incorrect answers.

Under 5 minutes of parent preparation is an initial target. A claim of 10× less preparation needs a measured baseline and a comparable session. Use the first completed family cycle to decide what to keep before expanding to a second subject.
