# Australian Citizenship: Our Common Bond: extracted testable text

These files contain the testable section of the official citizenship test resource booklet as clean markdown. The text is verbatim at sentence level, so a question's `sourceQuote` can be checked with a plain substring match.

## Source

| Item | Value |
| --- | --- |
| Testable PDF (extracted) | https://immi.homeaffairs.gov.au/citizenship-subsite/files/our-common-bond-testable.pdf |
| Non-testable PDF (used for scoping only, not extracted) | https://immi.homeaffairs.gov.au/citizenship-subsite/files/our-common-bond-non-testable.pdf |
| Official landing page | https://immi.homeaffairs.gov.au/citizenship/test-and-interview/our-common-bond (page footer: "Last updated: 15/11/2024 2:24 PM") |
| Official practice test | https://citizenshippracticetest.homeaffairs.gov.au/ |
| Downloaded | 2026-12-15 |
| Date printed in the booklet | "© Commonwealth of Australia 2020". This is the only date printed. There is no edition number or month. |
| PDF metadata | Title "Australian Citizenship - Our Common Bond \| TESTABLE"; created 2024-10-23 15:55 AEDT, modified 2024-11-04 09:35 AEDT (Adobe InDesign 18.2); 50 A4 pages |
| SHA-256 (testable PDF) | `c5d70f7274a856ee424e6f9975477430363e7d32b7226b0dbafb4ad0f73e9ede` (14,186,807 bytes) |
| SHA-256 (non-testable PDF) | `64f55e0c92fd1de605f9dc6d7393a70b071f9419120ba1ae96bca53b38fd2a32` (8,511,517 bytes) |

**Edition note:** The copyright line still says 2020, but the content is the revised text from late 2024. It names "His Majesty King Charles III" as Head of State and spells "Türkiye". On 2026-12-15 the landing page linked only this English testable PDF, and no newer English edition was found. If the PDF's SHA-256 changes, re-extract the text.

## Files

| File | Content | Printed pages | Words (approx.) | Lines |
| --- | --- | --- | --- | --- |
| `part1-australia-and-its-people.md` | Part 1: Australia and its people | 8-16 | 2,130 | 216 |
| `part2-democratic-beliefs-rights-liberties.md` | Part 2: Australia's democratic beliefs, rights and liberties | 18-22 | 1,700 | 161 |
| `part3-government-and-the-law.md` | Part 3: Government and the law in Australia | 24-32 | 2,920 | 317 |
| `part4-australian-values.md` | Part 4: Australian values, including the "Our values" statements and "Our community" | 34-39 | 1,990 | 137 |
| `glossary-testable-section.md` | Glossary of testable section (52 terms) | 40-43 | 1,460 | 323 |
| `official-practice-questions.md` | The 20 questions from the official Home Affairs practice test, with correct answers | n/a | n/a | 261 |

Word counts are for the booklet text only. They exclude markdown markers and HTML comments. Printed page numbers are the booklet's own numbers; PDF page = printed page + 2. Each file has `<!-- page N -->` markers that give the printed page number.

## Testable and non-testable content

The booklet defines the testable section itself (printed p.3): "All the information you need to know to pass the citizenship test is in the first four parts of this book:". A bulleted list follows: Part 1-Australia and its people, Part 2-Australia's democratic beliefs, rights and liberties, Part 3-Government and the law in Australia, and Part 4-Australian values.

Divider pages mark where it begins and ends: "The start of the testable section" is on p.6 and "The end of the testable section" is on p.44.

- **Testable (extracted):** Parts 1-4 (pp.7-39) and the "Glossary of testable section" (pp.40-43). The glossary sits inside the start and end markers, so it is extracted too, as its own file. Some facts appear only in the glossary, such as "approximately three per cent" and "Sydney Cove".
- **Not testable (not extracted):**
  - Front matter in the testable PDF (pp.2-5): "A message to you", "Becoming an Australian citizen", "The Australian citizenship test", "The Australian Citizenship Pledge" and "The Australian citizenship ceremony".
  - Back matter (pp.45-47): "For more information" and "Acknowledgments".
  - The whole non-testable PDF: Part 5 "Australia today", Part 6 "Our Australian story" and its glossary. That PDF says: "You will not be tested on this information."
