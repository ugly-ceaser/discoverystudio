import type { ProjectType } from "@/features/projects/schema";

/**
 * What an interview must learn, category by category. Every question names one of
 * these items, so asking the same thing in new words still counts as asking again.
 * Changing the items or limits? Raise INTERVIEW_VERSION: sessions keep the version they started with.
 */
export const INTERVIEW_VERSION = 3;

/** Saved with each session. The database enforces them too. */
export const LIMITS = {
  total: 40,
  /** Each category, including clarifications. */
  category: 5,
  categories: { functionality: 8 } as Record<string, number>,
  /** Questions about an item that was already asked about, for each category. */
  clarifications: 2,
};
export type Limits = typeof LIMITS;

export type PreparedQuestion = {
  text: string;
  /** What the question means, and why we ask, for someone who has never built software. */
  why: string;
  suggestions: string[];
  /** What choosing each suggestion means, in the same order. */
  details: string[];
  /** Whether more than one suggestion can be true. */
  multiple: boolean;
};
export type Item = {
  key: string;
  title: string;
  /** Without it, the category is not sufficient. */
  must: boolean;
  /** Used when AI is off or its question is refused. Items without one are never asked. */
  question?: PreparedQuestion;
  /** The first version of the interview that asks about it. Earlier ones only listen for it. */
  since?: number;
  /** Asked only for these kinds of product. Without it, for all of them. */
  types?: ProjectType[];
};
export type Category = {
  key: string;
  title: string;
  stage: string;
  /** Shown before discovery starts, and beside each question. */
  asks: string;
  find: string;
  /** Whether AI may suggest skipping it, with evidence. The others matter to every project. */
  canSkip: boolean;
  items: Item[];
};

type Suggestion = [label: string, detail: string];
const ask = (text: string, why: string, options: Suggestion[], multiple = true) => ({
  text,
  why,
  suggestions: options.map(([label]) => label),
  details: options.map(([, detail]) => detail),
  multiple,
});
const must = (key: string, title: string, question: PreparedQuestion): Item => ({
  key,
  title,
  must: true,
  question,
});
const useful = (key: string, title: string, question?: PreparedQuestion): Item => ({
  key,
  title,
  must: false,
  question,
});

/** Added for the master PRD. Sessions that began before it keep their own questions. */
const since3 = (item: Item, types?: ProjectType[]): Item => ({ ...item, since: 3, types });

const BUSINESS = "Understanding the business";
const PRODUCT = "Defining the product";
const OPERATIONS = "Understanding operations";
const LIMITS_STAGE = "Limits and requirements";

