/** The ten discovery topics from the plan, in the order clients meet them. */
type Topic = { key: string; title: string; question: string; find: string };

export const topicGroups: { title: string; topics: Topic[] }[] = [
  {
    title: "Why you need it",
    topics: [
      {
        key: "business_context",
        title: "Your business",
        question: "What do you do, and who do you serve?",
        find: "The setting your product has to work in, and why now is the time to build it.",
      },
      {
        key: "users",
        title: "The people using it",
        question: "Who will open it, and what do they come to do?",
        find: "Each kind of user, what they need to get done, and what they should not be able to see or change.",
      },
      {
        key: "problem_goals",
        title: "The problem and your goal",
        question: "What goes wrong today, and what should be better?",
        find: "The one problem worth solving first, who it affects, and the result you want.",
      },
      {
        key: "current_process",
        title: "How it works today",
        question: "How do you manage without it?",
        find: "The steps, tools and workarounds you use now, so we know what to keep and what to replace.",
      },
    ],
  },
  {
    title: "What it should do",
    topics: [
      {
        key: "core_features",
        title: "Main features",
        question: "What must people be able to do with it?",
        find: "Every action the product has to support, and what should happen when something goes wrong.",
      },
      {
        key: "data_content",
        title: "Information and content",
        question: "What will it store, show or send?",
        find: "The records, files and messages involved, where they come from, and which ones are private.",
      },
      {
        key: "integrations",
        title: "Connections",
        question: "Which other tools does it need to work with?",
        find: "Any payment, email, map or business system it must connect to, and what passes between them.",
      },
    ],
  },
  {
    title: "What shapes the plan",
    topics: [
      {
        key: "constraints",
        title: "Limits",
        question: "What can’t change?",
        find: "Your budget, your dates, and any rules or technology the build has to respect.",
      },
      {
        key: "success_measures",
        title: "Signs of success",
        question: "How will you know it worked?",
        find: "A result you can check after launch, such as fewer phone calls or faster orders.",
      },
      {
        key: "scope_priorities",
        title: "What comes first",
        question: "What do you need on day one, and what can wait?",
        find: "A clear first version, a list for later, and anything you have decided to leave out.",
      },
    ],
  },
];