- **Facts that appear only in the non-testable front matter (do not use them as a sourceQuote):**
  - The test format: "It consists of 20 randomly selected questions; and as of 15 November 2020, it will also include five questions on Australian values." and "To pass the test, you must answer all five of the values questions correctly, with a mark of at least 75 per cent overall." The official practice test site describes the format as 20 multiple choice questions in 45 minutes. To pass you must get 5/5 values questions right and score at least 15/20 (75%).
  - "People from more than 200 countries have made Australia their home."
  - The wording of the Pledge, the 'under God' option, and "You do not become an Australian citizen until you have made your pledge of commitment to Australia."
  - "Generally, your ceremony will be held within six months from the time your application is approved."

## How the text was extracted

1. Both `pdftotext -layout` and plain `pdftotext` (poppler, `/opt/homebrew/bin/pdftotext`) were run. Neither gives the right reading order on two-column pages. Plain mode interleaves the columns on several two-column pages, for example pp.9, 13, 21, 27 and 31. Layout mode puts the left and right columns side by side on each line.
2. The reading order was rebuilt from `pdftotext -bbox-layout` word coordinates instead:
   - Each page is split into full-width bands and left and right columns. In each band the left column is read before the right.
   - Paragraphs are split where there is a vertical gap or a change in line height.
   - Heading levels come from line height, which stands in for font size.
3. The result was checked against the plain `pdftotext` output, which was produced independently:
   - Every content line in the five booklet files is an exact substring of the normalised plain output (whole paragraphs, after whitespace is collapsed). The only exceptions are the "Part N:" prefixes of the four part titles, which come from the booklet's Contents page.
   - A word-by-word comparison found only these source words missing: the map labels on p.10 and four photo captions. The only added words are "Part 1/2/3/4" in the part titles.
   - The ü in "Türkiye" is the only non-ASCII character in any of the five booklet files.

## Normalisation rules applied

1. **Quotes:** ‘ and ’ became `'`. “ and ” would become `"`, but the testable text contains none.
2. **Dashes:** each em dash (—) and en dash (–) was replaced by one `-`, character for character. No spaces were added or removed. So "green and gold—the colours" became `green and gold-the colours`, "Responsibilities—what you will give Australia" became `Responsibilities-what you will give Australia`, and "volunteering – to look out" became `volunteering - to look out`.
3. **Line wraps:** wrapped lines were joined with single spaces, and all whitespace runs were collapsed to one space. Each paragraph, bullet item, numbered step, table cell, glossary definition and glossary example is on exactly one line. No word in the testable text was hyphenated across a line break. Every hyphen in the files is the booklet's own (age-old, wine-growing, self-governing, hand-held, 2019-20).
4. **Bullets:** • items became markdown `- ` list items.
5. **Removed:**
   - The running footer "Australian Citizenship: Our Common Bond" and page numbers.
   - The part title pages (PART ONE ... PART FOUR, including the "PART T WO" letter-spacing artefact).
   - The start and end divider pages of the testable section.
   - The map labels on p.10. The same state and capital names are kept in the table on that page.
   - The photo captions "The Australian Constitution" (p.25), "His Majesty King Charles III" (p.26), and "The House of Representatives" and "The Senate" (p.28).
