/* ============================================================
   Quinta & Co. — blog post index

   This list controls what shows on the blog landing page
   (/blog/). Each entry is one post. NEWEST GOES AT THE TOP.

   TO ADD A POST (two quick steps):
   1. Copy _template.html, rename it to your post's slug
      (e.g. pricing-with-confidence.html), and paste your
      writing into it. (Instructions are inside the template.)
   2. Add one block below — copy an existing one, change the
      fields, and put it at the top of the list.

   Fields:
     slug    - the file name without ".html" (and the web address)
     title   - the headline
     date    - "YYYY-MM-DD" (used for ordering + display)
     author  - the byline (e.g. "Erika Gonzalez Harrison")
     excerpt - one sentence shown on the blog landing page
     image   - thumbnail shown on the blog list: a file name from
               /images/ (usually the post's header image). Leave
               off and the card simply shows no thumbnail.
   ============================================================ */

const QUINTA_POSTS = [
  {
    slug: "linear-vs-non-linear-thinking-at-work",
    title: "Linear vs. Non-Linear Thinking at Work: Why Do People Look at You Funny?",
    date: "2026-12-12",
    author: "Erika Gonzalez Harrison",
    excerpt: "Non-linear thinking at work is a real problem-solving style with one weak point: it’s hard to narrate in real time. What linear and web thinking each do well, why non-linear thinkers get corrected, and what a mixed team is worth.",
    image: "blog-nonlinear-wide.webp"
  },
  {
    slug: "task-avoidance-missing-instruction",
    title: "Why Task Avoidance in Small Business Is Usually a Missing Instruction",
    date: "2026-11-29",
    author: "Erika Gonzalez Harrison",
    excerpt: "Most task avoidance in small business isn’t laziness. The task was never written as a next step. Three kinds of stuck tasks, the fix each one needs, and how to rewrite one so it gets done.",
    image: "blog-task-avoidance-wide.webp"
  },
  {
    slug: "failing-forward-in-business",
    title: "What Does “Failing Forward” Mean in Business? And How to Tell a Stall From an Exit",
    date: "2026-11-24",
    author: "Erika Gonzalez Harrison",
    excerpt: "Failing forward means treating a setback as information you act on inside a set timeframe. How to tell an ordinary year-three stall from a fixable problem or a real exit, and why you write your kill criteria before you need them.",
    image: "blog-failing-forward-wide.webp"
  },
  {
    slug: "when-to-stop-diy-small-business-tax-prep",
    title: "When Should You Stop Doing Your Own Small Business Tax Prep? Complexity Decides, Not Revenue",
    date: "2026-11-15",
    author: "Erika Gonzalez Harrison",
    excerpt: "There is no revenue number that tells you to stop doing your own small business tax prep. Complexity decides: payroll, sales tax, more than one income stream, or quarterly estimates. What to do in year one, three and five, and what bad books really cost.",
    image: "blog-taxprep.webp"
  },
  {
    slug: "stewardship-leadership-for-founders",
    title: "Stewardship Leadership for Founders: Did I Evolve, or Is This Just the Better Way to Run a Business?",
    date: "2026-11-06",
    author: "Erika Gonzalez Harrison",
    excerpt: "Stewardship leadership means holding your business in trust for the people doing the work. What it means, why it fits a 1099 workforce, where it strains, and three ways to practice it this week.",
    image: "blog-steward.webp"
  },
  {
    slug: "what-ai-tools-cost-small-business",
    title: "What Do AI Tools Cost for a Small Business? And Three Subscriptions Worth Cancelling First",
    date: "2026-10-26",
    author: "Erika Gonzalez Harrison",
    excerpt: "Most small businesses spend less on AI than the internet implies: a median $2,200 a year, and a third spend nothing. What the 2026 numbers say, three subscriptions worth cancelling first, and a one-afternoon audit.",
    image: "blog-ai-tools-cost-wide.webp"
  },
  {
    slug: "first-hire-contractor-or-employee",
    title: "Does Your First Hire Have to Be an Employee? Contractor vs Employee, and What Madam C.J. Walker Knew in 1917",
    date: "2026-10-16",
    author: "Erika Gonzalez Harrison",
    excerpt: "No. Contractor vs employee is a fit question, and the answer depends on the shape of the work. Madam C.J. Walker built a 20,000-agent sales force without payroll, and her math still works for a first hire.",
    image: "blog-first-hire.webp"
  },
  {
    slug: "how-to-prioritize-q4-goals-in-october",
    title: "How Do You Prioritize Q4 Business Goals When It's Already October?",
    date: "2026-10-06",
    author: "Erika Gonzalez Harrison",
    excerpt: "Give every unfinished item one of three verdicts — finish it now, schedule it for January, or discard it. Nine weeks is enough for one real thing, and it is usually a foundation: the books, a contract, a price.",
    image: "blog-q4-goals.webp"
  },
  {
    slug: "why-owners-put-off-investing",
    title: "Why Do Small Business Owners Put Off Investing in Their Own Business? And I Don't Mean $$$",
    date: "2026-09-22",
    author: "Erika Gonzalez Harrison",
    excerpt: "Not because they're lazy or afraid — because the payoff is hard to measure, so the brain files it under “someday.” What someday costs, and how to give the investment a finish line your brain will pay you to reach.",
    image: "blog-someday.webp"
  },
  {
    slug: "will-ai-end-humanity",
    title: "Will AI End Humanity? What the Founders' Warnings Mean for Small Business Owners",
    date: "2026-09-13",
    author: "Erika Gonzalez Harrison",
    excerpt: "No, AI is not about to end humanity — but the people building it are asking to slow down, and that's a strange thing to do if you're confident everything is fine. What's genuinely concerning, what's marketing, and what actually touches your desk.",
    image: "blog-ai-slowdown.webp"
  },
  {
    slug: "founder-mental-health-cost",
    title: "Does Founder Mental Health Have a Monetary Cost? Yes — And It's Not Small, Especially for Women",
    date: "2026-09-12",
    author: "Erika Gonzalez Harrison",
    excerpt: "Mental illness costs the U.S. economy $282 billion a year, and women founders report mental health challenges 30% more often than men. The reasons aren't a mystery and aren't a personal failing — they're financial pressure, caregiving load, and less support.",
    image: "blog-founder-mental-health.webp"
  },
  {
    slug: "why-women-solopreneurs-undercharge",
    title: "Why Do Women Solopreneurs Undercharge? It's Isolation, Not Ignorance",
    date: "2026-08-29",
    author: "Erika Gonzalez Harrison",
    excerpt: "42% of women entrepreneurs run their business alone — more than twice the rate of men. Undercharging isn't a confidence problem you can pep-talk away; it's what happens when nobody is in the room to say your number out loud with you.",
    image: "blog-undercharge.webp"
  },
  {
    slug: "questions-new-founders-should-ask",
    title: "Ladies, What Questions Should a New Founder Be Asking? The Ones You Don't Know Exist Yet",
    date: "2026-08-11",
    author: "Erika Gonzalez Harrison",
    excerpt: "Search works beautifully once you know the name of the thing — but you can't look up a mistake you don't know exists. Why the knowledge that saves you travels through people, not search results.",
    image: "blog-questions-you-dont-know.webp"
  },
  {
    slug: "why-women-dont-start-businesses",
    title: "Why Haven't More Women Started Businesses? It's Fear, Not the Idea — and the #1 Fear Might Surprise You.",
    date: "2026-07-26",
    author: "Erika Gonzalez Harrison",
    excerpt: "65% of women have never started a business — and the #1 fear isn't money, it's losing yourself. What the data says about fear, pricing, and starting scared anyway.",
    image: "blog-fear-not-the-idea.webp"
  },
  {
    slug: "texas-llc-cost",
    title: "What Does It Actually Cost to Form an LLC in Texas?",
    date: "2026-07-18",
    author: "Erika Gonzalez Harrison",
    excerpt: "The only required cost is the $300 filing fee. Everything else — the $99 EIN, the $249 agent, the $2,000 package — is optional, and most of it is markup. Here's the real math.",
    image: "blog-llc-cost.webp"
  },
  {
    slug: "where-to-start-with-ai",
    title: "You Don't Need to Understand AI to Use It. You Need to Know Where to Start.",
    date: "2026-07-06",
    author: "Erika Gonzalez Harrison",
    excerpt: "“I'm not technical.” “Too expensive.” “No time.” None of the three is really about AI — they're about starting. Here are the three low-stakes tasks to start with.",
    image: "blog-where-to-start.webp"
  },
  {
    slug: "more-women-starting-businesses",
    title: "More Women Are Starting Businesses Than Ever — Here's What AI Actually Changed.",
    date: "2026-06-28",
    author: "Erika Gonzalez Harrison",
    excerpt: "More women are starting businesses than ever, because AI dropped the cost of trying — but starting isn't the same as staying open. Here's what actually changed, and what didn't.",
    image: "blog-more-women.webp"
  },
  {
    slug: "not-replacing-experience",
    title: "Why I'm Not Replacing Experience",
    date: "2026-04-19",
    author: "Erika Gonzalez Harrison",
    excerpt: "After leaving corporate advertising to co-found a construction company, I found AI's real value isn't replacing expertise — it's recreating the departmental support I lost.",
    image: "blog-not-replacing-experience.webp"
  },
  {
    slug: "ai-gap-women-owned-businesses",
    title: "The AI gap that's costing women-owned businesses everything",
    date: "2026-06-04",
    author: "Erika Gonzalez Harrison",
    excerpt: "Women adopt AI at half the rate of men, but our businesses are growing 3x faster. The math doesn't add up — and neither does ignoring it.",
    image: "blog-ai-gap.webp"
  },
  {
    slug: "three-women-building-ai",
    title: "What 3 Women Building AI Say Comes Next (And What It Means for Yours)",
    date: "2026-06-21",
    author: "Erika Gonzalez Harrison",
    excerpt: "Mira Murati, Fei-Fei Li, and the women shaping AI's next chapter aren't talking about robots replacing you.",
    image: "blog-three-women.webp"
  },
  {
    slug: "three-ai-quick-wins",
    title: "Three AI Quick Wins Every Woman Business Owner Should Start With",
    date: "2026-06-14",
    author: "Erika Gonzalez Harrison",
    excerpt: "Skip the strategy sessions and automation overwhelm. Start with the pain that keeps you up at 2 AM — and the simple tools that solve it in under four hours.",
    image: "blog-quick-wins.webp"
  }
];
