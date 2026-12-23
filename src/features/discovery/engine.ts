import { bank, type BankQuestion } from "./bank";
import { topicGroups } from "./topics";

/** The rules of discovery. The server decides what is asked and when it ends, never the AI or the browser. */
export type Asked = { bank_key: string; topic: string; status: string };
export type SessionState = {
  question_count: number;
  max_questions: number;
  skipped_topics: string[];
};

/** The next prepared question, or null when discovery is over. */
export function nextQuestion(session: SessionState, asked: Asked[]): BankQuestion | null {
  if (session.question_count >= session.max_questions) return null;
  const used = new Set(asked.map((question) => question.bank_key));
  return (
    bank.find(({ key, topic }) => !used.has(key) && !session.skipped_topics.includes(topic)) ?? null
  );
}

/** Whether coming back after finishing would offer anything new. */
export const canAnswerMore = (session: SessionState, asked: Asked[]) =>
  nextQuestion({ ...session, skipped_topics: [] }, asked) !== null;

export type TopicState = "done" | "current" | "skipped" | "waiting";

const topics = topicGroups.flatMap((group, index) =>
  group.topics.map((topic) => ({ ...topic, group: group.title, groupIndex: index })),
);

export const findTopic = (key: string) => topics.find((topic) => topic.key === key) ?? null;

export function topicProgress(session: SessionState, asked: Asked[]) {
  return topics.map(({ key, title }) => {
    const mine = asked.filter((question) => question.topic === key);
    const left = bank.some((q) => q.topic === key && !mine.some((m) => m.bank_key === q.key));
    let state: TopicState = "waiting";
    if (mine.some((question) => question.status === "open")) state = "current";
    else if (
      mine.some((question) => question.status === "answered") &&
      (!left || session.skipped_topics.includes(key))
    )
      state = "done";
    else if (session.skipped_topics.includes(key) || (mine.length > 0 && !left)) state = "skipped";
    return { key, title, state };
  });
}