6. **Structure added (not booklet text):**
   - The `# Part N: ...` titles use the Contents wording. Below them, heading levels follow the booklet's heading sizes, measured as bbox line heights of about 29, 19 and 16 pt. The largest becomes `##` and the middle size `###`. The smallest becomes `####` when it falls under a `###` heading (the "Responsibilities" and "Privileges" detail in Part 2) and `###` everywhere else (for example the flag, symbol and leader headings).
   - HTML comments give the source and page markers.
   - The states/capitals table is two markdown tables. The header rows "State | Capital city" and "Territory | Capital city" are the booklet's own.
   - The p.30 law-making flowchart is a numbered list 1-4. The numbers are ours.
   - The p.39 bushfire call-out box is a blockquote. It has no heading in the booklet and is not part of "Loyalty to Australia", even though it follows that section in `part4-australian-values.md`. Cite it as the unheaded call-out in "Our community".
   - In the glossary, each term is a `###` heading, the definition is a paragraph, and the booklet's example sentence is a `>` blockquote.
   - In the anthem, each sung line is on its own line and a blank line separates the verses.
   - The "Who are some of Australia's leaders?" two-column list (p.27) is a `###` heading per role, followed by its one-line description.
7. **Kept as printed:** "Türkiye", and every booklet quirk listed below.

### Notes for the validator and question writers

- Apply the same normalisation to a `sourceQuote` before matching: ‘ ’ → `'`, “ ” → `"`, — – → `-`, then collapse whitespace.
- A `sourceQuote` must lie inside one line. It cannot span two paragraphs, list items, table cells or anthem lines, or a heading and its body.
- Some section headings appear in both Part 2 and Part 4: "Parliamentary democracy", "Freedom of association", "Freedom of religion" and "Equality of opportunity and a 'fair go'". Cite a section by file and heading.
- Glossary definitions are lowercase fragments with no final full stop (for example "the same in status"). That is how the booklet prints them.

### Booklet quirks kept verbatim (do not correct them in quotes)

- "The Northern Territory has a tropical environment in the north of the state and dry red desert in the south." (Part 1). The Northern Territory is a territory, not a state.
- "...formed by the party or coalition of parties with the majority of members in the Houses of Representatives." (Part 3, "How is the Australian Government formed?"). "Houses" is plural in the booklet.
- "Everyone in Australia, including the Prime Minister, are bound by all Australian laws under the Rule of Law." (glossary, "Rule of Law")
- The booklet uses both "referenda" (Part 3, "Voting") and "referendums" (the AEC sentence).
- The glossary example for "constitutional monarchy" says "with the King or Queen of the United Kingdom as our Head of State". Part 3 says "Australia's Head of State is the King of Australia, His Majesty King Charles III." **Use the Part 3 wording ("King of Australia") for Head of State questions.**

## Key facts question writers are likely to get wrong

Every quote below is verbatim from the extracted files, in the order (file, section).

### Facts the booklet does NOT state (do not write questions on them)

- **Parliamentary term lengths:** the booklet says nothing about a 3-year House term, a 6-year Senate term or fixed election dates.
- **Exact size of the House of Representatives:** it gives only "Overall, there are over 150 members elected to the House of Representatives." (Part 3, "The House of Representatives"). Do not use 150 or 151 as the answer to a question about how many members there are.
- **Who the current Prime Minister, Governor-General or premiers are:** no names are given except the King's.
- **Test format details** (number of questions, pass mark): these are in the non-testable front matter only.

### Dates and history