export const categories: Category[] = [
  {
    key: "business",
    title: "Business overview",
    stage: BUSINESS,
    asks: "What do you do, and why build this now?",
    find: "The setting your product has to work in, and what changed to make this the right time.",
    canSkip: false,
    items: [
      must(
        "business.what",
        "What the business does",
        ask(
          "What does your business or project do?",
          "Tell us in a sentence or two what you offer, and to whom. It tells us the setting your product has to work in.",
          [
            ["We sell products", "People buy goods from you, online or in person."],
            ["We provide a service", "People pay for your time, skill or help."],
            ["We run a community or charity", "You bring people together or support a cause."],
            ["It’s a new idea", "Nothing is running yet, and this would be the start."],
          ],
        ),
      ),
      must(
        "business.why_now",
        "Why now",
        ask(
          "Why do you want to build this now?",
          "We’d like to know what changed or what is pushing you to start. It helps us focus on what matters most.",
          [
            ["We’re growing and need better tools", "What you use today can’t keep up."],
            ["The way we work now causes problems", "Things get lost, take too long or go wrong."],
            ["Customers keep asking for it", "People have told you they want this."],
            ["We’re starting something new", "This is part of a new business or project."],
          ],
        ),
      ),
      useful("business.today", "How it works today"),
      since3(
        useful(
          "business.people",
          "Who decides and who is involved",
          ask(
            "Besides you, who has a say in this?",
            "Think of anyone who must agree, pay for it or help while it is made. Knowing them early avoids surprises when something has to be approved.",
            [
              ["Only me", "You make every decision yourself."],
              ["A partner or manager", "Someone else has to agree before things go ahead."],
              ["A team", "Several people give their opinion or do part of the work."],
              ["Someone who pays for it", "An investor, sponsor or client has a say too."],
            ],
          ),
        ),
      ),
    ],
  },
  {
    key: "audience",
    title: "Target audience",
    stage: BUSINESS,
    asks: "Who will use it, and what do they come to do?",
    find: "Each kind of person, what they need to get done, and what they should not see or change.",
    canSkip: false,
    items: [
      must(
        "audience.who",
        "Who will use it",
        ask(
          "Who will use it?",
          "Think of everyone who will open it, including people on your side. Each kind of person may need different things from it.",
          [
            ["Customers", "People who buy from you or use your service."],
            ["Our own staff", "People who work for you and use it to do their job."],
            ["Managers or owners", "People who check results and make decisions."],
            ["Partners or suppliers", "Other businesses you work with."],
          ],
        ),
      ),
      must(
        "audience.needs",
        "What each group needs",
        ask(
          "What does each kind of person come to do?",
          "For each group, tell us the main thing they want to get done. It shows us what each person must be able to finish.",
          [
            ["Find information", "They look something up and leave."],
            ["Buy or book something", "They choose something and pay for it or reserve it."],
            ["Manage work or orders", "They keep track of what has to be done."],
            ["Talk to someone", "They want to ask a question or get help."],
          ],
        ),
      ),
      useful(
        "audience.access",
        "What each group must not see or change",
        ask(
          "Is there anything some people should not be able to see or change?",
          "Some information may be only for certain people. This decides who gets which kind of access.",
          [
            [
              "Customers see only their own details",
              "One customer can never see another customer’s information.",
            ],
            [
              "Staff can’t see money or reports",
              "Income and results stay with the people in charge.",
            ],
            [
              "Only managers can change settings",
              "Others can use it, but not change how it works.",
            ],
            ["Everyone can see everything", "Nothing needs to be hidden from anyone."],
          ],
        ),
      ),
      since3(
        must(
          "audience.numbers",
          "How many people, and the busiest moments",
          ask(
            "About how many people might use it on your busiest day?",
            "A rough guess is enough, such as a busy Saturday or the start of term. It tells us how much it must handle without slowing down.",
            [
              ["Fewer than 50", "A small group, such as a team or regular customers."],
              ["Hundreds", "A busy shop, school or clinic."],
              ["Thousands", "Many people across a city or a country."],
              ["A few now, many more later", "It starts small, and you expect it to grow."],
            ],
            false,
          ),
        ),
      ),
    ],
  },
  {
    key: "goals",
    title: "Goals and objectives",
    stage: BUSINESS,
    asks: "What goes wrong today, and what should be better?",
    find: "The one problem worth solving first, and the result you want.",
    canSkip: false,
    items: [
      must(
        "goals.problem",
        "The main problem",
        ask(
          "What is the main problem you want this to solve?",
          "Think of what goes wrong or takes too much effort today. The first version should fix the thing that matters most.",
          [
            ["Too much work is done by hand", "People spend hours on tasks a computer could do."],
            ["Customers can’t find or reach us", "People who want your help don’t get to you."],
            ["Mistakes or lost information", "Details are written down wrong or go missing."],
            ["We’re losing sales", "People give up or go somewhere else."],
          ],
        ),
      ),
      must(
        "goals.result",
        "The wanted result",
        ask(
          "If it works well, what will be different?",
          "Imagine it has been running for six months. It gives everyone the same picture of success.",
          [
            ["More sales or bookings", "More people buy from you or reserve a place."],
            ["Less time on routine work", "Your team has more time for other things."],
            ["Happier customers", "People find it easier to deal with you."],
            ["Fewer mistakes", "Less has to be corrected or done again."],
          ],
        ),
      ),
      since3(
        must(
          "goals.measure",
          "How success is measured",
          ask(
            "What would you check to know that it is working?",
            "Think of something you could count or look up each month. It gives everyone the same way to tell whether it was worth building.",
            [
              ["Number of sales or bookings", "You compare how many come in before and after."],
              ["Time saved", "You look at how long a task takes your team."],
              ["Number of people using it", "You count how many come and how often they return."],
              ["Fewer complaints or mistakes", "You keep track of what goes wrong."],
            ],
          ),
        ),
      ),
    ],
  },
  {
    key: "functionality",
    title: "Functionality",
    stage: PRODUCT,
    asks: "What must people be able to do with it?",
    find: "Every action the product has to support, and which ones you need on day one.",
    canSkip: false,
    items: [
      must(
        "functionality.actions",
        "The main actions",
        ask(
          "What must people be able to do with it?",
          "List the things people should be able to do, such as search, order or send a message. These become the main features of your product.",
          [
            ["Create an account and sign in", "People get their own private area."],
            ["Browse or search", "People look through what you offer."],
            ["Order, book or pay", "People complete a purchase or reservation."],
            ["Send a message or request", "People contact you or ask for something."],
            [
              "Follow the progress of something",
              "People can see how far along an order or request is.",
            ],
          ],
        ),
      ),
      must(
        "functionality.journey",
        "The most important action, step by step",
        ask(
          "Think of the most important thing people will do. What happens from start to finish?",
          "Describe each step in order, from opening it to being done. Walking through it shows the steps that are easy to miss.",
          [
            ["They choose, pay and get a confirmation", "Everything is finished in one visit."],
            [
              "They send a request and we reply",
              "Someone on your side answers before it goes further.",
            ],
            [
              "They book a time and get a reminder",
              "They pick a free moment and hear from you before it.",
            ],
          ],
        ),
      ),
      must(
        "functionality.day_one",
        "Needed on day one",
        ask(
          "What must the first version have on day one?",
          "Not everything has to be ready at once. Knowing what can’t be missing keeps the first version small enough to finish.",
          [
            ["Only the most important action", "One thing works well, and the rest follows later."],
            ["Everything we have talked about", "You don’t want to launch until it is all there."],
            [
              "Whatever is quickest to launch",
              "An early start matters more than a full set of features.",
            ],
          ],
          false,
        ),
      ),
      useful(
        "functionality.problems",
        "What happens when things go wrong",
        ask(
          "What could go wrong along the way, and what should happen then?",
          "Think of moments when things don’t go as planned. Planning for them now avoids surprises later.",
          [
            ["A payment fails", "The money doesn’t arrive, so the person has to try again."],
            [
              "Someone cancels or changes their mind",
              "A booking or order has to be undone or moved.",
            ],
            [
              "Something is sold out or fully booked",
              "People want something that isn’t available.",
            ],
            ["Someone enters the wrong details", "A mistake has to be spotted and corrected."],
          ],
        ),
      ),
      useful(
        "functionality.later",
        "What can wait",
        ask(
          "What can wait until later, or be left out?",
          "These are things you’d like but could live without at first. Agreeing what to leave out is as useful as agreeing what to build.",
          [
            ["A mobile app", "People use a website first, and an app comes later."],
            ["Reports", "You can manage without charts and totals at first."],
            ["More languages", "One language is enough to begin with."],
            ["Nothing can wait", "Everything you described is needed from the start."],
          ],
        ),
      ),
      since3(
        useful(
          "functionality.phone",
          "What the app uses on the phone",
          ask(
            "Should the app use anything that is built into the phone?",
            "Phones have a camera, a map position and pop-up messages that an app can use. Each one makes some things easier, and people will be asked to allow it.",
            [
              ["The camera", "People take photos or scan something."],
              ["Where the person is", "It shows what is nearby or follows a delivery."],
              ["Pop-up messages", "A short message appears even when the app is closed."],
              ["Fingerprint or face", "People open it quickly without typing anything."],
              ["None of these", "It only needs the screen and the internet."],
            ],
          ),
        ),
        ["mobile_app"],
      ),
    ],
  },
  {
    key: "experience",
    title: "User experience and journey",
    stage: PRODUCT,
    asks: "How will people find it and get started?",
    find: "The path from first visit to getting something done, and whether people need an account.",
    canSkip: true,
    items: [
      must(
        "experience.start",
        "How people arrive and get started",
        ask(
          "How will people find it and get started?",
          "Tell us where people come from and what they see first. The first minute decides whether people stay.",
          [
            ["From a search or social media", "They come across it online and don’t know you yet."],
            ["From a link we send them", "You invite them by email or message."],
            ["From our existing website", "They already visit your site and continue from there."],
            ["We’ll show them in person", "You or your staff help them the first time."],
          ],
        ),
      ),
      must(
        "experience.accounts",
        "Accounts or no accounts",
        ask(
          "Should people need an account to use it?",
          "An account means signing up and signing in. It protects private details, but adds a step for new people.",
          [
            ["Yes, for everything", "Nobody can use it without signing in."],
            [
              "Only to buy, book or save something",
              "Anyone can look around, and signs in when it matters.",
            ],
            ["No, anyone can use it", "People never have to sign up."],
            ["Only our staff need accounts", "Visitors use it freely, and your team signs in."],
          ],
          false,
        ),
      ),
      since3(
        must(
          "experience.devices",
          "Devices",
          ask(
            "Will people mostly use it on a phone or on a computer?",
            "Think of where they are when they need it, such as at a desk or on the road. It decides which screens we plan first.",
            [
              ["Mostly on a phone", "People are on the move or have no computer near."],
              ["Mostly on a computer", "People sit at a desk and work with it longer."],
              ["Both, about equally", "It must be just as easy on a small and a large screen."],
              [
                "On a tablet or a shared screen",
                "Such as at a counter, in a shop or in a classroom.",
              ],
            ],
          ),
        ),
        ["website", "web_app", "not_sure"],
      ),
      since3(
        must(
          "experience.phones",
          "Kinds of phone",
          ask(
            "Which phones should the app work on?",
            "Most phones are either an iPhone or an Android phone, such as Samsung or Tecno. Each kind has its own app store, so this affects the work and the cost.",
            [
              ["Both kinds", "Nearly everyone can use it."],
              ["Android first", "More common in many countries, with iPhone later."],
              ["iPhone first", "Best when most of your people have an iPhone."],
            ],
            false,
          ),
        ),
        ["mobile_app"],
      ),
      since3(
        useful(
          "experience.offline",
          "Use without internet",
          ask(
            "What should people still be able to do when they have no internet?",
            "Think of places with a weak signal, such as on the road or in a basement. Working without internet takes extra planning, so it helps to know what matters.",
            [
              ["Nothing, they can wait", "The app tells them there is no connection."],
              ["Read what they saw before", "Things they opened earlier are still there."],
              ["Keep working", "What they fill in is sent once the internet is back."],
            ],
            false,
          ),
        ),
        ["mobile_app"],
      ),
      since3(
        useful(
          "experience.found",
          "How people find the website",
          ask(
            "What would someone type into a search engine when they need you?",
            "Think of the words a customer would use, not the name of your business. It helps us plan pages that people can find.",
            [
              ["What we offer", "Such as a product or service you sell."],
              ["What we offer and our area", "Such as a service together with your city."],
              ["Our name", "People already know you and look you up."],
              ["Finding us that way doesn’t matter", "People will come from somewhere else."],
            ],
          ),
        ),
        ["website"],
      ),
      useful("experience.accessibility", "Accessibility needs"),
    ],
  },
  {
    key: "design",
    title: "Design and branding",
    stage: PRODUCT,
    asks: "How should it look and feel?",
    find: "The branding you already have, and the style you want.",
    canSkip: true,
    items: [
      must(
        "design.brand",
        "Existing brand",
        ask(
          "Do you already have a logo, colors or other branding?",
          "Branding is what makes people recognize you, such as a logo, colors or lettering. It tells us whether to follow a style or create one.",
          [
            ["Yes, all of it", "You have a logo, colors and a style to follow."],
            ["Only a logo", "The rest of the style still has to be chosen."],
            [
              "Yes, but we want to change it",
              "You have branding, and this is a chance to renew it.",
            ],
            ["No, we need something new", "You are starting without a logo or style."],
          ],
          false,
        ),
      ),
      must(
        "design.tone",
        "Look and tone",
        ask(
          "How should it look and feel?",
          "Think of the impression people should get when they open it. A few words here guide every screen.",
          [
            ["Simple and calm", "Plenty of space and few distractions."],
            ["Bold and energetic", "Strong colors that stand out."],
            ["Friendly and warm", "Relaxed and welcoming, like talking to a person."],
            ["Serious and professional", "Formal, so people feel they are in good hands."],
          ],
        ),
      ),
      useful(
        "design.examples",
        "Examples liked or disliked",
        ask(
          "Is there a website or app whose look you like, or one you don’t?",
          "It can be from any kind of business. An example often says more than a description.",
          [
            ["I like one, and I’ll name it", "Write its name below, and what you like about it."],
            ["I dislike one, and I’ll name it", "Write its name below, and what bothers you."],
            ["No example comes to mind", "That’s fine, and we’ll go by your other answers."],
          ],
        ),
      ),
    ],
  },
  {
    key: "content",
    title: "Content and information",
    stage: PRODUCT,
    asks: "What will it show or keep?",
    find: "The records, words and pictures involved, and where they come from.",
    canSkip: false,
    items: [
      must(
        "content.what",
        "What it shows or stores",
        ask(
          "What information will it show or keep?",
          "Think of what people will read or look at, and what has to be remembered. It tells us what has to be stored, and what someone has to write or supply.",
          [
            ["Products and prices", "A list of what you offer and what it costs."],
            ["Customer details", "Names, contact details and history."],
            ["Orders or bookings", "What people asked for, and when."],
            ["Articles, photos or videos", "Things to read or watch."],
            ["Documents", "Files that people upload or download."],
          ],
        ),
      ),
      since3(
        useful(
          "content.source",
          "Who supplies it",
          ask(
            "Who will supply the words, pictures and other information?",
            "Something has to be there on the first day, such as descriptions, prices or photos. Missing content is a common reason for a late start.",
            [
              ["We have it ready", "It can be used as it is."],
              ["We have some of it", "Part of it still has to be written or collected."],
              ["We need help making it", "Someone has to write or photograph it for you."],
              ["The people who use it add it", "They fill it with their own information."],
            ],
          ),
        ),
      ),
      since3(
        must(
          "content.pages",
          "Pages",
          ask(
            "Which pages should the website have?",
            "A page is one screen with its own subject, such as prices or contact. The list shows how big the website will be.",
            [
              ["Home", "The first page, which says who you are."],
              ["About us", "Your story and the people behind it."],
              ["What we offer", "Your products or services, with details."],
              ["Contact", "How to reach you, and where you are."],
              ["News or articles", "Something new to read from time to time."],
            ],
          ),
        ),
        ["website"],
      ),
      useful("content.languages", "Languages"),
    ],
  },
  {
    key: "operations",
    title: "Operations and workflows",
    stage: OPERATIONS,
    asks: "What happens behind the scenes?",
    find: "The steps you or your team take when something new comes in.",
    canSkip: true,
    items: [
      must(
        "operations.steps",
        "What staff do",
        ask(
          "When a new order, booking or request comes in, what do you or your team do?",
          "Describe what happens on your side after someone uses it. The product has to fit the way you really work.",
          [
            ["Someone checks and approves it", "A person looks at it before anything happens."],
            ["It goes to a certain person", "The right team member picks it up."],
            ["We prepare and deliver it", "Your team makes, packs or carries out what was asked."],
            ["Nothing, it should be automatic", "It is handled without anyone on your team."],
          ],
        ),
      ),
      useful("operations.approvals", "Approvals"),
      since3(
        must(
          "operations.messages",
          "Messages sent",
          ask(
            "When should it send someone a message?",
            "For example, to say that something was received, changed or is coming up. It tells us which messages to plan, and who gets them.",
            [
              ["When something is received", "The person knows that it arrived safely."],
              ["Before an appointment or date", "A reminder, so that nobody forgets."],
              ["When something changes", "Such as a new time, a delay or a cancellation."],
              ["When our team must do something", "Your staff hear about new work at once."],
              ["It doesn’t need to send any", "People look for themselves."],
            ],
          ),
        ),
      ),
      since3(
        useful(
          "operations.import",
          "Information to bring over",
          ask(
            "Do you already keep information somewhere that should be brought over?",
            "For example, a list of customers in a spreadsheet, in another program or on paper. Moving it takes time, so it has to be part of the plan.",
            [
              ["In a spreadsheet", "Such as a customer or stock list."],
              ["In another program", "You use something else today and want to replace it."],
              ["On paper", "Someone would have to type it in."],
              ["No, we start empty", "There is nothing to move."],
            ],
          ),
        ),
        ["web_app"],
      ),
    ],
  },
  {
    key: "payments",
    title: "Payments and other services",
    stage: OPERATIONS,
    asks: "Will people pay, and what must it connect to?",
    find: "How money is taken, if at all, and the tools it has to work with.",
    canSkip: true,
    items: [
      must(
        "payments.taken",
        "Whether money is taken",
        ask(
          "Will people pay through it?",
          "This is about money moving through the product itself, not about what it costs to build. Payments add rules and costs, so it helps to know early.",
          [
            ["Yes, one payment at a time", "People pay for each purchase or booking."],
            ["Yes, a regular subscription", "People pay the same amount every month or year."],
            ["No, they pay another way", "You take payment in person, by transfer or by invoice."],
            ["No money is involved", "Using it is free and nothing is sold."],
          ],
          false,
        ),
      ),
      must(
        "payments.services",
        "Tools it must connect to",
        ask(
          "Which other tools does it need to work with?",
          "These are programs you already use that should share information with it. Each connection has to be planned and tested.",
          [
            ["Email or text messages", "It sends messages to people by itself."],
            ["A calendar", "Bookings appear in the calendar you already use."],
            ["Accounting software", "Sales and invoices go into your bookkeeping."],
            ["Maps or delivery", "It shows places or arranges deliveries."],
            ["None", "It works on its own."],
          ],
        ),
      ),
      useful("payments.refunds", "Refunds"),
      useful("payments.provider", "Provider already used"),
    ],
  },
  {
    key: "administration",
    title: "Administration and management",
    stage: OPERATIONS,
    asks: "Who will look after it?",
    find: "Who runs it day to day, and what they can change without a developer.",
    canSkip: true,
    items: [
      must(
        "administration.who",
        "Who manages it",
        ask(
          "Who will look after it once it’s running?",
          "Someone has to keep information up to date and help when there’s a problem. It decides how simple the management screens must be.",
          [
            ["Me", "You will manage it yourself."],
            ["Someone on my team", "One person on your side takes care of it."],
            ["Several people with different jobs", "Each person manages their own part."],
            ["An outside company", "You pay someone else to manage it."],
          ],
        ),
      ),
      must(
        "administration.changes",
        "What they must change",
        ask(
          "What should they be able to change without a developer?",
          "A developer is the person who builds it. Anything you can’t change yourself may need one later.",
          [
            ["Text and pictures", "The words and images people see."],
            ["Products and prices", "What you offer and what it costs."],
            ["Orders or bookings", "Moving, correcting or canceling them."],
            ["People’s accounts", "Adding, helping or removing people who use it."],
          ],
        ),
      ),
      since3(
        useful(
          "administration.reports",
          "Reports",
          ask(
            "What would you like to be able to see at a glance?",
            "Imagine opening it on a Monday morning to see how things are going. It tells us which totals and lists to prepare for you.",
            [
              ["How much came in", "Sales, bookings or requests in a week or month."],
              ["What still has to be done", "Work that is waiting for someone."],
              ["Who uses it", "How many people come, and how often."],
              ["Nothing for now", "You can manage without overviews at first."],
            ],
          ),
        ),
      ),
    ],
  },
  {
    key: "security",
    title: "Security and privacy",
    stage: LIMITS_STAGE,
    asks: "What is private, and who may see it?",
    find: "The information that needs protecting, and who should have access.",
    canSkip: false,
    items: [
      must(
        "security.private",
        "Private information held",
        ask(
          "Will it hold any private information?",
          "This means anything people would not want strangers to see. Private information needs extra protection.",
          [
            ["Names and contact details", "Such as phone numbers, emails and addresses."],
            ["Payment details", "Information about cards or bank accounts."],
            ["Health or identity details", "Such as medical notes or identity documents."],
            ["Private business information", "Such as contracts, costs or plans."],
            ["Nothing private", "Everything in it could be seen by anyone."],
          ],
        ),
      ),
      must(
        "security.access",
        "Who may see it",
        ask(
          "Who may see that private information?",
          "Tell us who really needs it to do their part. It sets the access rules we have to build.",
          [
            ["Only the person it belongs to", "Not even your staff can see it."],
            ["That person and our staff", "Everyone on your team can see it when helping."],
            ["Only certain staff", "You choose which team members can see it."],
            ["Outside partners too", "Another business you work with needs it as well."],
          ],
        ),
      ),
      useful("security.rules", "Laws or rules"),
      since3(
        must(
          "security.outage",
          "What happens if it stops working",
          ask(
            "If it stopped working for an hour, what would happen?",
            "Nothing works all the time, so it helps to know how serious it would be. It decides how much to spend on keeping it running and saving copies.",
            [
              ["Nothing serious", "People would come back later."],
              ["It would be annoying", "Some work waits, or a few people call."],
              ["We would lose money or customers", "Orders or bookings would go somewhere else."],
              ["Someone could be harmed", "It is used for something like health or safety."],
            ],
            false,
          ),
        ),
      ),
    ],
  },
  {
    key: "budget",
    title: "Budget, timeline and expectations",
    stage: LIMITS_STAGE,
    asks: "When do you need it, and what can you spend?",
    find: "The dates and budget that shape a realistic first version.",
    canSkip: false,
    items: [
      must(
        "budget.date",
        "Target date",
        ask(
          "When do you need the first version?",
          "Tell us if there is an event or deadline behind the date. The date affects how much can go into it.",
          [
            ["As soon as possible", "Speed matters more than having everything."],
            ["Within 3 months", "There is time for a small first version."],
            ["Within 6 months", "There is time for a fuller first version."],
            ["There’s no fixed date", "It should be right rather than quick."],
          ],
          false,
        ),
      ),
      must(
        "budget.range",
        "Budget",
        ask(
          "Do you have a budget in mind?",
          "A rough amount is enough, and you don’t have to share it. It helps us suggest a first version you can afford.",
          [
            ["Yes, and I’ll write it below", "You know the amount or the most you can spend."],
            ["I have a rough idea", "You know roughly what you can spend, but not exactly."],
            ["I need an estimate first", "You want to know the likely cost before deciding."],
            ["I’d rather not say yet", "We’ll leave it open for now."],
          ],
          false,
        ),
      ),
      useful("budget.technology", "Fixed technology"),
      useful("budget.support", "Support after launch"),
      since3(
        useful(
          "budget.depends",
          "What has to be ready first",
          ask(
            "Is there anything that has to happen before this can start being used?",
            "For example, a permit, a contract, a new shop or someone else’s work. It helps us plan around things we can’t control.",
            [
              ["An approval or permit", "Someone official has to agree first."],
              ["Another company’s work", "You are waiting for something they deliver."],
              ["Something on our side", "Such as hiring, moving or training people."],
              ["Nothing we know of", "It can start as soon as it is ready."],
            ],
          ),
        ),
      ),
    ],
  },
];

export const findCategory = (key: string) =>
  categories.find((category) => category.key === key) ?? null;

export const categoryLimit = (limits: Limits, category: string) =>
  limits.categories[category] ?? limits.category;

export const stages = [...new Set(categories.map(({ stage }) => stage))].map((title) => ({
  title,
  categories: categories.filter(({ stage }) => stage === title),
}));
