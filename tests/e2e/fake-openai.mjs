// Stands in for OpenAI in the browser tests. It is "down" for every project, except
// those whose idea contains [ai].
import { createServer } from "node:http";

/** Questions in a row must not begin the same way, so they take turns. */
const draft = (item, based_on, last) => ({
  item,
  based_on,
  question: `${last?.startsWith("Here") ? "Now" : "Here is"} an AI question about ${item}?`,
  meaning: "This is what it means.",
  why: "This is why it helps.",
  multiple: false,
  options: ["First option", "Second option"].map((label) => ({
    label,
    explanation: `${label} explained.`,
  })),
});

function read({ client, answer, may_follow_up, may_reword, next_items, last_question }) {
  const quote = answer.written || answer.chosen[0].label;
  const name = { from: 0, quote: client.name };
  const theirs = { from: answer.number, quote };
  if (quote.includes("don't understand")) {
    const item = may_reword ? answer.asked_about : next_items[0];
    const again = {
      ...draft(item, name, last_question),
      question: `Simpler question about ${item}?`,
    };
    return {
      not_understood: true,
      findings: [],
      items: [],
      skips: [],
      next_question: may_reword ? again : draft(item, name, last_question),
    };
  }
  const vague = quote.includes("vague");
  return {
    not_understood: false,
    findings: [
      {
        item: answer.asked_about,
        kind: vague ? "unclear" : "requirement",
        statement: `Understood: ${quote}`,
        evidence: [
          { from: answer.number, quote },
          { from: answer.number, quote: "words nobody wrote" },
        ],
      },
    ],
    items: [{ item: answer.asked_about, state: vague ? "unclear" : "covered" }],
    skips: quote.includes("no design")
      ? [{ category: "scope.design", reason: "You said it needs no design.", quote: "no design" }]
      : [],
    next_question:
      vague && may_follow_up
        ? draft(answer.asked_about, theirs, last_question)
        : next_items.length > 0
          ? draft(next_items[0], theirs, last_question)
          : null,
  };
}

const replies = {
  read_answer: read,
  draft_question: ({ ask_about, opening, client, last_question }) => ({
    next_question: {
      ...draft(ask_about, { from: 0, quote: client.name }, last_question),
      ...(opening && { question: `First question about: ${client.description.split(" [")[0]}?` }),
    },
  }),
  check_question: (input) => ({
    questions: input.new.map(() => ({
      same_as: 0,
      already_answered: false,
      fits: true,
      assumes: false,
      useful: true,
    })),
  }),
  explain_question: ({ client_asks, earlier }) => ({
    answer: `Explained: ${client_asks} (${earlier.length} before)`,
  }),
  check_conflicts: ({ lines }) => {
    const about = (word) => lines.find(({ line }) => line.includes(word))?.number;
    const [first, second] = [about("free"), about("paid")];
    return {
      conflicts: first && second ? [{ first, second, problem: "Is it free, or paid?" }] : [],
    };
  },
  suggest: ({ approved, sections, already }) => ({
    suggestions: sections
      .filter(({ section }) => !already.some((one) => one.section === section))
      .slice(0, 2)
      .map(({ section, title }) => ({
        section,
        title: `About ${title}`,
        statement: `Suggested for ${section}: follow ${approved[0].line}`,
        means: `This is what ${section} means for you.`,
        based_on: [1],
      })),
  }),
  write_summary: ({ project, topics }) => ({
    intro: `${project.name} in short.`,
    paragraphs: topics.map(({ topic, facts }) => ({
      topic,
      text: `It is about: ${facts.join(" ")}`,
    })),
  }),
  check_skip: ({ suggestions }) => ({ supported: suggestions.map(() => true) }),
};

createServer(async (request, response) => {
  if (request.method === "GET") return response.end("ready");
  let body = "";
  for await (const chunk of request) body += chunk;
  const { input, text } = JSON.parse(body);
  const data = JSON.parse(input);
  response.setHeader("content-type", "application/json");
  const idea = data.project?.idea ?? data.client?.description;
  if (idea && !idea.includes("[ai]")) {
    response.statusCode = 401;
    return response.end(JSON.stringify({ error: { message: "Down", code: "test_down" } }));
  }
  if (idea?.includes("[slow]")) await new Promise((done) => setTimeout(done, 3_000));
  const reply = JSON.stringify(replies[text.format.name](data));
  response.end(
    JSON.stringify({
      id: "resp_test",
      object: "response",
      status: "completed",
      output: [
        {
          type: "message",
          role: "assistant",
          content: [{ type: "output_text", text: reply, annotations: [] }],
        },
      ],
      usage: {
        input_tokens: 100,
        input_tokens_details: { cached_tokens: 50 },
        output_tokens: 20,
        total_tokens: 120,
      },
    }),
  );
}).listen(Number(process.argv[2]), "127.0.0.1");