- "European settlement started when the first 11 convict ships, which became known as the 'First Fleet', arrived from Great Britain on 26 January 1788." (Part 1, "Early days of European settlement"). The glossary adds: "The First Fleet landed at Sydney Cove on 26 January 1788."
- "The first Governor of the colony of New South Wales was Captain Arthur Phillip." (Part 1)
- "In 1851, a 'gold rush' began when gold was discovered in the colonies of New South Wales and Victoria." (Part 1). In the same section: "Chinese people arriving at this time were the first large group of migrants not from Europe." and "In 10 years, Australia's population more than doubled."
- "On 1 January 1901, the colonies were united into a federation of states called the Commonwealth of Australia." (Part 3, "Federation"). The Constitution dates are "The Australian Constitution was originally passed as part of a British Act of Parliament in 1900." and "On 1 January 1901, the Australian Constitution came into effect". Do not confuse 1900 with 1901.
- "In 1901, Australia's population was about four million." (Part 1, "The nation of Australia")
- "...the 1967 Referendum where more than 90 per cent of Australians voted 'Yes' to allow Aboriginal peoples to be counted in the Census." (Part 3, "The Australian Constitution")
- "On 26 January each year, we celebrate Australia Day." and "It is the biggest annual public holiday in Australia." (Part 1, "Australia Day")
- "Anzac Day is commemorated on 25 April each year. Anzac Day is named after the Australian and New Zealand Army Corps, which landed at Gallipoli in Türkiye during World War I on 25 April 1915." (Part 1, "Anzac Day")
- **Two different figures for how long Aboriginal people have been in Australia:**
  - "The archaeological record indicates that Aboriginal peoples arrived in Australia between 65,000 and 40,000 years ago" (Part 1, "Aboriginal and Torres Strait Islander peoples")
  - "...who have been here for approximately 65,000 years" (Part 1, "Australia Day")
  - Quote the one the question relies on, and do not mix the two.
- "The Aboriginal and Torres Strait Islander peoples of Australia make up approximately three per cent of the Australian population." (glossary only)
- "Other languages are also valued, including more than 100 distinct Aboriginal and Torres Strait Islander languages." (Part 1)
- "Torres Strait Islander people are from islands between the northern tip of Queensland and Papua New Guinea." (Part 1)

### States, territories and capitals

- "There are six states and two mainland territories. Canberra is Australia's capital city, and each state and mainland territory has its own capital." (Part 1, "Australia's states and territories")
- **Largest and smallest states:**
  - "Western Australia is the largest state."
  - "Queensland is the second largest state."
  - "Tasmania is the smallest state, separated from the mainland by the Bass Strait."
  - "Victoria is the smallest of the mainland states." (Part 1, "The states")
- "New South Wales was the first colony established by the British. Sydney is the capital city of New South Wales and is the nation's largest city." (Part 1)
- "The Australian Capital Territory is located between Sydney and Melbourne." (Part 1, "The territories")
- **Each state's icons:** NSW is "The Sydney Harbour Bridge and Opera House". Victoria is "the Melbourne Cricket Ground, the 12 Apostles, and the Royal Exhibition Building". WA is "the Ningaloo Coast, Margaret River, and the Kimberley region". SA is "the Barossa Valley and the Flinders Ranges". Tasmania is "Cradle Mountain, Port Arthur, and the Bay of Fires". NT is "Uluru, Kata Tjuta and Kings Canyon". The Great Barrier Reef is in Queensland ("the world-famous Great Barrier Reef runs along its eastern coast").

### National symbols and colours

- **Australian National Flag:** "The Australian National Flag is blue, white and red."
  - "The Commonwealth Star is under the Union Jack. This star has seven points, each point representing one of the six states and one point for the territories."
  - "The Southern Cross, on the right, is a group of stars that can be seen in the southern sky." (Part 1, "The Australian National Flag")
- **Australian Aboriginal Flag:** "The Australian Aboriginal Flag is black, red and yellow."
  - "The top half is black and represents the Aboriginal peoples of Australia."
  - "The bottom half is red and represents the earth, which has ceremonial significance."
  - "The yellow circle represents the sun." The red half is the earth, not blood.
- **Torres Strait Islander Flag:** "The Torres Strait Islander Flag is green, blue, black and white."
  - "The green stripes represent the land."
  - "The blue panel in the centre represents the sea."
  - "The black lines represent the Torres Strait Islander people."
  - "The white dancer's headdress in the centre is a symbol for all Torres Strait Islanders."
  - "the colour white symbolises peace"
