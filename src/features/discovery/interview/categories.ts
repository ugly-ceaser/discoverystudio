import { ask, type Category, type Item, type Limits, type PreparedQuestion } from "./checklist";
import { firstCategories } from "./first-categories";

export type { Category, Item, Limits } from "./checklist";

/**
 * What an interview must learn, in four parts. Every question names one of these areas,
 * so asking the same thing in new words still counts as asking again.
 * Changing the areas or limits? Raise INTERVIEW_VERSION: sessions keep the version they started with.
 */
export const INTERVIEW_VERSION = 4;
/** The first version with four parts. */
export const FOUR_PARTS = 4;

/** Saved with each session. The database enforces them too. They are maximums, not targets. */
export const LIMITS: Limits = {
  total: 20,
  // There is no allowance outside the four parts.
  category: 0,
  categories: { definition: 4, scope: 5, functions: 8, done: 3 },
  clarifications: 2,
};

type More = Pick<Item, "canSkip" | "types">;
const must = (
  key: string,
  title: string,
  find: string,
  question: PreparedQuestion,
  more: More = {},
): Item => ({ key, title, find, must: true, question, ...more });
const useful = (
  key: string,
  title: string,
  find: string,
  question: PreparedQuestion,
  more: More = {},
): Item => ({ key, title, find, must: false, question, ...more });
/** Never asked about. When the client mentions it, it has a place to go. */
const heard = (key: string, title: string, find: string, more: More = {}): Item => ({
  key,
  title,
  find,
  must: false,
  ...more,
});

