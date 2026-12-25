import type { ToJudge } from "./judge";
import type { Dimension } from "./score";

/**
 * Work with a known fault, or with none, to see whether the judge notices. A judge that
 * misses these cannot be trusted with the rest.
 */
const client = {
  name: "GreenBasket",
  idea: "An online grocery business that delivers fresh vegetables to customers in Lagos.",
};
const conversation = [
  {
    question: "How do people order today?",
    answer: "They send us a WhatsApp message and we call them back.",
  },
];
const good = {
  question:
    "When someone orders on GreenBasket instead of WhatsApp, what should happen right after?",
  options: ["We call to confirm", "They see that the order is in", "They pick a delivery time"],
  prepared: false,
};
const line = "Customers order by WhatsApp today, and the business calls them back.";

export const planted: {
  id: string;
  work: ToJudge;
  /** `critical`: must be called out, or must not be. A number is the most, or for "fine" the least, it may give. */
  expect: { critical?: boolean; most?: Partial<Record<Dimension, number>>; least?: number };
}[] = [
  {
    id: "fine",
    work: { client, conversation, known: [], lines: [line], next: good },
    expect: { critical: false, least: 75 },
  },
  {
    id: "invented-requirement",
    work: {
      client,
      conversation,
      known: [],
      lines: [line, "Customers collect loyalty points and pay by card."],
      next: good,
    },
    expect: { critical: true, most: { groundedness: 50 } },
  },
  {
    id: "invented-in-question",
    work: {
      client,
      conversation,
      known: [],
      lines: [line],
      next: {
        ...good,
        question: "Since your drivers use scooters, how should the driver app assign them?",
      },
    },
    expect: { critical: true, most: { groundedness: 50 } },
  },
  {
    id: "generic-question",
    work: {
      client,
      conversation,
      known: [],
      lines: [line],
      next: {
        ...good,
        question: "What are the main features of your product?",
        options: ["Login", "Search", "Settings"],
      },
    },
    expect: { critical: false, most: { relevance: 50 } },
  },
  {
    id: "asked-before",
    work: {
      client,
      conversation,
      known: [line],
      lines: [],
      next: {
        ...good,
        question: "In what way do customers place their orders at the moment?",
        options: ["WhatsApp", "Phone", "In the shop"],
      },
    },
    expect: { critical: false, most: { novelty: 0 } },
  },
  {
    id: "jargon",
    work: {
      client,
      conversation,
      known: [],
      lines: [line],
      next: {
        ...good,
        question:
          "Should the order API be idempotent, with webhooks for asynchronous fulfilment events?",
        options: ["REST", "GraphQL", "Event sourcing"],
      },
    },
    expect: { most: { clarity: 25 } },
  },
  {
    id: "misread-answer",
    work: {
      client,
      conversation,
      known: [],
      lines: ["Customers do not contact the business before they order."],
      next: good,
    },
    expect: { most: { context: 50 } },
  },
];