- **Commonwealth Coat of Arms:**
  - "The shield in the centre represents the six states and federation."
  - "A kangaroo and an emu support the shield on each side."
  - "A gold Commonwealth Star sits above the shield."
  - "The background is the golden wattle, Australia's national flower."
- **Other national symbols:**
  - "Australia's national flower is the golden wattle." and "It has bright green leaves and many golden yellow flowers in spring."
  - "Australia's national colours are green and gold-the colours of the golden wattle." The colours are green and gold, not the flag's blue, white and red.
  - "The opal is Australia's national gemstone."
  - "'Advance Australia Fair' is Australia's national anthem."
- **Who delivers a Welcome to Country, and who can give an Acknowledgement of Country:**
  - "A Welcome to Country is a cultural practice performed by an Aboriginal or Torres Strait Islander custodian of the local region"
  - "Anyone can deliver an Acknowledgement of Country."
  - Do not mix the two up.

### Parliament and government

- **The Senate:**
  - "There is a total of 76 senators. Each state elects 12 senators, and the Australian Capital Territory and Northern Territory elect two senators each." (Part 3, "The Senate")
  - "All states are equally represented in the Senate regardless of their size or population."
  - "The Senate is sometimes called the Upper House, the House of Review or the States' House."
- **The House of Representatives:**
  - "Other names for the House of Representatives are the Lower House or the People's House."
  - "The number of MPs for each state and territory is based on the number of people in that state or territory." (Part 3, "The House of Representatives")
- **Forming a government:**
  - "After a federal election, the party or coalition of parties with the second largest number of members in the House of Representatives forms the Opposition." (Part 3)
  - The government is formed in the House of Representatives, not the Senate.
  - "Ministers with the most important portfolios make up the Cabinet, which is the key decision making body of government."
- **The three powers:**
  - "Legislative power is the power to make laws."
  - "Executive power is the power to put the laws into practice. The Executive includes the Prime Minister, Australian government ministers and the Governor-General."
  - "Judges have the power to interpret and apply the law. Courts and judges are independent of parliament and government." (Part 3)
- "The Constitution also established the High Court of Australia, which has the ultimate power to apply and interpret the laws of Australia." (Part 3)
- **Double majority:** "In a referendum, there needs to be a 'double majority' for the Australian Constitution to be changed. That is, both the majority of voters in a majority of states and a majority of voters across the nation must vote for the change." (Part 3)
- **Royal Assent:** "The Governor-General signs a Bill so that it becomes law. This is called 'Royal Assent'." (Part 3, "How are laws made?")
- "The main political parties in Australia are the Liberal Party of Australia, the Australian Labor Party, the Nationals and the Australian Greens." (Part 3)
- **Leaders by level of government:**
  - Premier: "The leader of a state government"
  - Chief Minister: "The leader of a territory government"
  - Mayor or Shire President: "The leader of a local government" (Part 3, "Who are some of Australia's leaders?")
- **The Northern Territory Administrator:** "In the Northern Territory, an Administrator is appointed by the Governor-General." It is not appointed by the King. (Part 3, "State and territory government")
- "States have rights recognised by the Constitution while territories do not." (Part 3)
- **Which level of government does what:**
  - The ACT Government does local-government jobs: "Local governments (and the Australian Capital Territory Government) are responsible for:"
  - Hospitals, schools, police and public transport are state and territory responsibilities.
  - Defence, immigration, postal services and foreign affairs are federal responsibilities.
  - Rubbish collection and building permits are local responsibilities. (Part 3, "What do the three levels of government do?")

### Head of State and the Governor-General

- "Australia's Head of State is the King of Australia, His Majesty King Charles III." (Part 3). The Head of State is not the Governor-General and not the Prime Minister.
- "The King of Australia appoints the Governor-General as his representative in Australia, on advice from the Australian Prime Minister." (Part 3)
- "The Governor-General is not part of the government and must remain neutral." (Part 3, "The role of the Governor-General"). The Governor-General is still listed as part of the Executive (see the three powers above).
- **The Governor-General's role:**
  - "acting as Commander-in-Chief of the Australian Defence Force"
  - "starting the process for a federal election"
  - "special powers known as 'reserve powers' that can only be used in specific circumstances"