const parts: Category[] = [
  {
    key: "definition",
    title: "What you’re building",
    stage: "Part 1",
    asks: "What is it, who needs it, and why does it matter?",
    find: "Your business, the problem worth solving, and the people you are solving it for.",
    canSkip: false,
    items: [
      must(
        "definition.overview",
        "Your business and your idea",
        "What the business does, and what this product should do for it.",
        ask(
          "Could you tell us a little more about {name}, and what you’d like it to do?",
          "Describe it as you would to a friend. It gives us the right starting point, so that every later question fits you.",
          [
            [
              "It helps people buy or book from us",
              "They choose something you offer and arrange to get it.",
            ],
            ["It tells people about what we do", "They read about you and know how to reach you."],
            ["It helps us do our own work", "You or your team use it to stay organized."],
            ["It brings people together", "People find, meet or help each other through it."],
          ],
        ),
      ),
      must(
        "definition.problem",
        "The problem to solve",
        "How things work today, what goes wrong, and why now is the time to change it.",
        ask(
          "What is hardest about the way things work today, that {name} should make easier?",
          "Think of what takes too long, goes wrong or puts people off. The first version should fix what bothers you most.",
          [
            ["Too much is done by hand", "People spend hours on small, repeated tasks."],
            [
              "People can’t easily find or reach us",
              "Those who want what you offer don’t get to you.",
            ],
            ["Things get lost or mixed up", "Details are written down wrong or forgotten."],
            ["There is nothing like this yet", "The need is there, but people have to do without."],
          ],
        ),
      ),
      must(
        "definition.audience",
        "The people who will use it",
        "Each kind of person who uses it, and what they come for.",
        ask(
          "Who do you picture using {name}, and what do they come for?",
          "Think of everyone who will open it, including people on your side. Different people often need different things from it.",
          [
            ["Our customers", "People who buy from you or use your service."],
            ["People who don’t know us yet", "They are looking around and still have to decide."],
            ["Our own team", "People who work with you and use it for their job."],
            ["Partners or suppliers", "Other businesses you work with."],
          ],
        ),
      ),
      useful(
        "definition.vision",
        "What should be better",
        "The change the client hopes for once it is running well.",
        ask(
          "Imagine {name} has been running well for a year. What is different for you?",
          "Picture an ordinary day once it works the way you hope. It gives everyone who builds it the same goal.",
          [
            ["We reach more people", "More people know you and come to you."],
            ["We save time", "Routine work takes less of your day."],
            ["People are happier with us", "Dealing with you is easier than before."],
            ["Fewer things go wrong", "Less has to be corrected or done again."],
          ],
        ),
      ),
      useful(
        "definition.metrics",
        "How you’ll know it works",
        "What the client would count or check to see whether it was worth it.",
        ask(
          "What would you look at after a few months to tell whether {name} was worth it?",
          "Something you could count or check is enough. It lets you compare before and after instead of guessing.",
          [
            ["How many people use it", "You count who comes and how often they return."],
            ["How much it brings in", "You compare sales, bookings or requests."],
            ["How much time it saves", "You look at how long the same work takes."],
            ["What people say about it", "You listen to comments and complaints."],
          ],
        ),
      ),
      useful(
        "definition.roles",
        "Who is involved",
        "Who decides, who looks after it, and who may see or change what.",
        ask(
          "Once {name} is running, who will look after it, and who else has a say?",
          "Think of who keeps it up to date and who must agree to changes. It shows who needs to see or change what.",
          [
            ["Only me", "You look after it and make every decision."],
            ["Someone on my team", "One person on your side takes care of it."],
            ["Several people", "Each person looks after their own part."],
            ["Someone outside the business", "Another person or company does it for you."],
          ],
        ),
      ),
    ],
  },
  {
    key: "scope",
    title: "How people will use it",
    stage: "Part 2",
    asks: "What should be in it, and what is it like to use?",
    find: "What belongs in the first version, what can wait, and how it should look and feel.",
    canSkip: false,
    items: [
      must(
        "scope.journeys",
        "A typical visit, start to finish",
        "How people arrive, what they do step by step, and how it ends for them.",
        ask(
          "Picture someone opening {name} for the first time. What happens, from start to finish?",
          "Walk us through it in the order you see it. Going step by step brings up the parts that are easy to forget.",
          [
            ["They look around and then contact us", "The visit ends with a message or a call."],
            ["They choose something and arrange to get it", "Everything is settled in one visit."],
            ["They fill something in and wait for a reply", "Someone on your side answers later."],
            ["They come back to it often", "It is part of their day or week."],
          ],
        ),
      ),
      must(
        "scope.releases",
        "What the first version needs",
        "What must be there on the first day, and what can come later.",
        ask(
          "If {name} could do only a few things on its first day, which ones must be there?",
          "Name what you could not open without, and what could follow later. A smaller start is ready sooner and costs less.",
          [
            ["Only the most important thing", "One thing works well, and the rest follows."],
            ["Everything we’ve talked about", "You’d rather wait until it is all there."],
            ["Whatever is ready soonest", "An early start matters more than a full set."],
          ],
          false,
        ),
      ),
      must(
        "scope.design",
        "How it looks and feels",
        "The logo, colors or style the client has, and the impression it should give.",
        ask(
          "How should {name} feel to someone who sees it for the first time?",
          "A few words are enough, and tell us if you already have a logo or colors. It guides every screen that gets designed.",
          [
            ["Simple and calm", "Plenty of space and few distractions."],
            ["Bold and lively", "Strong colors that stand out."],
            ["Warm and friendly", "Relaxed, like talking to a person."],
            ["Serious and professional", "People feel they are in good hands."],
          ],
        ),
        { canSkip: true },
      ),
      useful(
        "scope.content",
        "Words, pictures and languages",
        "What people read or look at, who supplies it, and in which languages.",
        ask(
          "What will people read or look at in {name}, and who will provide it?",
          "Think of descriptions, photos, prices or documents. Something has to be there on the first day, so it helps to know who prepares it.",
          [
            ["We have it ready", "It can be used as it is."],
            ["We have some of it", "Part of it still has to be written or collected."],
            ["We need help making it", "Someone has to write or photograph it for you."],
            ["The people who use it add it", "They fill it with their own information."],
          ],
        ),
        { canSkip: true },
      ),
      useful(
        "scope.structure",
        "The pages or screens",
        "The main pages or screens, and what stands on each.",
        ask(
          "Which pages do you see {name} having?",
          "A page is one screen with its own subject. The list shows how big the website will be.",
          [
            ["A first page that says who you are", "People see at once what you offer."],
            ["A page about what you offer", "Each product or service, with its details."],
            ["A page about you", "Your story and the people behind it."],
            ["A page to reach you", "How to contact you, and where you are."],
          ],
        ),
        { canSkip: true, types: ["website"] },
      ),
      useful(
        "scope.product",
        "What it covers",
        "What the product as a whole includes, and where it stops.",
        ask(
          "Is there anything else you would want people to be able to do with {name}?",
          "This is the moment to add what hasn’t come up yet. It keeps something important from being discovered too late.",
          [
            ["No, that’s all of it", "What you’ve described is the whole idea."],
            ["Yes, something small", "Write it below in a few words."],
            ["Yes, something important", "Tell us below what we have missed."],
          ],
          false,
        ),
      ),
      useful(
        "scope.excluded",
        "What to leave out",
        "What the product should deliberately not do.",
        ask(
          "Is there anything {name} should definitely not do?",
          "Some ideas sound good but don’t belong. Agreeing what to leave out is as useful as agreeing what to build.",
          [
            ["Nothing comes to mind", "That’s fine, and you can add it later."],
            ["Yes, for now", "It may come later, but not in the first version."],
            ["Yes, and it should stay that way", "It doesn’t fit what you want this to be."],
          ],
          false,
        ),
      ),
      heard("scope.flows", "How people move around", "How people get from one part to another.", {
        canSkip: true,
      }),
      heard(
        "scope.devices",
        "Phones, computers and other devices",
        "Where people use it, only if the client mentions it.",
      ),
      heard(
        "scope.limits",
        "Dates, budget and other limits",
        "Deadlines, money or things that must be ready first, only if the client mentions them.",
      ),
    ],
  },
  {
    key: "functions",
    title: "What it must do",
    stage: "Part 3",
    asks: "What can people do with it, and what happens when they do?",
    find: "Each thing it has to do, the rules behind it, and what happens when something goes wrong.",
    canSkip: false,
    items: [
      must(
        "functions.features",
        "The main things it does",
        "Every significant thing people can do with it, and who does it.",
        ask(
          "What would you like people to be able to do with {name}?",
          "List whatever comes to mind, big or small. These become the main parts of your product.",
          [
            ["Look something up", "They find information without having to ask."],
            ["Choose and arrange something", "They pick what they want and settle the details."],
            ["Send a message or request", "They ask for something and hear back."],
            ["Keep track of something", "They see how far along it is."],
          ],
        ),
      ),
      must(
        "functions.behaviour",
        "How the main thing works",
        "For each main thing: what starts it, what the person fills in or chooses, and what they see.",
        ask(
          "Take the most important thing people do in {name}. How do you imagine it working?",
          "Tell us what they press, choose or fill in, and what they see. The more we know here, the less a builder has to guess.",
          [
            ["It takes one quick step", "They tap or send something and are done."],
            ["It takes a few steps", "They answer or choose a few things in order."],
            ["Someone helps them with it", "A person on your side is part of it."],
          ],
        ),
      ),
      must(
        "functions.responses",
        "What happens next",
        "What the product and the team do after someone acts, and how it ends.",
        ask(
          "Once someone has done that in {name}, what should happen next?",
          "Think of both sides: what the person sees, and what you or your team do. It makes sure nothing is left hanging.",
          [
            ["They see that it worked", "A short message confirms it."],
            ["We look at it first", "Someone on your side checks it before it goes on."],
            ["It is passed to the right person", "Someone on your team picks it up."],
            ["Nothing more is needed", "It is finished at that moment."],
          ],
        ),
      ),
      must(
        "functions.rules",
        "Rules and conditions",
        "What is allowed, when and for whom, including limits, prices and approvals.",
        ask(
          "Are there any rules {name} has to follow, such as who may do something or when?",
          "Every business has a few, like opening hours or who must agree. Written down now, they are built in from the start.",
          [
            ["Only at certain times", "Such as opening hours, or a day in advance."],
            ["Only for certain people", "Some things are not for everyone."],
            ["Someone has to approve it", "It waits until a person says yes."],
            ["No special rules", "Anyone can do it at any time."],
          ],
        ),
        { canSkip: true },
      ),
      must(
        "functions.data",
        "Information it keeps",
        "What it has to remember, and which of it is private.",
        ask(
          "What does {name} need to remember, and is any of it private?",
          "Think of names, dates, choices or files that must still be there tomorrow. Private details need extra care.",
          [
            ["Names and contact details", "Such as phone numbers, emails and addresses."],
            ["What people asked for or did", "Such as past requests, and when they were made."],
            ["Sensitive details", "Things only a few people may ever see."],
            ["Nothing about people", "It only shows information you put there."],
          ],
        ),
        { canSkip: true },
      ),
      must(
        "functions.exceptions",
        "When things don’t go to plan",
        "What can go wrong or change, and what should happen then.",
        ask(
          "What could go wrong or change along the way in {name}, and what should happen then?",
          "Think of the moments that cause trouble today. Deciding now saves people from getting stuck later.",
          [
            ["Someone changes their mind", "What they arranged has to be changed or undone."],
            ["Someone makes a mistake", "Wrong details have to be spotted and corrected."],
            ["Something isn’t available", "People want what you can’t offer right then."],
            ["Someone doesn’t reply or show up", "It stays open until somebody acts."],
          ],
        ),
        { canSkip: true },
      ),
      useful(
        "functions.connections",
        "Messages and other services",
        "Which messages it sends and to whom, and which other services it works with.",
        ask(
          "Should {name} let anyone know when something happens, or work with something you already use?",
          "For example, a message when something changes, or a calendar you already keep. Each one has to be planned.",
          [
            ["Send a message to the person", "They hear when something is received or changes."],
            ["Send a message to us", "Your team knows at once when there is work."],
            ["Work with something we already use", "Write below what it is."],
            ["No, neither", "People look for themselves, and it works on its own."],
          ],
        ),
        { canSkip: true },
      ),
    ],
  },
  {
    key: "done",
    title: "When it’s finished",
    stage: "Part 4",
    asks: "How will you know that it works as it should?",
    find: "What you expect to see when it is right, so that nobody has to argue about it later.",
    canSkip: false,
    items: [
      must(
        "done.outcomes",
        "What you expect to see",
        "The result people should get when the main things work.",
        ask(
          "When {name} works the way you want, what should people be able to finish without any help?",
          "Think of the result, not of how it is made. It tells the builders what they are really promising you.",
          [
            [
              "The most important thing, from start to end",
              "Nobody has to call or ask how it goes.",
            ],
            ["Everything we described", "Each part works by itself on the first day."],
            ["Our own work behind it", "Your team can do its part without help too."],
          ],
        ),
      ),
      must(
        "done.acceptance",
        "What you’d try out first",
        "What the client would do to check that a feature works, and what they must then see.",
        ask(
          "Before you say yes to {name}, what would you try yourself, and what should you see?",
          "Imagine it is handed to you today. Your own test is the fairest way to agree that something works.",
          [
            ["I’d go through it as a customer would", "You do what they do and look at each step."],
            ["I’d check what reaches us", "You look at what arrives on your side."],
            ["I’d make a mistake on purpose", "You see whether it helps you put it right."],
            ["I’d ask someone else to try it", "You watch where they get stuck."],
          ],
        ),
      ),
      useful(
        "done.completion",
        "When you’d call it finished",
        "What must be true before the client calls the product, or a feature, complete.",
        ask(
          "What has to be in place before you would call {name} finished?",
          "It can be about the product, or about things around it. A clear finish line avoids surprises at the end.",
          [
            [
              "Everything for the first day works",
              "What you named for the first version is there.",
            ],
            ["Our own information is in it", "Your words, pictures and lists are in place."],
            ["Our team knows how to use it", "Everyone who works with it has been shown."],
            ["Real people have tried it", "A few of them used it, and it went well."],
          ],
        ),
      ),
    ],
  },
];

