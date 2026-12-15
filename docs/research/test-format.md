# Australian citizenship test: current format (researched 2026-12-15)

Tags: **[official]** = stated by Home Affairs (web page, booklet, ministerial release, the test-approval Determination, or the official practice-test app's own text/code). **[secondary]** = news, migration or prep sites. **[inferred]** = our reasoning from official material, not stated outright.

"Practice app" below means the official Home Affairs practice test at https://citizenshippracticetest.homeaffairs.gov.au/, which Home Affairs says "is designed to look and feel like the official test". Its behaviour was read from its shipped JavaScript bundle on 2026-12-15.

## Spec summary

### Format
- 20 multiple-choice questions per test. [official]
- The 20 **include** 5 Australian-values questions (20 in total, not 20 + 5). [official]
- 3 answer options per question, exactly one correct. [inferred]: all 20 questions in the official practice bank have exactly 3 options and a single correct answer. No Home Affairs prose states the number of options.
- Time limit: 45 minutes (Standard Test). [official]
- Optional mode: an Assisted Test with a 90-minute limit and the same questions and pass rules. [official]
- English only. [official]
- Questions are randomly selected from a confidential bank, and every question is based on the testable section (Parts 1–4) of *Our Common Bond*. [official]

### Scoring and pass rule
- `pass = (valuesCorrect == 5) && (totalCorrect >= 15)`. [official]
  - The overall threshold is ≥ 75%, i.e. ≥ 15/20. [official]
  - All 5 values questions must be correct (100%). Failing any one values question fails the test, even at 19/20. [official]
- Values questions count toward the overall 15/20 as well as the 5/5 rule. [official, from the practice app's scoring code; implied by the Determination]
- An unanswered question scores as incorrect. [official, from practice app code]
- There is no negative marking and no partial credit. [official, from practice app code]

### Question distribution
- Use 5 questions from each of the 4 parts: Part 1 (Australia and its people), Part 2 (Australia's democratic beliefs, rights and liberties), Part 3 (Government and the law in Australia), Part 4 (Australian values). [inferred]
  - Only "5 values questions" (Part 4) is published.
  - The Determination requires only "a spread of questions from different parts".
  - The official practice test is exactly 5/5/5/5, and its result screen hard-codes "/5" for every part.
- Order questions by part (Part 1 → 4). Shuffle questions within each part and shuffle the answer options. This puts the values questions at Q16–20. [official for the practice app; inferred for the real test]
- Show the part name (e.g. "Part 4 - Australian values") as a small label above each question. [official for the practice app; inferred for the real test]
- Part 5 ("Australia today") and Part 6 ("Our Australian story") are non-testable. Never generate exam questions from them. [official]

### Exam UI
These behaviours come from the practice app's code. They are inferred to match the real test.

- **Layout.** One question per screen. [official, practice app]
  - A left sidebar lists "Question 1" to "Question 20". Each has a status icon with tooltip: "Not started", "Answered" or "Marked for review". Clicking an item jumps to that question.
- **Navigation.** "Previous" and "Next" buttons; Previous is hidden on Q1 and Next is hidden on Q20. Questions can be answered in any order. [official, practice app]
- **Changing answers.** Answers can be changed at any time before submitting. Answers are radio buttons, so once one is chosen it can be changed but not cleared. [official, practice app]
- **Flagging.** A "Review later" checkbox marks or unmarks the current question for review, with tooltips "Mark this question" and "Remove the Mark from this question". The flag does not affect scoring. [official, practice app]
- **Skipping.** You can skip and come back later. [official, practice app]
- **Submit.** The Submit button is **disabled until all 20 questions are answered** (tooltip "You must answer all questions"). [official, practice app]
  - Clicking Submit opens a confirm dialog, "Warning: Are you ready to submit your test attempt?", with Yes / No.
  - There is no separate review-summary screen; the sidebar acts as the review.
- **Status bar.** Shows "{n} of 20 questions answered" and "Time remaining: HH:MM:SS", counting down from 00:45:00. [official, practice app]
- **10-minute warning.** At 10:00 remaining, a modal appears: "Warning: The time limit of this assessment will be reached in 10 minutes." [OK]. [official, practice app]
- **Timeout.** At 00:00, an alert modal appears: "Warning: The assessment time limit has expired. It will now continue automatically." [OK]. [official, practice app]
  - The test auto-submits when OK is clicked or after 30 seconds.
  - Unanswered questions are marked wrong.
  - One prep site claims the real test does not auto-submit [secondary]. That conflicts with the official app, and we follow the app.
- **Accessibility tools.** [official, practice app]
  - "Listen" (text-to-speech) with play/pause/stop, speed and volume controls.
  - A high-contrast toggle.
  - A font-size increase.
- The real test centre offers text-to-speech and headphones. [official]

### Results screen
- The result is shown on screen immediately after the test is completed. [official]
- The practice-app result screen shows the following. This is inferred to mirror the real test. [official for the practice app]
  - "TEST RESULT: PASS" or "TEST RESULT: FAIL" (green tick or red icon).
  - "Correct Australian values questions: n/5 (p%)".
  - "Overall mark: n/20 (p%)". Percentages are floored.
  - A table with one row per part: part name, progress bar, and "n/5".
  - The rule text: "To pass the test, you must get 5/5 (100%) in the Australian values questions and at least 15/20 (75%) correct in the overall mark."
  - "What's next? Raise your hand to let a Test Facilitator know that you are finished."
  - An "Exit" button, which leads to "This window may now be closed".
- No per-question feedback: the practice app does not show which questions were wrong or what the correct answers are. [official for the practice app]
- We infer the real test is the same. [inferred] This rests on:
  - the practice result screen;
  - Home Affairs' "Your result will be displayed on the screen";
  - Schedule 5 of the Determination (the questions and answers) being FOI-exempt;
  - a Home Affairs spokesperson telling SBS in 2018 that "all questions and answers are confidential".

  No official source explicitly says the real result screen omits correct answers.
- Our site's per-question feedback and tutoring are therefore an addition, not a replication.

### Re-sits and logistics
- Failing does not affect your visa. Home Affairs books another appointment at no extra cost, and the test fee is included in the application fee. [official]
- After failing at three appointments, the application **may** be refused. [official]
- Same-day re-attempts are not mentioned on the current official pages. "Extra test attempts" is listed only as an approved accommodation for some Assisted Test candidates. [official]
  - In 2018 a Home Affairs spokesperson told SBS that "A person is allowed to attempt to pass the test on three occasions on the one day." [secondary, dated 2018; not on current pages]
- A successful test result is valid indefinitely. [official]
- The test is generally required for conferral applicants aged 18–59. It is taken on a department computer or tablet at a Home Affairs or Services Australia office. [official]
- No phones, notes or talking during the test; breaking the rules can mean failure or refusal. [official]
- The booklet comes in English plus 40 community languages; the test itself is English only. [official]

### Official resources
- Booklet, testable section (English): https://immi.homeaffairs.gov.au/citizenship-subsite/files/our-common-bond-testable.pdf [official]
- Booklet, non-testable section: https://immi.homeaffairs.gov.au/citizenship-subsite/files/our-common-bond-non-testable.pdf [official]
- Official practice test: https://citizenshippracticetest.homeaffairs.gov.au/ [official]

### What changed since Nov 2020
- **No format or scoring change was found for 2024–2026.** [inferred: from comparing the June 2026 archived test page with the current one, plus news searches]
  - The question count, time limit, 75% threshold and values rule are unchanged.
  - The test page was revised between 8 Jun 2026 and its "last updated 10/11/2026" stamp. The edits were non-format: rewording, an expanded Assisted Test section, the term "Test Facilitator", reworded exemptions and conduct rules.
  - The rule is now phrased "5/5 (100%)" and "15/20 (75%)". The June 2026 version said "all 5 … and … at least 75% overall".
- The booklet PDF was re-issued in Nov 2024 (created 23 Oct 2024, modified 4 Nov 2024). The practice bank refers to "the King of Australia". [official]
- The practice-test site at its current address was first archived in March 2026. [inferred from the Wayback Machine]

---

## Evidence

### 1. Number of questions, options, time limit

**Home Affairs, "Learn about the citizenship test"** (page last updated 10/11/2026 9:27 AM)
https://immi.homeaffairs.gov.au/citizenship/test-and-interview/learn-about-citizenship-interview-and-test/learn-about-citizenship-test
> "To pass the test you must:
> - answer 20 multiple choice questions
> - answer 5/5 (100%) of the Australian values questions correctly
> - achieve an overall mark of at least 15/20 (75%).
>
> You will have 45 minutes to complete the test."

The video transcript on the same page says:
> "The test takes 45 minutes and includes 20 computer-based multiple choice questions."

**Home Affairs, "Learn about the citizenship interview and test"** (last updated 10/11/2026)
https://immi.homeaffairs.gov.au/citizenship/test-and-interview/learn-about-citizenship-interview-and-test
> "The citizenship test is in English only and consists of 20 multiple choice questions. The department will give you either a computer or a tablet to take the test."

**Test-approval Determination: Australian Citizenship (LIN 20/085: Approval of a Citizenship Test) Determination 2020**, Compilation No. 2, in force 17 June 2023. This is the legal instrument made under s 23A(1) of the *Australian Citizenship Act 2007*. Amendments after June 2023 are unknown, but the current web pages are consistent with it.
https://www.homeaffairs.gov.au/foi/files/2024/fa-240100351-document-released.PDF
- s 7(2): "The computer program … must randomly select 20 questions, of which 5 questions must be values questions, to be answered by the applicant from the approved questions and answers specified in Schedule 5."
- s 7(3): "The questions are derived from the content of the testable section of the resource book."
- s 7(5): "The Standard Test questions and multiple-choice answers are in English."
- s 9: "an applicant must complete the Standard Test within 45 minutes of starting the test, regardless of whether the applicant receives assistance".
- s 15 (Assisted Test): "an applicant must complete the Assisted Test within 90 minutes of starting the test."
- Schedule 5 (the question bank) is marked "FOI-exempt" and is not public.

**Options per question.** No official prose states the number of options. In the official practice-test bank (JS module 69385 on citizenshippracticetest.homeaffairs.gov.au), every one of the 20 questions has exactly 3 options and a single `answer`. Example:
> `{category:"Part 1 - Australia and its people",question:"What is Australia's capital city?",options:["Canberra.","Brisbane.","Perth."],answer:"Canberra."}`

**Booklet wording caveat.** The booklet (p. 3) says:
> "It consists of 20 randomly selected questions; and as of 15 November 2020, it will also include five questions on Australian values."

Read alone, this could suggest 20 + 5. Every other official source says 20 in total, including 5 values questions:
- the Determination: "20 questions, of which 5 questions must be values questions";
- the 2020 ministerial release (below);
- the official podcast transcript: "The citizenship test consists of 20 randomly selected questions, including five questions on Australian values." (https://immi.homeaffairs.gov.au/citizenship-subsite/Pages/Test-and-interview/transcript-episode1.aspx)

### 2. Pass rules

- Home Affairs test page (quoted above): "answer 5/5 (100%) of the Australian values questions correctly" and "achieve an overall mark of at least 15/20 (75%)". [official]
- Determination s 11(1)(a): "answer at least 75 percent of the test questions correctly".
- Determination s 18: "in addition to satisfying sections 11 or 17, an applicant must correctly answer 100 percent of the values questions, in order to successfully complete the test." The note to s 18 reads: "Each test will consist of 20 questions, with 5 randomly selected values questions". [official]
- Booklet p. 3: "To pass the test, you must answer all five of the values questions correctly, with a mark of at least 75 per cent overall." [official]
- **Origin of the rule.** Ministerial media release, 16 Sep 2020, Alan Tudge, "Focus on values in updated Australian Citizenship Test" (https://minister.homeaffairs.gov.au/alantudge/Pages/focus-on-values-in-updated-australian-citizenship-test.aspx):
  > "From 15 November 2020, there will be an updated Australian Citizenship Test … The updated Citizenship Test will comprise 20 multiple-choice questions, including five questions on Australian values. A person will be required to correctly answer all five of the questions on Australian values, with a mark of at least 75 per cent overall, to pass the test."
- **Exact pass logic in the official practice app** (result-page bundle):
  > `S=5===c["Part 4 - Australian values"]&&C>=15`

  Here `c` maps each part to its number correct and `C` is the sum over all parts.
- **Practice app scoring.** Each question scores `+(answer === correctAnswer)`. An unanswered question has answer `""`, so it scores 0.

### 3. Testable vs non-testable parts, and distribution

**Testable section.** Booklet p. 3 (https://immi.homeaffairs.gov.au/citizenship-subsite/files/our-common-bond-testable.pdf):
> "All the information you need to know to pass the citizenship test is in the first four parts of this book: Part 1—Australia and its people; Part 2—Australia's democratic beliefs, rights and liberties; Part 3—Government and the law in Australia; Part 4—Australian values."

The testable PDF also contains a "Glossary of testable section" (pp. 40–43), followed by "The end of the testable section".

**Non-testable section** (https://immi.homeaffairs.gov.au/citizenship-subsite/files/our-common-bond-non-testable.pdf):
> "The non-testable section has important information to help you understand the history and culture of Australia. You will not be tested on this information. Part 5—Australia today; Part 6—Our Australian story".

**Distribution.**
- **Published:** only that 5 of the 20 are values questions.
- **Determination s 7(4):** "Each Standard Test includes a spread of questions from different parts of the testable section of the resource book." No per-part counts are given.
- **Official practice test:** its bank is exactly 20 questions, 5 per part. The bundle code groups the bank by `category`, shuffles each group, concatenates the groups in part order, shuffles each question's options, and takes the first 20. The result screen shows each part as "n/5" with a progress bar of width `r/5*100%`.
- **Conclusion:** a 5/5/5/5 split is **[inferred]** for the real test. It is the best available model, but Home Affairs does not publish it for the real test.

The Home Affairs "Prepare for the test" page (last updated 10/11/2026) also lists the four testable areas:
> "Questions in the citizenship test are based on: Australia and its people; Australia's democratic beliefs, rights and liberties; government and the law in Australia; an understanding and commitment to Australian values based on freedom, respect and equality."

### 4. Exam UI behaviour

**Primary evidence: the official practice test.** Landing page text at https://citizenshippracticetest.homeaffairs.gov.au/:
> "Welcome to the Australian Citizenship PRACTICE Test. This is a sample test only. The questions will be different on the day of the test. … You will have 45 minutes to answer 20 multiple choice questions. During the test, you can: answer the questions in any order; skip questions and come back to them later if you are unsure. You cannot: refer to books, notes or other written materials; use mobile phones or other electronic devices. To pass the test, you must: answer 5/5 (100%) of the Australian values questions correctly; achieve an overall mark of at least 15/20 (75%)."

Home Affairs, "Prepare for the test" (https://immi.homeaffairs.gov.au/citizenship/test-and-interview/prepare-for-test):
> "The citizenship practice test is designed to look and feel like the official test. It is a sample test only."

**UI details read from the practice app's `/test/` page and JS bundle:**

| Element | Behaviour |
|---|---|
| Layout | A sidebar list "Question 1" … "Question 20", plus the current question pane with the part label (80% font) above the question text and radio options. |
| Sidebar status | Icon plus tooltip: "Not started" / "Answered" / "Marked for review" (the review state takes precedence). Clicking jumps to that question. The sidebar is hidden below a 768px viewport width. |
| Navigation | "Previous" (tooltip "Previous question", hidden on Q1) and "Next" (tooltip "Next question", hidden on Q20). |
| Change answer | The radio group's onChange overwrites the stored answer. There is no clear or deselect control. |
| Flag | Checkbox "Review later" (tooltip "Mark this question" / "Remove the Mark from this question"). |
| Answered counter | "{n} of 20 questions answered". It increments only the first time a question is answered. |
| Timer | "Time remaining: HH:MM:SS", starting at 00:45:00 and computed from wall-clock time since the test page mounted. |
| Submit | Disabled while answered < 20 (tooltip "You must answer all questions"). When enabled (tooltip "Submit your answers"), it opens the dialog "Warning / Are you ready to submit your test attempt?" [Yes] [No]. |
| 10-min warning | At exactly 600 s remaining: "Warning / The time limit of this assessment will be reached in 10 minutes." [OK] |
| Timeout | At 0 s: an alert dialog "Warning / The assessment time limit has expired. It will now continue automatically." [OK]. It auto-continues after a 30 s countdown or on OK, and scores whatever has been answered; blanks are wrong. |
| Accessibility | "Listen" (text-to-speech: Play, Pause, Stop, Jump backward/forward, Reading speed, Volume, "Read the screen"); a "Change to High Contrast" toggle; "Increase Font Size" (24px up to 32px). |

**Real test, official statements:**
- The booklet (p. 4) says: "Text-to-speech technology, which you can use to listen to the questions and choice of answers, is also available."
- The test page says a Test Facilitator can show you how to use the device, operate it for you, give you headphones, read the questions aloud, and select answers you give verbally.
- The June 2026 version of the page listed the rule "Complete the test attempt within 45 minutes (or within 90 minutes for an Assisted Test)".

**Secondary sources on the real-test UI** (lower weight):
- AussieReady, "Test format", updated 26 Mar 2026 (https://aussieready.com.au/study-guide/test-format):
  - "You can navigate back to previous questions at any time and change your answers before you submit."
  - The test does not auto-submit when time runs out. **This conflicts with the official practice app's auto-submit on timeout. We follow the official app.**
  - It describes a timer at the top of the screen and a question counter.
  - It does not mention flagging.

### 5. Results

**Official, real test.** Test page, "What happens at your appointment":
> "You will use a computer or tablet device to take the test. Your result will be displayed on the screen after you complete the test."

The Determination, Schedule 1, cl 2(1)(d), lists among the invigilator's roles: "provide the test results to a client who has completed a test".

**Official practice-app result screen** (`/result/`, bundle text):
- "TEST RESULT: PASS" / "TEST RESULT: FAIL"
- "Correct Australian values questions: n/5 (p%)"
- "Overall mark: n/20 (p%)"
- A table (aria-label "Result details") with one row per part, e.g. "Part 1 - Australia and its people", a bar, and "n/5"
- Info box: "To pass the test, you must get 5/5 (100%) in the *Australian values* questions and at least 15/20 (75%) correct in the overall mark."
- "What's next? Raise your hand to let a Test Facilitator know that you are finished."
- "Exit" button (tooltip "Close the browser"), leading to "This window may now be closed"

There is no per-question breakdown, no list of wrong answers and no correct answers. The "Raise your hand … Test Facilitator" text shows the result screen is modelled on the test-centre experience, so we infer the real test shows the same kind of summary. **[inferred]**

**Correct answers are not disclosed (inferred for the real test):**
- Schedule 5 of the Determination (the questions and answers) is FOI-exempt. [official]
- SBS News, "Exclusive: There's a mistake in the Australian citizenship test", Nick Baker, 17 May 2018 (https://www.sbs.com.au/news/exclusive-there-s-a-mistake-in-the-australian-citizenship-test/b95ac946-27e8-48cf-91fa-40d44fe46fee), quotes a Home Affairs spokesperson [secondary]:
  > "To maintain the integrity of the citizenship test, all questions and answers are confidential. It would be inappropriate for the Department of Home Affairs to comment further on the contents of the citizenship test."
- No official source explicitly describes the real result screen beyond "Your result will be displayed on the screen".

### 6. Re-sits, languages, other realism details

**After the test** (official test page, 10/11/2026):
> "If you do not pass the test: This will not affect your visa. You can continue living in Australia. We will book another appointment for you at no extra cost. … If you do not pass the test after three appointments, we may refuse your application."

> "There is no extra cost to sit the citizenship test. The citizenship application fee that you paid includes the test."

**Same-day attempts.**
- The current pages do not mention same-day re-attempts.
- For approved Assisted Test candidates, "Additional accommodations may include: … extra test attempts; a rest break between test attempts." [official]
- SBS News, 17 May 2018 (same article as above), quotes the department [secondary]:
  > "A person is allowed to attempt to pass the test on three occasions on the one day. They may attempt the test a number of times."

  This predates the 2020 test and is not reflected on current pages.

**Validity.** Determination s 11(3): "A successful Standard Test result is valid indefinitely." [official]

**Who sits the test** (official test page):
> "If you are aged between 18 and 59 years on the day we receive your application for citizenship by conferral, you are generally required to sit the test."

Exemptions:
- under 18 or 60 and over;
- some children of former citizens;
- people born in Papua before 16 Sep 1975 to an Australian-born citizen;
- stateless people born in Australia;
- people with a permanent or enduring physical or mental incapacity;
- people with a permanent loss or substantial impairment of hearing, speech or sight.

**Assisted Test** (official test page):
> "If you sit an Assisted Test, you will have 90 minutes instead of the standard 45 minutes."

Eligibility:
- it was asked for in the application; and
- the applicant has completed ≥ 400 hours of AMEP English tuition, or has a physical or cognitive impairment that prevents sitting the Standard Test even with Test Facilitator support (health-practitioner evidence required).

The Determination applies the same 75% and 100%-values rules to both tests (ss 17, 18).

**Test rules** (official):
> "Do not use mobile phones or other electronic devices (such as laptops, cameras, smart watches or smart glasses); Do not talk to other people, other than the Test Facilitator, during the test; Do not use books, notes or any other materials to help during the test; Do not copy answers from another person. If you do not follow the rules, we may decide that you have not successfully completed the test and refuse your application."

**Venue and logistics** (official):
- Arrive 10 minutes early.
- Bring original photo ID and the appointment letter (paper or on a phone).
- Identity is confirmed and a photo is taken before the test.
- No children are allowed in the test centre.
- The test is held at departmental offices in most capital cities and some Services Australia (Centrelink) offices; overseas posts in exceptional circumstances.

**Languages** (official, "Our Common Bond" page, https://immi.homeaffairs.gov.au/citizenship/test-and-interview/our-common-bond):
> "The test is conducted in English only. To help you prepare for the test, Australian Citizenship: Our Common Bond is available in 40 community languages."

Translated testable PDFs follow the pattern `https://immi.homeaffairs.gov.au/citizenship-subsite/files/our-common-bond-testable-<language>.pdf` (e.g. `-arabic`, `-chinese-simplified`, `-hindi`, `-vietnamese`).

**Other official prep resources** (official, "Prepare for the test" page):
- the Our Common Bond podcast: https://immi.homeaffairs.gov.au/citizenship/test-and-interview/listen-to-podcast
- the AMEPOnline citizenship modules: https://ameponline.homeaffairs.gov.au/course/index.php?categoryid=14

### 7. Official URLs

| Resource | URL | Notes |
|---|---|---|
| Booklet, testable section (English) | https://immi.homeaffairs.gov.au/citizenship-subsite/files/our-common-bond-testable.pdf | 50 pp. PDF title "Australian Citizenship - Our Common Bond \| TESTABLE". Created 23 Oct 2024, modified 4 Nov 2024, server Last-Modified 15 Nov 2024. Contains no practice questions. |
| Booklet, non-testable section | https://immi.homeaffairs.gov.au/citizenship-subsite/files/our-common-bond-non-testable.pdf | Parts 5–6, 46 pp. |
| Booklet landing page (+ 40 languages) | https://immi.homeaffairs.gov.au/citizenship/test-and-interview/our-common-bond | Last updated 15/11/2024. |
| Official practice test | https://citizenshippracticetest.homeaffairs.gov.au/ (test at `/test/`, result at `/result/`) | Next.js and Fluent UI app with a fixed 20-question bank. First archived March 2026. |
| Learn about the citizenship test | https://immi.homeaffairs.gov.au/citizenship/test-and-interview/learn-about-citizenship-interview-and-test/learn-about-citizenship-test | Last updated 10/11/2026. |
| Prepare for the test | https://immi.homeaffairs.gov.au/citizenship/test-and-interview/prepare-for-test | Last updated 10/11/2026. |
| Test-approval Determination (FOI release) | https://www.homeaffairs.gov.au/foi/files/2024/fa-240100351-document-released.PDF | LIN 20/085, Compilation No. 2 (June 2023). |
| 2020 values-test announcement | https://minister.homeaffairs.gov.au/alantudge/Pages/focus-on-values-in-updated-australian-citizenship-test.aspx | 16 Sep 2020. |

### Change check (2024–2026)

**June 2026 vs current test page.** The Wayback snapshot of 8 Jun 2026 (page "Last updated 24/07/2025"), https://web.archive.org/web/20260608204004/https://immi.homeaffairs.gov.au/citizenship/test-and-interview/learn-about-citizenship-interview-and-test/learn-about-citizenship-test, was compared with the live page (last updated 10/11/2026).

Old wording:
> "To pass the test you must: answer 20 multiple choice questions; answer all 5 of the Australian values questions correctly, and get a mark of at least 75% overall."

The old page also had a rule "Complete the test attempt within 45 minutes (or within 90 minutes for an Assisted Test)".

Revisions between the two versions (all non-format):
- the pass-rule phrasing (5/5, 15/20);
- a new "Test Facilitator" support list;
- an expanded Assisted Test section (AMEP hours table, impairment examples, additional accommodations, request form);
- reworded exemptions ("unable to sit the test due to an incapacity or impairment" became two specific incapacity and impairment items);
- a changed rule-breach consequence ("we will ask you to leave without completing the test" became "we may decide that you have not successfully completed the test and refuse your application");
- reworded ID and arrival rules (appointment letter required, arrive 10 minutes early).

**The question count, time limit, 75% threshold and 5/5 values rule are unchanged.**

**News search.** Searches of news (SBS, ABC, minister.homeaffairs.gov.au) for 2025–2026 found no announced change to the test format. A 2026 regulation amendment (F2026L00874) concerned fees and routine matters. [secondary/official mix; no format change found]

**Secondary prep sites** (2026: racc.net.au, australiancitizenshiptest.com.au, oneaustraliagroup.com) all describe 20 questions, 45 minutes, 15/20 and all 5 values correct. [secondary]