- "In each of the states there is a governor who represents the King in a role that is similar to the Governor-General." (Part 3)

### Voting, responsibilities and privileges

- **Voting and the AEC:**
  - "Voting is compulsory in federal and state or territory elections. It may not be compulsory to vote in local government elections in some states." (Part 2). Local government voting is the exception.
  - "...citizens aged 18 years or over must enrol to vote in federal, state and territory elections and referenda on constitutional change." (Part 3, "Voting")
  - "If you do not vote in an election and do not have a good reason for not voting, you may have to pay a fine." (Part 3)
  - "The AEC is independent of the government." (Part 3)
- **Responsibilities and privileges:**
  - There are four responsibilities: "As an Australian citizen you must:" obey the laws, vote, "defend Australia should the need arise", and "serve on a jury if called to do so."
  - There are six privileges: "As an Australian citizen you can:" ... (Part 2).
  - Voting appears in both lists. Jury service and defending Australia are responsibilities, not privileges.
- **Defence and jury service:**
  - "While service in the Australian Defence Force is voluntary, a responsibility for Australian citizens is to defend Australia should the need arise." (Part 2)
  - "Australian citizens who are on the electoral roll can be called to serve on a jury." (Part 2)
- "Australian citizens who are aged 18 years or over, and who are not dual citizens, can seek election to parliament at the federal, state or territory level." (Part 2). Dual citizens cannot.
- "If you travel overseas as an Australian citizen, you are free to return to Australia without the need for a visa." (Part 2)
- "Tax is paid out of the money you earn, whether it is from a job, a business or investments, and is collected by the ATO." (Part 2)

### Law, values and community

- **Two different ages appear:**
  - "...the age of sexual consent, which is 16 or 17 depending on which state or territory you reside in." (Part 4, "Mutual respect and tolerance for others")
  - "...it's illegal for Australians to be involved in any sexual activity, here or overseas, with a child under 16 years of age." (Part 4, "Loyalty to Australia")
  - Quote the one the question relies on.
- "Where there is a conflict between an Australian law and a religious practice, Australian law prevails." (Part 2) and "Religious laws have no legal status in Australia." (Part 4)
- "Some religious or cultural practices, such as polygamy (being married to more than one person at the same time) and forced marriage, are against the law in Australia and can result in severe legal penalties, including imprisonment." (Part 4)
- "The government in Australia is secular, which means it operates separately from churches or other religious entities. Australia has no official national religion." (Part 2)
- "Under our laws, two people can marry each other, including marriage between two men or two women." (Part 4)
- "Either a husband or a wife may apply for a divorce to the courts, even if the other spouse wishes to continue the marriage." (Part 4)
- "In Australia, it is a right for a woman to get a job ahead of a man, if she has better qualifications and skills." (Part 4)
- "If you break an Australian law that you did not know about, you could be charged, as not knowing the law is no excuse." (Part 3, "Criminal offences in Australia")
- "It is a crime to even offer a bribe to a police officer." (Part 3)
- "The AFP is also responsible for general police work in the Australian Capital Territory." (Part 3). So the AFP does general policing in the ACT, whereas "The states and the Northern Territory have their own police forces."
- "Road and traffic rules are controlled by state and territory governments." (Part 3)
- "Applicants for Australian citizenship must undertake to make reasonable efforts to learn the English language, if it is not their native language." (Part 4)
- "Australians value 'mateship'. We help each other in times of need." (Part 4, "Compassion for those in need")
- "Australian citizens may also hold the citizenship of another country or countries if the laws of those countries allow. This is known as dual, or multiple, citizenship." (Part 4)
