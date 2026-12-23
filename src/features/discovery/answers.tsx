import { Panel } from "@/components/ui/panel";
import { AnswerEditor } from "./answer-editor";
import type { AskedQuestion } from "./queries";
import { topicGroups } from "./topics";

/** Everything the client has said, by topic, in their own words. */
export function Answers({ project, questions }: { project: string; questions: AskedQuestion[] }) {
  const done = questions.filter((question) => question.status !== "open");
  if (done.length === 0) return null;
  const topics = topicGroups.flatMap((group) => group.topics);
  return (
    <Panel title="Your answers" description="Change anything that isn’t right.">
      {topics.map((topic) => {
        const mine = done.filter((question) => question.topic === topic.key);
        return mine.length === 0 ? null : (
          <section key={topic.key} className="mt-8 first-of-type:mt-2">
            <h3 className="text-xl">{topic.title}</h3>
            <div className="divide-rule divide-y">
              {mine.map((question) => (
                <AnswerEditor key={question.id} project={project} question={question} />
              ))}
            </div>
          </section>
        );
      })}
    </Panel>
  );
}