/** What a session goes through, by the version it started with. */
export const categoriesFor = (version: number) => (version >= FOUR_PARTS ? parts : firstCategories);

/** Of every version. No two share a key, so a saved key always finds its own. */
const all = [...firstCategories, ...parts];
export const allItems = all.flatMap(({ items }) => items);
const itemsByKey = new Map(allItems.map((item) => [item.key, item]));

export const findCategory = (key: string) => all.find((category) => category.key === key) ?? null;
export const findItem = (key: string) => itemsByKey.get(key) ?? null;
export const titleOf = (item: string) => findItem(item)?.title ?? item;
/** AI may leave out a whole category in the first interviews, and one area in the newer ones. */
export const leftOutTitle = (key: string) => findCategory(key)?.title ?? titleOf(key);

/** What AI may suggest leaving out, and what each covers. */
export const skippable = (version: number): { key: string; title: string; covers: string[] }[] =>
  version >= FOUR_PARTS
    ? parts
        .flatMap(({ items }) => items)
        .filter(({ canSkip }) => canSkip)
        .map(({ key, title, find }) => ({ key, title, covers: [find!] }))
    : firstCategories
        .filter(({ canSkip }) => canSkip)
        .map(({ key, title, items }) => ({ key, title, covers: items.map((item) => item.title) }));

export const categoryLimit = (limits: Limits, category: string) =>
  limits.categories[category] ?? limits.category;

/** The four parts, for the page that says what discovery covers. */
export { parts };
export const firstStages = [...new Set(firstCategories.map(({ stage }) => stage))];
